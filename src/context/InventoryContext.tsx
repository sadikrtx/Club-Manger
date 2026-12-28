import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { isClubRole } from '../lib/roles';
import { useClubAccess } from '../lib/accessControl';
import { useAuth } from './AuthContext';
import { AccountStatus, ClubRole, OperationType } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';
import {
  ExpenseRequestStatus,
  FINANCE_LIMITS,
  MoneyEntryStatus,
  MoneyEntryType,
  type ExpenseRequesterRole,
  type PaymentMethod,
} from '../types/finance';
import {
  DEFAULT_INVENTORY_CATEGORIES,
  INVENTORY_EXPENSE_CATEGORY,
  INVENTORY_LIMITS,
  INVENTORY_REPAIR_CATEGORY,
  calculateOutQty,
  getInventorySummary,
  isIssueOverdue,
  isItemLowStock,
  type InventoryAdjustmentRecord,
  type InventoryBuyListItemRecord,
  type InventoryIssueEvent,
  type InventoryIssueRecord,
  type InventoryIssueStatus,
  type InventoryItemRecord,
  type InventoryPurchaseRecord,
  type InventoryRepairRecord,
  type InventorySummaryStats,
} from '../types/inventory';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export interface InventoryItemFormInput {
  name: string;
  category: string;
  totalQty: number;
  goodQty: number;
  repairQty: number;
  damagedQty: number;
  minStockLevel: number | null;
  location: string;
  note: string;
  photoDataUrl: string | null;
  photoChanged: boolean;
  photoRemoved: boolean;
}

export interface IssueFormInput {
  item: InventoryItemRecord;
  qty: number;
  memberId: string;
  memberName: string;
  memberMobile: string;
  playerId: string;
  playerLabel: string;
  issuedDate: string;
  dueDate: string;
  purpose: string;
  matchId: string;
  matchName: string;
}

export interface ReturnIssueInput {
  goodQty: number;
  repairQty: number;
  damagedQty: number;
  lostQty: number;
  date: string;
  note: string;
}

export interface PurchaseFormInput {
  item: InventoryItemRecord;
  qty: number;
  date: string;
  vendor: string;
  unitPrice: number;
  totalPrice: number;
  isDonation: boolean;
  fundId: string;
  paymentMethod: PaymentMethod;
  note: string;
}

export interface RepairFormInput {
  item: InventoryItemRecord;
  qty: number;
  description: string;
  cost: number;
  date: string;
  vendor: string;
  fundId: string;
  paymentMethod: PaymentMethod;
  note: string;
}

export interface StockAdjustmentInput {
  item: InventoryItemRecord;
  totalQty: number;
  goodQty: number;
  repairQty: number;
  damagedQty: number;
  reason: string;
}

export interface InventoryContextValue {
  items: InventoryItemRecord[];
  activeItems: InventoryItemRecord[];
  itemPhotoMap: Record<string, string>;
  issues: InventoryIssueRecord[];
  openIssues: InventoryIssueRecord[];
  overdueIssues: InventoryIssueRecord[];
  purchases: InventoryPurchaseRecord[];
  repairs: InventoryRepairRecord[];
  adjustments: InventoryAdjustmentRecord[];
  buyList: InventoryBuyListItemRecord[];
  pendingBuyList: InventoryBuyListItemRecord[];
  summary: InventorySummaryStats;
  lowStockItems: InventoryItemRecord[];
  allCategories: string[];
  loading: boolean;
  canEditInventory: boolean;
  canAdminInventory: boolean;
  isPresident: boolean;
  getItemById: (id: string) => InventoryItemRecord | undefined;
  getOutQty: (itemId: string) => number;
  getOnHandQty: (item: InventoryItemRecord) => number;
  getMemberOpenIssues: (memberId: string) => InventoryIssueRecord[];
  saveItem: (
    input: InventoryItemFormInput,
    existing?: InventoryItemRecord | null,
  ) => Promise<InventoryItemRecord>;
  archiveItem: (item: InventoryItemRecord, archived: boolean) => Promise<void>;
  setMinStockLevel: (item: InventoryItemRecord, level: number | null) => Promise<void>;
  issueItem: (input: IssueFormInput) => Promise<InventoryIssueRecord>;
  returnIssue: (issue: InventoryIssueRecord, input: ReturnIssueInput) => Promise<void>;
  recordPurchase: (
    input: PurchaseFormInput,
  ) => Promise<{ mode: 'donation' | 'paid' | 'pending_approval' }>;
  recordRepair: (
    input: RepairFormInput,
  ) => Promise<{ mode: 'free' | 'paid' | 'pending_approval' }>;
  adjustStock: (input: StockAdjustmentInput) => Promise<void>;
  addBuyListItem: (input: {
    name: string;
    qty: number;
    category?: string;
    note?: string;
  }) => Promise<void>;
  markBuyListItemBought: (
    buyItem: InventoryBuyListItemRecord,
  ) => Promise<{ itemId: string; merged: boolean }>;
  deleteBuyListItem: (buyItemId: string) => Promise<void>;
}

export const InventoryContext = createContext<InventoryContextValue | null>(null);

export function InventoryProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();

  const uid = firebaseUser?.uid || '';
  const role = isClubRole(profile?.role) ? profile.role : null;
  const actorName = (profile?.name || '').trim().slice(0, 100);
  const isApproved = Boolean(
    firebaseUser && profile?.status === AccountStatus.APPROVED && role,
  );
  const isPresident = isApproved && role === ClubRole.PRESIDENT;

  const { can: accessCan } = useClubAccess(OWNER_CLUB_ID, role, uid);

  const canEditInventory =
    isApproved &&
    role !== null &&
    (accessCan('inventory', 'create') || accessCan('inventory', 'edit'));

  const canAdminInventory =
    isApproved &&
    role !== null &&
    [ClubRole.PRESIDENT, ClubRole.SPORTS_SECRETARY].includes(role);

  const [items, setItems] = useState<InventoryItemRecord[]>([]);
  const [itemPhotoMap, setItemPhotoMap] = useState<Record<string, string>>({});
  const [issues, setIssues] = useState<InventoryIssueRecord[]>([]);
  const [purchases, setPurchases] = useState<InventoryPurchaseRecord[]>([]);
  const [repairs, setRepairs] = useState<InventoryRepairRecord[]>([]);
  const [adjustments, setAdjustments] = useState<InventoryAdjustmentRecord[]>([]);
  const [buyList, setBuyList] = useState<InventoryBuyListItemRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const isSportsRole = role === ClubRole.SPORTS_SECRETARY;
  const shouldSubscribe = useIdleActivation(
    isApproved,
    ['/sports/inventory', '/sports', '/more'],
    isSportsRole,
    750,
  );

  useEffect(() => {
    if (!isApproved) {
      setItems([]);
      setItemPhotoMap({});
      setIssues([]);
      setPurchases([]);
      setRepairs([]);
      setAdjustments([]);
      setBuyList([]);
      setLoading(false);
      return;
    }
    if (!shouldSubscribe) {
      return;
    }

    setLoading(true);
    let itemsReady = false;
    let issuesReady = false;
    const checkDone = () => {
      if (itemsReady && issuesReady) setLoading(false);
    };

    const unsubItems = onSnapshot(
      query(collection(db, 'inventoryItems'), orderBy('name', 'asc'), limit(250)),
      (snap) => {
        setItems(snap.docs.map((d) => d.data() as InventoryItemRecord));
        itemsReady = true;
        checkDone();
      },
      (err) => {
        console.warn('inventoryItems listener error', err);
        itemsReady = true;
        checkDone();
      },
    );

    const unsubPhotos = onSnapshot(
      query(collection(db, 'inventoryItemPhotos'), limit(250)),
      (snap) => {
        const next: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { itemId?: string; dataUrl?: string };
          if (data.itemId && data.dataUrl) next[data.itemId] = data.dataUrl;
        });
        setItemPhotoMap(next);
      },
      (err) => console.warn('inventoryItemPhotos listener error', err),
    );

    const unsubIssues = onSnapshot(
      query(collection(db, 'inventoryIssues'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setIssues(snap.docs.map((d) => d.data() as InventoryIssueRecord));
        issuesReady = true;
        checkDone();
      },
      (err) => {
        console.warn('inventoryIssues listener error', err);
        issuesReady = true;
        checkDone();
      },
    );

    const unsubPurchases = onSnapshot(
      query(collection(db, 'inventoryPurchases'), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        setPurchases(snap.docs.map((d) => d.data() as InventoryPurchaseRecord));
      },
      (err) => console.warn('inventoryPurchases listener error', err),
    );

    const unsubRepairs = onSnapshot(
      query(collection(db, 'inventoryRepairs'), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        setRepairs(snap.docs.map((d) => d.data() as InventoryRepairRecord));
      },
      (err) => console.warn('inventoryRepairs listener error', err),
    );

    const unsubAdj = onSnapshot(
      query(collection(db, 'inventoryAdjustments'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setAdjustments(snap.docs.map((d) => d.data() as InventoryAdjustmentRecord));
      },
      (err) => console.warn('inventoryAdjustments listener error', err),
    );

    const unsubBuyList = onSnapshot(
      query(collection(db, 'inventoryBuyList'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setBuyList(snap.docs.map((d) => d.data() as InventoryBuyListItemRecord));
      },
      (err) => console.warn('inventoryBuyList listener error', err),
    );

    return () => {
      unsubItems();
      unsubPhotos();
      unsubIssues();
      unsubPurchases();
      unsubRepairs();
      unsubAdj();
      unsubBuyList();
    };
  }, [isApproved, shouldSubscribe]);

  const activeItems = useMemo(() => items.filter((it) => !it.archived), [items]);
  const openIssues = useMemo(
    () => issues.filter((iss) => iss.status === 'open' && iss.qtyOpen > 0),
    [issues],
  );
  const overdueIssues = useMemo(
    () => openIssues.filter((iss) => isIssueOverdue(iss)),
    [openIssues],
  );
  const summary = useMemo(() => getInventorySummary(items, issues), [items, issues]);
  const lowStockItems = useMemo(
    () => items.filter((it) => isItemLowStock(it, issues)),
    [items, issues],
  );
  const pendingBuyList = useMemo(
    () => buyList.filter((b) => b.status === 'pending'),
    [buyList],
  );
  const allCategories = useMemo(() => {
    const set = new Set<string>(DEFAULT_INVENTORY_CATEGORIES);
    items.forEach((it) => {
      if (it.category.trim()) set.add(it.category.trim());
    });
    return Array.from(set);
  }, [items]);

  const getItemById = useCallback(
    (id: string) => items.find((it) => it.id === id),
    [items],
  );

  const getOutQty = useCallback(
    (itemId: string) => calculateOutQty(itemId, issues),
    [issues],
  );

  const getOnHandQty = useCallback(
    (item: InventoryItemRecord) => Math.max(0, item.goodQty - calculateOutQty(item.id, issues)),
    [issues],
  );

  const getMemberOpenIssues = useCallback(
    (memberId: string) =>
      openIssues.filter((iss) => iss.memberId === memberId),
    [openIssues],
  );

  const saveItem = useCallback(
    async (
      input: InventoryItemFormInput,
      existing?: InventoryItemRecord | null,
    ): Promise<InventoryItemRecord> => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');

      const name = input.name.trim().slice(0, INVENTORY_LIMITS.NAME_MAX);
      const category = input.category.trim().slice(0, INVENTORY_LIMITS.CATEGORY_MAX);
      if (!name) throw new Error('জিনিসের নাম লিখুন।');
      if (!category) throw new Error('ধরন/খেলা নির্বাচন করুন।');

      const totalQty = Math.trunc(input.totalQty);
      const goodQty = Math.trunc(input.goodQty);
      const repairQty = Math.trunc(input.repairQty);
      const damagedQty = Math.trunc(input.damagedQty);

      if (totalQty < 0 || goodQty < 0 || repairQty < 0 || damagedQty < 0) {
        throw new Error('মজুদ সংখ্যা শূন্যের কম হতে পারবে না।');
      }
      if (goodQty + repairQty + damagedQty !== totalQty) {
        throw new Error(
          `ভালো (${goodQty}) + মেরামত দরকার (${repairQty}) + নষ্ট (${damagedQty}) = ${goodQty + repairQty + damagedQty}, যা মোট (${totalQty})-এর সমান নয়।`,
        );
      }

      if (existing) {
        const out = calculateOutQty(existing.id, issues);
        if (goodQty < out) {
          throw new Error(
            `বর্তমানে ${out}টি বাইরে আছে। তাই ভালো সংখ্যা ${out}-এর কম করা যাবে না।`,
          );
        }
      }

      const id = existing?.id || makeId('inv');
      const finalHasPhoto = input.photoRemoved
        ? false
        : input.photoChanged
          ? Boolean(input.photoDataUrl)
          : Boolean(existing?.hasPhoto);
      const minStockLevel =
        input.minStockLevel === null || !Number.isFinite(input.minStockLevel)
          ? null
          : Math.max(0, Math.trunc(input.minStockLevel));

      const batch = writeBatch(db);
      const itemRef = doc(db, 'inventoryItems', id);

      if (existing) {
        batch.update(itemRef, {
          name,
          category,
          totalQty,
          goodQty,
          repairQty,
          damagedQty,
          minStockLevel,
          location: input.location.trim().slice(0, INVENTORY_LIMITS.LOCATION_MAX),
          note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          hasPhoto: finalHasPhoto,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(itemRef, {
          id,
          name,
          category,
          totalQty,
          goodQty,
          repairQty,
          damagedQty,
          minStockLevel,
          location: input.location.trim().slice(0, INVENTORY_LIMITS.LOCATION_MAX),
          note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          hasPhoto: finalHasPhoto,
          archived: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (input.photoChanged && input.photoDataUrl) {
        batch.set(doc(db, 'inventoryItemPhotos', id), {
          itemId: id,
          dataUrl: input.photoDataUrl,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      } else if (input.photoRemoved && existing?.hasPhoto && canAdminInventory) {
        batch.delete(doc(db, 'inventoryItemPhotos', id));
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `inventoryItems/${id}`,
        );
      }

      return {
        id,
        name,
        category,
        totalQty,
        goodQty,
        repairQty,
        damagedQty,
        minStockLevel,
        location: input.location.trim().slice(0, INVENTORY_LIMITS.LOCATION_MAX),
        note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
        hasPhoto: finalHasPhoto,
        archived: existing?.archived ?? false,
        createdBy: existing?.createdBy || uid,
        createdByName: existing?.createdByName || actorName,
      };
    },
    [firebaseUser, canEditInventory, canAdminInventory, issues, uid, actorName],
  );

  const archiveItem = useCallback(
    async (item: InventoryItemRecord, archived: boolean) => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');
      const batch = writeBatch(db);
      batch.update(doc(db, 'inventoryItems', item.id), {
        archived,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inventoryItems/${item.id}`);
      }
    },
    [firebaseUser, canEditInventory],
  );

  const setMinStockLevel = useCallback(
    async (item: InventoryItemRecord, level: number | null) => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');
      const normalized =
        level === null || !Number.isFinite(level) ? null : Math.max(0, Math.trunc(level));
      const batch = writeBatch(db);
      batch.update(doc(db, 'inventoryItems', item.id), {
        minStockLevel: normalized,
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inventoryItems/${item.id}`);
      }
    },
    [firebaseUser, canEditInventory],
  );

  const issueItem = useCallback(
    async (input: IssueFormInput): Promise<InventoryIssueRecord> => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');
      const qty = Math.trunc(input.qty);
      if (qty <= 0) throw new Error('সঠিক সংখ্যা লিখুন (কমপক্ষে 1)।');
      if (!input.memberId || !input.memberName.trim()) {
        throw new Error('কে নিচ্ছেন (সদস্য) নির্বাচন করুন।');
      }

      const available = Math.max(0, input.item.goodQty - calculateOutQty(input.item.id, issues));
      if (qty > available) {
        throw new Error(
          `হাতে আছে মাত্র ${available}টি। ${qty}টি দেওয়া যাবে না।`,
        );
      }

      const id = makeId('iss');
      const docData = {
        id,
        itemId: input.item.id,
        itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
        itemCategory: input.item.category.slice(0, INVENTORY_LIMITS.CATEGORY_MAX),
        qtyIssued: qty,
        qtyReturnedGood: 0,
        qtyReturnedRepair: 0,
        qtyReturnedDamaged: 0,
        qtyLost: 0,
        qtyOpen: qty,
        memberId: input.memberId,
        memberName: input.memberName.trim().slice(0, INVENTORY_LIMITS.NAME_MAX),
        memberMobile: (input.memberMobile || '').trim().slice(0, 30),
        playerId: input.playerId || '',
        playerLabel: (input.playerLabel || '').trim().slice(0, 140),
        issuedDate: input.issuedDate,
        dueDate: input.dueDate || '',
        purpose: input.purpose.trim().slice(0, INVENTORY_LIMITS.PURPOSE_MAX),
        matchId: input.matchId || '',
        matchName: (input.matchName || '').trim().slice(0, 160),
        status: 'open' as InventoryIssueStatus,
        events: [] as InventoryIssueEvent[],
        issuedBy: uid,
        issuedByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'inventoryIssues', id), docData);
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inventoryIssues/${id}`);
      }

      return { ...docData, createdAt: null, updatedAt: null };
    },
    [firebaseUser, canEditInventory, issues, uid, actorName],
  );

  const returnIssue = useCallback(
    async (issue: InventoryIssueRecord, input: ReturnIssueInput) => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');
      const item = items.find((it) => it.id === issue.itemId);
      if (!item) throw new Error('সংশ্লিষ্ট জিনিসটি পাওয়া যায়নি।');

      const goodQty = Math.max(0, Math.trunc(input.goodQty));
      const repairQty = Math.max(0, Math.trunc(input.repairQty));
      const damagedQty = Math.max(0, Math.trunc(input.damagedQty));
      const lostQty = Math.max(0, Math.trunc(input.lostQty));
      const sum = goodQty + repairQty + damagedQty + lostQty;

      if (sum <= 0) {
        throw new Error('অন্তত 1টি ফেরত বা হারিয়েছে/নষ্ট সংখ্যা লিখুন।');
      }
      if (sum > issue.qtyOpen) {
        throw new Error(
          `বাকি আছে মাত্র ${issue.qtyOpen}টি। এর বেশি ফেরত নেওয়া যাবে না।`,
        );
      }

      const nextReturnedGood = issue.qtyReturnedGood + goodQty;
      const nextReturnedRepair = issue.qtyReturnedRepair + repairQty;
      const nextReturnedDamaged = issue.qtyReturnedDamaged + damagedQty;
      const nextLost = issue.qtyLost + lostQty;
      const nextOpen =
        issue.qtyIssued -
        nextReturnedGood -
        nextReturnedRepair -
        nextReturnedDamaged -
        nextLost;

      let nextStatus: InventoryIssueStatus = 'open';
      if (nextOpen === 0) {
        if (nextLost > 0) nextStatus = 'lost';
        else if (nextReturnedDamaged > 0) nextStatus = 'damaged';
        else nextStatus = 'returned';
      }

      const newGood = item.goodQty - repairQty - damagedQty - lostQty;
      const newRepair = item.repairQty + repairQty;
      const newDamaged = item.damagedQty + damagedQty;
      const newTotal = item.totalQty - lostQty;

      if (newGood < 0 || newTotal < 0) {
        throw new Error('মজুদে পর্যাপ্ত ভালো সংখ্যা নেই। অনুগ্রহ করে মজুদ যাচাই করুন।');
      }

      const event: InventoryIssueEvent = {
        date: input.date,
        goodQty,
        repairQty,
        damagedQty,
        lostQty,
        note: input.note.trim().slice(0, 300),
        recordedBy: uid,
        recordedByName: actorName,
        recordedAtMs: Date.now(),
      };

      const nextEvents = [...(issue.events || []), event].slice(-50);

      const batch = writeBatch(db);
      batch.update(doc(db, 'inventoryIssues', issue.id), {
        qtyReturnedGood: nextReturnedGood,
        qtyReturnedRepair: nextReturnedRepair,
        qtyReturnedDamaged: nextReturnedDamaged,
        qtyLost: nextLost,
        qtyOpen: nextOpen,
        status: nextStatus,
        events: nextEvents,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'inventoryItems', item.id), {
        totalQty: newTotal,
        goodQty: newGood,
        repairQty: newRepair,
        damagedQty: newDamaged,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inventoryIssues/${issue.id}`);
      }
    },
    [firebaseUser, canEditInventory, items, uid, actorName],
  );

  const recordPurchase = useCallback(
    async (
      input: PurchaseFormInput,
    ): Promise<{ mode: 'donation' | 'paid' | 'pending_approval' }> => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');
      const qty = Math.trunc(input.qty);
      if (qty <= 0) throw new Error('কতটি কেনা/পাওয়া হয়েছে তা লিখুন (কমপক্ষে 1)।');

      const purchaseId = makeId('ipr');
      const batch = writeBatch(db);
      const itemRef = doc(db, 'inventoryItems', input.item.id);
      const purchaseRef = doc(db, 'inventoryPurchases', purchaseId);
      const totalPrice = Math.max(0, Math.round(input.totalPrice * 100) / 100);
      const unitPrice = Math.max(0, Math.round(input.unitPrice * 100) / 100);

      if (input.isDonation) {
        if (!input.vendor.trim()) {
          throw new Error('দাতার নাম লিখুন।');
        }
        batch.set(purchaseRef, {
          id: purchaseId,
          itemId: input.item.id,
          itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
          qty,
          date: input.date,
          vendor: input.vendor.trim().slice(0, INVENTORY_LIMITS.VENDOR_MAX),
          unitPrice: 0,
          totalPrice: 0,
          isDonation: true,
          paymentStatus: 'donation',
          paymentMethod: '',
          moneyEntryId: '',
          expenseRequestId: '',
          stockApplied: true,
          fundId: '',
          note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(itemRef, {
          totalQty: input.item.totalQty + qty,
          goodQty: input.item.goodQty + qty,
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `inventoryPurchases/${purchaseId}`);
        }
        return { mode: 'donation' };
      }

      if (totalPrice <= 0) {
        throw new Error('মোট দাম 0-এর বেশি হতে হবে। বিনামূল্যে হলে "দান / অনুদান" নির্বাচন করুন।');
      }

      const fundId = input.fundId || 'sports';

      if (isPresident) {
        const entryRef = doc(collection(db, 'moneyEntries'));
        batch.set(entryRef, {
          id: entryRef.id,
          type: MoneyEntryType.EXPENSE,
          amount: totalPrice,
          date: input.date,
          fundId,
          toFundId: '',
          category: INVENTORY_EXPENSE_CATEGORY,
          personName: input.vendor.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
          memberId: '',
          chandaMonth: '',
          paymentMethod: input.paymentMethod,
          note:
            input.note.trim().slice(0, FINANCE_LIMITS.NOTE_MAX) ||
            `${input.item.name} × ${qty}টি কেনাকাটা`,
          hasReceipt: false,
          status: MoneyEntryStatus.ACTIVE,
          voidReason: '',
          voidedBy: '',
          createdBy: uid,
          createdByName: actorName,
          updatedBy: uid,
          requestId: '',
          isPresidentDirectExpense: true,
          eventId: '',
          eventName: '',
          matchId: '',
          matchName: '',
          inventoryItemId: input.item.id,
          inventoryItemName: input.item.name.slice(0, 160),
          inventoryPurchaseId: purchaseId,
          inventoryRepairId: '',
          inventoryActionQty: qty,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(purchaseRef, {
          id: purchaseId,
          itemId: input.item.id,
          itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
          qty,
          date: input.date,
          vendor: input.vendor.trim().slice(0, INVENTORY_LIMITS.VENDOR_MAX),
          unitPrice,
          totalPrice,
          isDonation: false,
          paymentStatus: 'paid',
          paymentMethod: input.paymentMethod,
          moneyEntryId: entryRef.id,
          expenseRequestId: '',
          stockApplied: true,
          fundId,
          note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(itemRef, {
          totalQty: input.item.totalQty + qty,
          goodQty: input.item.goodQty + qty,
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `inventoryPurchases/${purchaseId}`);
        }
        return { mode: 'paid' };
      }

      // Sports Secretary / General Secretary: submit linked ExpenseRequest (Prompt 3–4 rules)
      const reqRef = doc(collection(db, 'expenseRequests'));
      const reasonText =
        input.note.trim() ||
        `${input.item.name} × ${qty}টি কেনাকাটা${input.vendor.trim() ? ` (${input.vendor.trim()})` : ''}`;

      batch.set(reqRef, {
        id: reqRef.id,
        amount: totalPrice,
        category: INVENTORY_EXPENSE_CATEGORY,
        fundId,
        personName: input.vendor.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
        reason: reasonText.slice(0, FINANCE_LIMITS.NOTE_MAX),
        date: input.date,
        hasProof: false,
        status: ExpenseRequestStatus.PENDING,
        requestedBy: uid,
        requestedByName: actorName,
        requestedByRole: role as ExpenseRequesterRole,
        requestedAt: serverTimestamp(),
        approvedBy: '',
        approvedByName: '',
        rejectedBy: '',
        rejectedByName: '',
        rejectReason: '',
        paidBy: '',
        paidByName: '',
        paidEntryId: '',
        paymentMethod: '',
        resubmittedFromId: '',
        eventId: '',
        eventName: '',
        matchId: '',
        matchName: '',
        inventoryItemId: input.item.id,
        inventoryItemName: input.item.name.slice(0, 160),
        inventoryPurchaseId: purchaseId,
        inventoryRepairId: '',
        inventoryActionQty: qty,
        updatedAt: serverTimestamp(),
      });

      batch.set(purchaseRef, {
        id: purchaseId,
        itemId: input.item.id,
        itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
        qty,
        date: input.date,
        vendor: input.vendor.trim().slice(0, INVENTORY_LIMITS.VENDOR_MAX),
        unitPrice,
        totalPrice,
        isDonation: false,
        paymentStatus: 'pending_approval',
        paymentMethod: '',
        moneyEntryId: '',
        expenseRequestId: reqRef.id,
        stockApplied: false,
        fundId,
        note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
        createdBy: uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inventoryPurchases/${purchaseId}`);
      }
      return { mode: 'pending_approval' };
    },
    [firebaseUser, canEditInventory, isPresident, role, uid, actorName],
  );

  const recordRepair = useCallback(
    async (
      input: RepairFormInput,
    ): Promise<{ mode: 'free' | 'paid' | 'pending_approval' }> => {
      if (!firebaseUser || !canEditInventory) throw new Error('permission-denied');
      const qty = Math.trunc(input.qty);
      if (qty <= 0) throw new Error('কমপক্ষে 1টি মেরামত সংখ্যা দিন।');
      if (qty > input.item.repairQty) {
        throw new Error(
          `মেরামত দরকার এমন সংখ্যা মাত্র ${input.item.repairQty}টি।`,
        );
      }
      if (!input.description.trim()) {
        throw new Error('কী মেরামত করা হয়েছে তা লিখুন।');
      }

      const cost = Math.max(0, Math.round(input.cost * 100) / 100);
      const repairId = makeId('irp');
      const batch = writeBatch(db);
      const itemRef = doc(db, 'inventoryItems', input.item.id);
      const repairRef = doc(db, 'inventoryRepairs', repairId);

      if (cost === 0) {
        batch.set(repairRef, {
          id: repairId,
          itemId: input.item.id,
          itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
          qty,
          description: input.description.trim().slice(0, INVENTORY_LIMITS.DESCRIPTION_MAX),
          cost: 0,
          date: input.date,
          vendor: input.vendor.trim().slice(0, INVENTORY_LIMITS.VENDOR_MAX),
          paymentStatus: 'free',
          paymentMethod: '',
          moneyEntryId: '',
          expenseRequestId: '',
          stockApplied: true,
          fundId: '',
          note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(itemRef, {
          repairQty: input.item.repairQty - qty,
          goodQty: input.item.goodQty + qty,
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `inventoryRepairs/${repairId}`);
        }
        return { mode: 'free' };
      }

      const fundId = input.fundId || 'sports';

      if (isPresident) {
        const entryRef = doc(collection(db, 'moneyEntries'));
        batch.set(entryRef, {
          id: entryRef.id,
          type: MoneyEntryType.EXPENSE,
          amount: cost,
          date: input.date,
          fundId,
          toFundId: '',
          category: INVENTORY_REPAIR_CATEGORY,
          personName: input.vendor.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
          memberId: '',
          chandaMonth: '',
          paymentMethod: input.paymentMethod,
          note:
            input.note.trim().slice(0, FINANCE_LIMITS.NOTE_MAX) ||
            `${input.item.name} মেরামত (${input.description.trim()})`,
          hasReceipt: false,
          status: MoneyEntryStatus.ACTIVE,
          voidReason: '',
          voidedBy: '',
          createdBy: uid,
          createdByName: actorName,
          updatedBy: uid,
          requestId: '',
          isPresidentDirectExpense: true,
          eventId: '',
          eventName: '',
          matchId: '',
          matchName: '',
          inventoryItemId: input.item.id,
          inventoryItemName: input.item.name.slice(0, 160),
          inventoryPurchaseId: '',
          inventoryRepairId: repairId,
          inventoryActionQty: qty,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(repairRef, {
          id: repairId,
          itemId: input.item.id,
          itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
          qty,
          description: input.description.trim().slice(0, INVENTORY_LIMITS.DESCRIPTION_MAX),
          cost,
          date: input.date,
          vendor: input.vendor.trim().slice(0, INVENTORY_LIMITS.VENDOR_MAX),
          paymentStatus: 'paid',
          paymentMethod: input.paymentMethod,
          moneyEntryId: entryRef.id,
          expenseRequestId: '',
          stockApplied: true,
          fundId,
          note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(itemRef, {
          repairQty: input.item.repairQty - qty,
          goodQty: input.item.goodQty + qty,
          updatedAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `inventoryRepairs/${repairId}`);
        }
        return { mode: 'paid' };
      }

      const reqRef = doc(collection(db, 'expenseRequests'));
      batch.set(reqRef, {
        id: reqRef.id,
        amount: cost,
        category: INVENTORY_REPAIR_CATEGORY,
        fundId,
        personName: input.vendor.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
        reason: `${input.item.name} মেরামত (×${qty}): ${input.description.trim()}`.slice(
          0,
          FINANCE_LIMITS.NOTE_MAX,
        ),
        date: input.date,
        hasProof: false,
        status: ExpenseRequestStatus.PENDING,
        requestedBy: uid,
        requestedByName: actorName,
        requestedByRole: role as ExpenseRequesterRole,
        requestedAt: serverTimestamp(),
        approvedBy: '',
        approvedByName: '',
        rejectedBy: '',
        rejectedByName: '',
        rejectReason: '',
        paidBy: '',
        paidByName: '',
        paidEntryId: '',
        paymentMethod: '',
        resubmittedFromId: '',
        eventId: '',
        eventName: '',
        matchId: '',
        matchName: '',
        inventoryItemId: input.item.id,
        inventoryItemName: input.item.name.slice(0, 160),
        inventoryPurchaseId: '',
        inventoryRepairId: repairId,
        inventoryActionQty: qty,
        updatedAt: serverTimestamp(),
      });

      batch.set(repairRef, {
        id: repairId,
        itemId: input.item.id,
        itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
        qty,
        description: input.description.trim().slice(0, INVENTORY_LIMITS.DESCRIPTION_MAX),
        cost,
        date: input.date,
        vendor: input.vendor.trim().slice(0, INVENTORY_LIMITS.VENDOR_MAX),
        paymentStatus: 'pending_approval',
        paymentMethod: '',
        moneyEntryId: '',
        expenseRequestId: reqRef.id,
        stockApplied: false,
        fundId,
        note: input.note.trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
        createdBy: uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inventoryRepairs/${repairId}`);
      }
      return { mode: 'pending_approval' };
    },
    [firebaseUser, canEditInventory, isPresident, role, uid, actorName],
  );

  const adjustStock = useCallback(
    async (input: StockAdjustmentInput) => {
      if (!firebaseUser || !canAdminInventory) throw new Error('permission-denied');
      const totalQty = Math.trunc(input.totalQty);
      const goodQty = Math.trunc(input.goodQty);
      const repairQty = Math.trunc(input.repairQty);
      const damagedQty = Math.trunc(input.damagedQty);
      const reason = input.reason.trim().slice(0, INVENTORY_LIMITS.REASON_MAX);

      if (!reason) throw new Error('মজুদ সংশোধনের কারণ লেখা বাধ্যতামূলক।');
      if (totalQty < 0 || goodQty < 0 || repairQty < 0 || damagedQty < 0) {
        throw new Error('মজুদ সংখ্যা শূন্যের কম হতে পারবে না।');
      }
      if (goodQty + repairQty + damagedQty !== totalQty) {
        throw new Error(
          `ভালো (${goodQty}) + মেরামত দরকার (${repairQty}) + নষ্ট (${damagedQty}) = ${goodQty + repairQty + damagedQty}, যা মোট (${totalQty})-এর সমান নয়।`,
        );
      }

      const out = calculateOutQty(input.item.id, issues);
      if (goodQty < out) {
        throw new Error(
          `বর্তমানে ${out}টি বাইরে আছে। তাই ভালো সংখ্যা ${out}-এর কম করা যাবে না।`,
        );
      }

      const adjId = makeId('iadj');
      const batch = writeBatch(db);
      batch.update(doc(db, 'inventoryItems', input.item.id), {
        totalQty,
        goodQty,
        repairQty,
        damagedQty,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'inventoryAdjustments', adjId), {
        id: adjId,
        itemId: input.item.id,
        itemName: input.item.name.slice(0, INVENTORY_LIMITS.NAME_MAX),
        beforeTotal: input.item.totalQty,
        beforeGood: input.item.goodQty,
        beforeRepair: input.item.repairQty,
        beforeDamaged: input.item.damagedQty,
        afterTotal: totalQty,
        afterGood: goodQty,
        afterRepair: repairQty,
        afterDamaged: damagedQty,
        reason,
        actorUid: uid,
        actorName,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inventoryAdjustments/${adjId}`);
      }
    },
    [firebaseUser, canAdminInventory, issues, uid, actorName],
  );

  const addBuyListItem = useCallback(
    async (input: { name: string; qty: number; category?: string; note?: string }) => {
      if (!firebaseUser || !canAdminInventory) throw new Error('permission-denied');
      const name = input.name.trim().slice(0, INVENTORY_LIMITS.NAME_MAX);
      const qty = Math.trunc(input.qty);
      if (!name) throw new Error('জিনিসের নাম লিখুন।');
      if (!Number.isFinite(qty) || qty <= 0) throw new Error('সঠিক সংখ্যা লিখুন (কমপক্ষে 1)।');

      const id = makeId('buy');
      const category = (input.category || 'সাধারণ').trim().slice(0, INVENTORY_LIMITS.CATEGORY_MAX) || 'সাধারণ';
      const note = (input.note || '').trim().slice(0, INVENTORY_LIMITS.NOTE_MAX);
      const batch = writeBatch(db);
      batch.set(doc(db, 'inventoryBuyList', id), {
        id,
        name,
        qty,
        category,
        note,
        status: 'pending',
        linkedItemId: '',
        createdBy: uid,
        createdByName: actorName,
        boughtBy: '',
        boughtByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inventoryBuyList/${id}`);
      }
    },
    [firebaseUser, canAdminInventory, uid, actorName],
  );

  const markBuyListItemBought = useCallback(
    async (
      buyItem: InventoryBuyListItemRecord,
    ): Promise<{ itemId: string; merged: boolean }> => {
      if (!firebaseUser || !canAdminInventory) throw new Error('permission-denied');
      if (buyItem.status !== 'pending') {
        throw new Error('এই জিনিসটি আগেই কেনা হিসেবে চিহ্নিত হয়েছে।');
      }

      const normalizedName = buyItem.name.trim().toLowerCase();
      const existing = items.find(
        (it) => !it.archived && it.name.trim().toLowerCase() === normalizedName,
      );

      const batch = writeBatch(db);
      let targetItemId = '';

      if (existing) {
        targetItemId = existing.id;
        batch.update(doc(db, 'inventoryItems', existing.id), {
          totalQty: existing.totalQty + buyItem.qty,
          goodQty: existing.goodQty + buyItem.qty,
          updatedAt: serverTimestamp(),
        });
      } else {
        targetItemId = makeId('inv');
        batch.set(doc(db, 'inventoryItems', targetItemId), {
          id: targetItemId,
          name: buyItem.name.trim().slice(0, INVENTORY_LIMITS.NAME_MAX),
          category: (buyItem.category || 'সাধারণ').trim().slice(0, INVENTORY_LIMITS.CATEGORY_MAX) || 'সাধারণ',
          totalQty: buyItem.qty,
          goodQty: buyItem.qty,
          repairQty: 0,
          damagedQty: 0,
          minStockLevel: null,
          location: '',
          note: (buyItem.note || '').trim().slice(0, INVENTORY_LIMITS.NOTE_MAX),
          hasPhoto: false,
          archived: false,
          createdBy: uid,
          createdByName: actorName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'inventoryBuyList', buyItem.id), {
        status: 'bought',
        linkedItemId: targetItemId,
        boughtBy: uid,
        boughtByName: actorName,
        boughtAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inventoryBuyList/${buyItem.id}`);
      }

      return { itemId: targetItemId, merged: Boolean(existing) };
    },
    [firebaseUser, canAdminInventory, items, uid, actorName],
  );

  const deleteBuyListItem = useCallback(
    async (buyItemId: string) => {
      if (!firebaseUser || !canAdminInventory) throw new Error('permission-denied');
      try {
        await deleteDoc(doc(db, 'inventoryBuyList', buyItemId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `inventoryBuyList/${buyItemId}`);
      }
    },
    [firebaseUser, canAdminInventory],
  );

  const value = useMemo<InventoryContextValue>(
    () => ({
      items,
      activeItems,
      itemPhotoMap,
      issues,
      openIssues,
      overdueIssues,
      purchases,
      repairs,
      adjustments,
      buyList,
      pendingBuyList,
      summary,
      lowStockItems,
      allCategories,
      loading,
      canEditInventory,
      canAdminInventory,
      isPresident,
      getItemById,
      getOutQty,
      getOnHandQty,
      getMemberOpenIssues,
      saveItem,
      archiveItem,
      setMinStockLevel,
      issueItem,
      returnIssue,
      recordPurchase,
      recordRepair,
      adjustStock,
      addBuyListItem,
      markBuyListItemBought,
      deleteBuyListItem,
    }),
    [
      items,
      activeItems,
      itemPhotoMap,
      issues,
      openIssues,
      overdueIssues,
      purchases,
      repairs,
      adjustments,
      buyList,
      pendingBuyList,
      summary,
      lowStockItems,
      allCategories,
      loading,
      canEditInventory,
      canAdminInventory,
      isPresident,
      getItemById,
      getOutQty,
      getOnHandQty,
      getMemberOpenIssues,
      saveItem,
      archiveItem,
      setMinStockLevel,
      issueItem,
      returnIssue,
      recordPurchase,
      recordRepair,
      adjustStock,
      addBuyListItem,
      markBuyListItemBought,
      deleteBuyListItem,
    ],
  );

  return (
    <InventoryContext.Provider value={value}>
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory(): InventoryContextValue {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error('useInventory must be used within InventoryProvider');
  return ctx;
}
