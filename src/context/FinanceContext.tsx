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
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import {
  buildMemberChandaLedger,
  calculateFinanceTotals,
  formatMoney,
  getCurrentMonth,
  type FinanceTotals,
  type MemberChandaLedger,
} from '../lib/finance';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { AccountStatus, ClubRole, MemberStatus, OperationType } from '../types/club';
import {
  DEFAULT_APPROVAL_THRESHOLD,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_FUNDS,
  DEFAULT_INCOME_CATEGORIES,
  ExpenseRequestStatus,
  FINANCE_LIMITS,
  MoneyEntryStatus,
  MoneyEntryType,
  type ApprovalSettingsRecord,
  type ChandaSettingsRecord,
  type ChandaWaiverRecord,
  type ExpenseRequesterRole,
  type ExpenseRequestFormInput,
  type ExpenseRequestRecord,
  type FundColor,
  type FundRecord,
  type MoneyCategoryRecord,
  type MoneyEntryAuditRecord,
  type MoneyEntryFormInput,
  type MoneyEntryRecord,
  type PaymentMethod,
  type ReportPeriodPreset,
} from '../types/finance';

export type EntryFilterType =
  | 'all'
  | 'income'
  | 'expense'
  | 'donation'
  | 'chanda'
  | 'transfer';

const FINANCE_UI_KEY = 'bgsc_finance_ui_v1';

interface SavedFinanceUi {
  selectedMonth: string;
  entryFilter: EntryFilterType;
  entrySearch: string;
  chandaMonth: string;
  chandaSearch: string;
  reportPreset: ReportPeriodPreset;
  reportCustomFrom: string;
  reportCustomTo: string;
}

function getDefaultMonthBounds(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const last = new Date(y, m, 0).getDate();
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
}

function loadFinanceUi(): SavedFinanceUi {
  const cur = getCurrentMonth();
  const bounds = getDefaultMonthBounds();
  try {
    const raw = window.sessionStorage.getItem(FINANCE_UI_KEY);
    if (!raw) {
      return {
        selectedMonth: cur,
        entryFilter: 'all',
        entrySearch: '',
        chandaMonth: cur,
        chandaSearch: '',
        reportPreset: 'this_month',
        reportCustomFrom: bounds.from,
        reportCustomTo: bounds.to,
      };
    }
    const p = JSON.parse(raw) as Partial<SavedFinanceUi>;
    return {
      selectedMonth:
        typeof p.selectedMonth === 'string' && /^\d{4}-\d{2}$/.test(p.selectedMonth)
          ? p.selectedMonth
          : cur,
      entryFilter:
        p.entryFilter === 'income' ||
        p.entryFilter === 'expense' ||
        p.entryFilter === 'donation' ||
        p.entryFilter === 'chanda' ||
        p.entryFilter === 'transfer'
          ? p.entryFilter
          : 'all',
      entrySearch: typeof p.entrySearch === 'string' ? p.entrySearch : '',
      chandaMonth: cur,
      chandaSearch: typeof p.chandaSearch === 'string' ? p.chandaSearch : '',
      reportPreset:
        p.reportPreset === 'last_month' ||
        p.reportPreset === 'this_year' ||
        p.reportPreset === 'custom'
          ? p.reportPreset
          : 'this_month',
      reportCustomFrom:
        typeof p.reportCustomFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.reportCustomFrom)
          ? p.reportCustomFrom
          : bounds.from,
      reportCustomTo:
        typeof p.reportCustomTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.reportCustomTo)
          ? p.reportCustomTo
          : bounds.to,
    };
  } catch {
    return {
      selectedMonth: cur,
      entryFilter: 'all',
      entrySearch: '',
      chandaMonth: cur,
      chandaSearch: '',
      reportPreset: 'this_month',
      reportCustomFrom: bounds.from,
      reportCustomTo: bounds.to,
    };
  }
}

export interface FinanceContextValue {
  funds: FundRecord[];
  entries: MoneyEntryRecord[];
  audits: MoneyEntryAuditRecord[];
  receiptMap: Record<string, string>;
  customCategories: MoneyCategoryRecord[];
  incomeCategories: string[];
  expenseCategories: string[];
  chandaSettings: ChandaSettingsRecord | null;
  chandaWaivers: ChandaWaiverRecord[];
  totals: FinanceTotals;
  chandaLedgers: Record<string, MemberChandaLedger>;
  totalDueAmount: number;
  dueMemberCount: number;
  approvalThreshold: number;
  approvalSettings: ApprovalSettingsRecord | null;
  expenseRequests: ExpenseRequestRecord[];
  pendingRequestCount: number;
  approvedUnpaidCount: number;
  myPendingRequestCount: number;
  myRejectedRequestCount: number;
  loading: boolean;
  canManageFinance: boolean;
  isPresident: boolean;
  isCashier: boolean;
  isCommittee: boolean;
  canRequestExpense: boolean;
  selectedMonth: string;
  entryFilter: EntryFilterType;
  entrySearch: string;
  chandaMonth: string;
  chandaSearch: string;
  reportPreset: ReportPeriodPreset;
  reportCustomFrom: string;
  reportCustomTo: string;
  setSelectedMonth: (m: string) => void;
  setEntryFilter: (f: EntryFilterType) => void;
  setEntrySearch: (s: string) => void;
  setChandaMonth: (m: string) => void;
  setChandaSearch: (s: string) => void;
  setReportPreset: (p: ReportPeriodPreset) => void;
  setReportCustomFrom: (d: string) => void;
  setReportCustomTo: (d: string) => void;
  addFund: (name: string, color: FundColor) => Promise<void>;
  renameFund: (fund: FundRecord, name: string, color: FundColor) => Promise<void>;
  setOpeningBalance: (fund: FundRecord, amount: number, date: string) => Promise<void>;
  addCategory: (name: string, kind: 'income' | 'expense') => Promise<void>;
  saveChandaSettings: (amount: number, fundId: string) => Promise<void>;
  saveApprovalThreshold: (threshold: number) => Promise<void>;
  createEntry: (input: MoneyEntryFormInput) => Promise<MoneyEntryRecord>;
  updateEntry: (entry: MoneyEntryRecord, input: MoneyEntryFormInput) => Promise<void>;
  voidEntry: (entry: MoneyEntryRecord, reason: string) => Promise<void>;
  waiveChandaDue: (memberId: string, month: string, amount: number, reason: string) => Promise<void>;
  createExpenseRequest: (input: ExpenseRequestFormInput) => Promise<ExpenseRequestRecord>;
  approveExpenseRequest: (req: ExpenseRequestRecord) => Promise<void>;
  rejectExpenseRequest: (req: ExpenseRequestRecord, reason: string) => Promise<void>;
  payExpenseRequest: (
    req: ExpenseRequestRecord,
    paymentMethod: PaymentMethod,
    date: string,
    receiptDataUrl: string | null,
  ) => Promise<MoneyEntryRecord>;
  fetchRequestProof: (requestId: string) => Promise<string | null>;
  getFundName: (fundId: string) => string;
}

export const FinanceContext = createContext<FinanceContextValue | null>(null);

function tsToMillis(ts?: { toMillis?: () => number; seconds?: number } | null): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') {
    try {
      return ts.toMillis();
    } catch {
      return 0;
    }
  }
  if (typeof ts.seconds === 'number') {
    return ts.seconds * 1000;
  }
  return 0;
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const { members } = useMembers();

  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const isPresident = isApproved && profile?.role === ClubRole.PRESIDENT;
  const isCashier = isApproved && profile?.role === ClubRole.CASHIER;
  const canManageFinance = isPresident || isCashier;
  const isCommittee = isApproved && profile?.role !== ClubRole.MEMBER;
  const canRequestExpense =
    isApproved &&
    (profile?.role === ClubRole.CASHIER ||
      profile?.role === ClubRole.GENERAL_SECRETARY ||
      profile?.role === ClubRole.SPORTS_SECRETARY ||
      profile?.role === ClubRole.SOCIAL_WELFARE_SECRETARY);

  const [storedFunds, setStoredFunds] = useState<FundRecord[]>([]);
  const [entries, setEntries] = useState<MoneyEntryRecord[]>([]);
  const [audits, setAudits] = useState<MoneyEntryAuditRecord[]>([]);
  const [receiptMap, setReceiptMap] = useState<Record<string, string>>({});
  const [customCategories, setCustomCategories] = useState<MoneyCategoryRecord[]>([]);
  const [chandaSettings, setChandaSettings] = useState<ChandaSettingsRecord | null>(null);
  const [chandaWaivers, setChandaWaivers] = useState<ChandaWaiverRecord[]>([]);
  const [approvalSettings, setApprovalSettings] = useState<ApprovalSettingsRecord | null>(null);
  const [expenseRequests, setExpenseRequests] = useState<ExpenseRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const initialUi = useMemo(() => loadFinanceUi(), []);
  const [selectedMonth, setSelectedMonth] = useState(initialUi.selectedMonth);
  const [entryFilter, setEntryFilter] = useState<EntryFilterType>(initialUi.entryFilter);
  const [entrySearch, setEntrySearch] = useState(initialUi.entrySearch);
  const [chandaMonth, setChandaMonth] = useState(initialUi.chandaMonth);
  const [chandaSearch, setChandaSearch] = useState(initialUi.chandaSearch);
  const [reportPreset, setReportPreset] = useState<ReportPeriodPreset>(initialUi.reportPreset);
  const [reportCustomFrom, setReportCustomFrom] = useState(initialUi.reportCustomFrom);
  const [reportCustomTo, setReportCustomTo] = useState(initialUi.reportCustomTo);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        FINANCE_UI_KEY,
        JSON.stringify({
          selectedMonth,
          entryFilter,
          entrySearch,
          chandaMonth,
          chandaSearch,
          reportPreset,
          reportCustomFrom,
          reportCustomTo,
        }),
      );
    } catch {
      // Ignore storage error
    }
  }, [
    selectedMonth,
    entryFilter,
    entrySearch,
    chandaMonth,
    chandaSearch,
    reportPreset,
    reportCustomFrom,
    reportCustomTo,
  ]);

  const shouldSubscribeHeavyFinance = useIdleActivation(
    isApproved && Boolean(firebaseUser),
    ['/finance'],
    false,
    700,
  );

  useEffect(() => {
    if (!isApproved || !firebaseUser) {
      setStoredFunds([]);
      setEntries([]);
      setCustomCategories([]);
      setChandaSettings(null);
      setApprovalSettings(null);
      setExpenseRequests([]);
      setLoading(false);
      return;
    }

    const fundsCacheKey = `cm_swr_funds_v1_${firebaseUser.uid}`;
    const entriesCacheKey = `cm_swr_entries_v1_${firebaseUser.uid}`;
    const cachedFunds = readSwrCache<FundRecord[]>(fundsCacheKey);
    const cachedEntries = readSwrCache<MoneyEntryRecord[]>(entriesCacheKey);

    if (cachedFunds) setStoredFunds(cachedFunds);
    if (cachedEntries) {
      setEntries(cachedEntries);
      setLoading(false);
    } else {
      setLoading(true);
    }
    let entriesLoaded = Boolean(cachedEntries);

    const unsubFunds = onSnapshot(
      query(collection(db, 'funds'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FundRecord);
        setStoredFunds(list);
        writeSwrCache(fundsCacheKey, list, 60_000);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'funds'),
    );

    const unsubEntries = onSnapshot(
      query(collection(db, 'moneyEntries'), limit(500)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MoneyEntryRecord)
          .sort((a, b) => {
            if (b.date !== a.date) return b.date.localeCompare(a.date);
            return tsToMillis(b.createdAt) - tsToMillis(a.createdAt);
          });
        setEntries(list);
        writeSwrCache(entriesCacheKey, list, 200_000);
        entriesLoaded = true;
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'moneyEntries');
      },
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'moneyCategories'), limit(100)),
      (snap) => {
        setCustomCategories(snap.docs.map((d) => d.data() as MoneyCategoryRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'moneyCategories'),
    );

    const unsubChanda = onSnapshot(
      doc(db, 'financeSettings', 'chanda'),
      (snap) => {
        setChandaSettings(snap.exists() ? (snap.data() as ChandaSettingsRecord) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'financeSettings/chanda'),
    );

    const unsubApprovalSettings = onSnapshot(
      doc(db, 'financeSettings', 'approval'),
      (snap) => {
        setApprovalSettings(snap.exists() ? (snap.data() as ApprovalSettingsRecord) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'financeSettings/approval'),
    );

    // Expense requests: president & cashier see all; secretary roles see ONLY own; member sees none
    const unsubRequests = canManageFinance
      ? onSnapshot(
          query(collection(db, 'expenseRequests'), limit(300)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as ExpenseRequestRecord)
              .sort(
                (a, b) =>
                  (b.requestedAt?.toMillis?.() ?? 0) - (a.requestedAt?.toMillis?.() ?? 0) ||
                  b.date.localeCompare(a.date),
              );
            setExpenseRequests(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenseRequests'),
        )
      : canRequestExpense
        ? onSnapshot(
            query(
              collection(db, 'expenseRequests'),
              where('requestedBy', '==', firebaseUser.uid),
              limit(200),
            ),
            (snap) => {
              const list = snap.docs
                .map((d) => d.data() as ExpenseRequestRecord)
                .sort(
                  (a, b) =>
                    (b.requestedAt?.toMillis?.() ?? 0) - (a.requestedAt?.toMillis?.() ?? 0) ||
                    b.date.localeCompare(a.date),
                );
              setExpenseRequests(list);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'expenseRequests'),
          )
        : () => {};

    if (!canManageFinance && !canRequestExpense) {
      setExpenseRequests([]);
    }

    const fallbackTimer = window.setTimeout(() => {
      if (!entriesLoaded) setLoading(false);
    }, 3000);

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubFunds();
      unsubEntries();
      unsubCategories();
      unsubChanda();
      unsubApprovalSettings();
      unsubRequests();
    };
  }, [isApproved, canManageFinance, canRequestExpense, firebaseUser]);

  // Defer secondary heavy collections (base64 receipts, audits, waivers) until /finance or idle
  useEffect(() => {
    if (!shouldSubscribeHeavyFinance || !isApproved || !firebaseUser) {
      if (!isApproved || !firebaseUser) {
        setAudits([]);
        setReceiptMap({});
        setChandaWaivers([]);
      }
      return;
    }

    const unsubAudits = isCommittee
      ? onSnapshot(
          query(collection(db, 'moneyEntryAudits'), limit(500)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as MoneyEntryAuditRecord)
              .sort(
                (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
              );
            setAudits(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'moneyEntryAudits'),
        )
      : () => {};

    if (!isCommittee) setAudits([]);

    const unsubReceipts = onSnapshot(
      query(collection(db, 'moneyReceipts'), limit(300)),
      (snap) => {
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { entryId?: string; dataUrl?: string };
          if (data.dataUrl) map[data.entryId || d.id] = data.dataUrl;
        });
        setReceiptMap(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'moneyReceipts'),
    );

    const unsubWaivers = onSnapshot(
      query(collection(db, 'chandaWaivers'), limit(300)),
      (snap) => {
        setChandaWaivers(snap.docs.map((d) => d.data() as ChandaWaiverRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chandaWaivers'),
    );

    return () => {
      unsubAudits();
      unsubReceipts();
      unsubWaivers();
    };
  }, [shouldSubscribeHeavyFinance, isApproved, isCommittee, firebaseUser]);

  // Merge 4 default funds with any stored overrides + custom funds (zero DB seeding on mount!)
  const funds = useMemo<FundRecord[]>(() => {
    const storedMap = new Map(storedFunds.map((f) => [f.id, f]));
    const defaults = DEFAULT_FUNDS.map((df) => storedMap.get(df.id) || df);
    const defaultIds = new Set(DEFAULT_FUNDS.map((df) => df.id));
    const extras = storedFunds
      .filter((f) => !defaultIds.has(f.id))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return [...defaults, ...extras];
  }, [storedFunds]);

  const incomeCategories = useMemo(() => {
    const custom = customCategories.filter((c) => c.kind === 'income').map((c) => c.name);
    return Array.from(new Set([...DEFAULT_INCOME_CATEGORIES, ...custom]));
  }, [customCategories]);

  const expenseCategories = useMemo(() => {
    const custom = customCategories.filter((c) => c.kind === 'expense').map((c) => c.name);
    return Array.from(new Set([...DEFAULT_EXPENSE_CATEGORIES, ...custom]));
  }, [customCategories]);

  const currentMonth = getCurrentMonth();
  const totals = useMemo(
    () => calculateFinanceTotals(funds, entries, currentMonth),
    [funds, entries, currentMonth],
  );

  const chandaLedgers = useMemo(() => {
    const map: Record<string, MemberChandaLedger> = {};
    for (const m of members) {
      map[m.id] = buildMemberChandaLedger(m, entries, chandaWaivers, chandaSettings, chandaMonth);
    }
    return map;
  }, [members, entries, chandaWaivers, chandaSettings, chandaMonth]);

  const { totalDueAmount, dueMemberCount } = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const m of members) {
      const ledger = chandaLedgers[m.id];
      if (!ledger) continue;
      if (ledger.totalDue > 0 && (m.status === MemberStatus.ACTIVE || ledger.totalDue > 0)) {
        total += ledger.totalDue;
        count += 1;
      }
    }
    return { totalDueAmount: total, dueMemberCount: count };
  }, [members, chandaLedgers]);

  const approvalThreshold = approvalSettings?.threshold ?? DEFAULT_APPROVAL_THRESHOLD;

  const {
    pendingRequestCount,
    approvedUnpaidCount,
    myPendingRequestCount,
    myRejectedRequestCount,
  } = useMemo(() => {
    let pending = 0;
    let approvedUnpaid = 0;
    let myPending = 0;
    let myRejected = 0;
    const uid = firebaseUser?.uid || '';
    for (const r of expenseRequests) {
      if (r.status === ExpenseRequestStatus.PENDING) {
        pending += 1;
        if (r.requestedBy === uid) myPending += 1;
      } else if (r.status === ExpenseRequestStatus.APPROVED) {
        approvedUnpaid += 1;
      } else if (r.status === ExpenseRequestStatus.REJECTED && r.requestedBy === uid) {
        myRejected += 1;
      }
    }
    return {
      pendingRequestCount: pending,
      approvedUnpaidCount: approvedUnpaid,
      myPendingRequestCount: myPending,
      myRejectedRequestCount: myRejected,
    };
  }, [expenseRequests, firebaseUser?.uid]);

  const getFundName = useCallback(
    (fundId: string) => funds.find((f) => f.id === fundId)?.name || 'অজানা তহবিল',
    [funds],
  );

  const actorName = profile?.name || 'ব্যবহারকারী';

  const addFund = useCallback(
    async (name: string, color: FundColor) => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const ref = doc(collection(db, 'funds'));
      const cleanName = name.trim().slice(0, FINANCE_LIMITS.FUND_NAME_MAX);
      try {
        await setDoc(ref, {
          id: ref.id,
          name: cleanName,
          color,
          isDefault: false,
          hasOpeningBalance: false,
          sortOrder: funds.length + 1,
          createdBy: firebaseUser.uid,
          updatedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `funds/${ref.id}`);
      }
    },
    [firebaseUser, canManageFinance, funds.length],
  );

  const renameFund = useCallback(
    async (fund: FundRecord, name: string, color: FundColor) => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const cleanName = name.trim().slice(0, FINANCE_LIMITS.FUND_NAME_MAX);
      const existsInDb = storedFunds.some((f) => f.id === fund.id);
      const ref = doc(db, 'funds', fund.id);
      try {
        if (existsInDb) {
          const batch = writeBatch(db);
          batch.update(ref, {
            name: cleanName,
            color,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else {
          await setDoc(ref, {
            id: fund.id,
            name: cleanName,
            color,
            isDefault: fund.isDefault,
            hasOpeningBalance: false,
            sortOrder: fund.sortOrder,
            createdBy: firebaseUser.uid,
            updatedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `funds/${fund.id}`);
      }
    },
    [firebaseUser, canManageFinance, storedFunds],
  );

  const setOpeningBalance = useCallback(
    async (fund: FundRecord, amount: number, date: string) => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const existsInDb = storedFunds.some((f) => f.id === fund.id);
      const fundRef = doc(db, 'funds', fund.id);
      const entryRef = doc(collection(db, 'moneyEntries'));
      try {
        const batch = writeBatch(db);
        if (existsInDb) {
          batch.update(fundRef, {
            hasOpeningBalance: true,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(fundRef, {
            id: fund.id,
            name: fund.name,
            color: fund.color,
            isDefault: fund.isDefault,
            hasOpeningBalance: true,
            sortOrder: fund.sortOrder,
            createdBy: firebaseUser.uid,
            updatedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(entryRef, {
          id: entryRef.id,
          type: MoneyEntryType.OPENING,
          amount,
          date,
          fundId: fund.id,
          toFundId: '',
          category: 'শুরুর ব্যালেন্স',
          personName: fund.name,
          memberId: '',
          chandaMonth: '',
          paymentMethod: 'Cash',
          note: `${fund.name}-এর শুরুর ব্যালেন্স`,
          hasReceipt: false,
          status: MoneyEntryStatus.ACTIVE,
          voidReason: '',
          voidedBy: '',
          createdBy: firebaseUser.uid,
          createdByName: actorName.slice(0, 100),
          updatedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `funds/${fund.id}`);
      }
    },
    [firebaseUser, canManageFinance, storedFunds, actorName],
  );

  const addCategory = useCallback(
    async (name: string, kind: 'income' | 'expense') => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const ref = doc(collection(db, 'moneyCategories'));
      try {
        await setDoc(ref, {
          id: ref.id,
          name: name.trim().slice(0, FINANCE_LIMITS.CATEGORY_NAME_MAX),
          kind,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `moneyCategories/${ref.id}`);
      }
    },
    [firebaseUser, canManageFinance],
  );

  const saveChandaSettings = useCallback(
    async (amount: number, fundId: string) => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const effectiveFromMonth = chandaSettings?.effectiveFromMonth || getCurrentMonth();
      try {
        await setDoc(doc(db, 'financeSettings', 'chanda'), {
          amount,
          fundId,
          effectiveFromMonth,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'financeSettings/chanda');
      }
    },
    [firebaseUser, canManageFinance, chandaSettings],
  );

  const createEntry = useCallback(
    async (input: MoneyEntryFormInput): Promise<MoneyEntryRecord> => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const ref = doc(collection(db, 'moneyEntries'));
      const hasReceipt = Boolean(input.receiptDataUrl);
      const batch = writeBatch(db);

      const category =
        input.type === MoneyEntryType.TRANSFER
          ? 'তহবিল স্থানান্তর'
          : input.type === MoneyEntryType.OPENING
            ? 'শুরুর ব্যালেন্স'
            : input.type === MoneyEntryType.CHANDA
              ? 'চাঁদা'
              : input.type === MoneyEntryType.DONATION
                ? 'অনুদান'
                : input.category.trim();

      const isPresidentDirectExpense = isPresident && input.type === MoneyEntryType.EXPENSE;
      const data = {
        id: ref.id,
        type: input.type,
        amount: input.amount,
        date: input.date,
        fundId: input.fundId,
        toFundId: input.type === MoneyEntryType.TRANSFER ? input.toFundId : '',
        category: category.slice(0, 80),
        personName: input.personName.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
        memberId:
          input.type === MoneyEntryType.CHANDA || input.type === MoneyEntryType.DONATION
            ? input.memberId
            : '',
        chandaMonth: input.type === MoneyEntryType.CHANDA ? input.chandaMonth : '',
        paymentMethod: input.paymentMethod,
        note: input.note.trim().slice(0, FINANCE_LIMITS.NOTE_MAX),
        hasReceipt,
        status: MoneyEntryStatus.ACTIVE,
        voidReason: '',
        voidedBy: '',
        createdBy: firebaseUser.uid,
        createdByName: actorName.slice(0, 100),
        updatedBy: firebaseUser.uid,
        requestId: '',
        isPresidentDirectExpense,
        eventId: input.eventId || '',
        eventName: (input.eventName || '').trim().slice(0, 160),
        matchId: input.matchId || '',
        matchName: (input.matchName || '').trim().slice(0, 160),
        ...(input.inventoryItemId
          ? {
              inventoryItemId: input.inventoryItemId,
              inventoryItemName: (input.inventoryItemName || '').trim().slice(0, 160),
              inventoryPurchaseId: input.inventoryPurchaseId || '',
              inventoryRepairId: input.inventoryRepairId || '',
              inventoryActionQty: input.inventoryActionQty ?? 0,
            }
          : {}),
        ...(input.aidCaseId
          ? {
              aidCaseId: input.aidCaseId,
              aidCaseTitle: (input.aidCaseTitle || '').trim().slice(0, 160),
              donorAnonymous: Boolean(input.donorAnonymous),
            }
          : {}),
        ...(input.socialActivityId
          ? {
              socialActivityId: input.socialActivityId,
              socialActivityName: (input.socialActivityName || '').trim().slice(0, 160),
            }
          : {}),
        ...(input.tournamentId
          ? {
              tournamentId: input.tournamentId,
              tournamentName: (input.tournamentName || '').trim().slice(0, 160),
              tournamentTeamId: input.tournamentTeamId || '',
              tournamentTeamName: (input.tournamentTeamName || '').trim().slice(0, 120),
            }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(ref, data);

      if (hasReceipt && input.receiptDataUrl) {
        batch.set(doc(db, 'moneyReceipts', ref.id), {
          entryId: ref.id,
          dataUrl: input.receiptDataUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `moneyEntries/${ref.id}`);
      }

      return { ...data, createdAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canManageFinance, isPresident, actorName],
  );

  const updateEntry = useCallback(
    async (entry: MoneyEntryRecord, input: MoneyEntryFormInput) => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const batch = writeBatch(db);
      const finalHasReceipt = input.receiptRemoved
        ? false
        : input.receiptChanged
          ? Boolean(input.receiptDataUrl)
          : Boolean(entry.hasReceipt);

      const category =
        entry.type === MoneyEntryType.TRANSFER
          ? 'তহবিল স্থানান্তর'
          : entry.type === MoneyEntryType.OPENING
            ? 'শুরুর ব্যালেন্স'
            : entry.type === MoneyEntryType.CHANDA
              ? 'চাঁদা'
              : entry.type === MoneyEntryType.DONATION
                ? 'অনুদান'
                : input.category.trim();

      batch.update(doc(db, 'moneyEntries', entry.id), {
        amount: input.amount,
        date: input.date,
        fundId: input.fundId,
        toFundId: entry.type === MoneyEntryType.TRANSFER ? input.toFundId : '',
        category: category.slice(0, 80),
        personName: input.personName.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
        memberId:
          entry.type === MoneyEntryType.CHANDA || entry.type === MoneyEntryType.DONATION
            ? input.memberId
            : '',
        chandaMonth: entry.type === MoneyEntryType.CHANDA ? input.chandaMonth : '',
        paymentMethod: input.paymentMethod,
        note: input.note.trim().slice(0, FINANCE_LIMITS.NOTE_MAX),
        hasReceipt: finalHasReceipt,
        ...(input.eventId !== undefined
          ? {
              eventId: input.eventId || '',
              eventName: (input.eventName || '').trim().slice(0, 160),
            }
          : {}),
        ...(input.matchId !== undefined
          ? {
              matchId: input.matchId || '',
              matchName: (input.matchName || '').trim().slice(0, 160),
            }
          : {}),
        ...(input.inventoryItemId !== undefined
          ? {
              inventoryItemId: input.inventoryItemId || '',
              inventoryItemName: (input.inventoryItemName || '').trim().slice(0, 160),
              inventoryPurchaseId: input.inventoryPurchaseId || '',
              inventoryRepairId: input.inventoryRepairId || '',
              inventoryActionQty: input.inventoryActionQty ?? 0,
            }
          : {}),
        ...(input.aidCaseId !== undefined
          ? {
              aidCaseId: input.aidCaseId || '',
              aidCaseTitle: (input.aidCaseTitle || '').trim().slice(0, 160),
              donorAnonymous: Boolean(input.donorAnonymous),
            }
          : {}),
        ...(input.socialActivityId !== undefined
          ? {
              socialActivityId: input.socialActivityId || '',
              socialActivityName: (input.socialActivityName || '').trim().slice(0, 160),
            }
          : {}),
        ...(input.tournamentId !== undefined
          ? {
              tournamentId: input.tournamentId || '',
              tournamentName: (input.tournamentName || '').trim().slice(0, 160),
              tournamentTeamId: input.tournamentTeamId || '',
              tournamentTeamName: (input.tournamentTeamName || '').trim().slice(0, 120),
            }
          : {}),
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });

      const auditRef = doc(collection(db, 'moneyEntryAudits'));
      const summary =
        entry.amount !== input.amount
          ? `সম্পাদনা: ${formatMoney(entry.amount)} → ${formatMoney(input.amount)}`
          : 'তথ্য সম্পাদনা করা হয়েছে';

      batch.set(auditRef, {
        id: auditRef.id,
        entryId: entry.id,
        action: 'edit',
        actorUid: firebaseUser.uid,
        actorName: actorName.slice(0, 100),
        previousAmount: entry.amount,
        newAmount: input.amount,
        summary,
        createdAt: serverTimestamp(),
      });

      if (input.receiptChanged && input.receiptDataUrl) {
        batch.set(doc(db, 'moneyReceipts', entry.id), {
          entryId: entry.id,
          dataUrl: input.receiptDataUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else if (input.receiptRemoved && entry.hasReceipt) {
        batch.delete(doc(db, 'moneyReceipts', entry.id));
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `moneyEntries/${entry.id}`);
      }
    },
    [firebaseUser, canManageFinance, actorName],
  );

  const voidEntry = useCallback(
    async (entry: MoneyEntryRecord, reason: string) => {
      if (!firebaseUser || !isPresident) throw new Error('permission-denied');
      const cleanReason = reason.trim().slice(0, FINANCE_LIMITS.VOID_REASON_MAX);
      const batch = writeBatch(db);
      const auditRef = doc(collection(db, 'moneyEntryAudits'));

      batch.update(doc(db, 'moneyEntries', entry.id), {
        status: MoneyEntryStatus.VOIDED,
        voidReason: cleanReason,
        voidedBy: firebaseUser.uid,
        voidedAt: serverTimestamp(),
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });

      batch.set(auditRef, {
        id: auditRef.id,
        entryId: entry.id,
        action: 'void',
        actorUid: firebaseUser.uid,
        actorName: actorName.slice(0, 100),
        previousAmount: entry.amount,
        newAmount: 0,
        summary: `বাতিল: ${cleanReason}`,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `moneyEntries/${entry.id}`);
      }
    },
    [firebaseUser, isPresident, actorName],
  );

  const waiveChandaDue = useCallback(
    async (memberId: string, month: string, amount: number, reason: string) => {
      if (!firebaseUser || !isPresident) throw new Error('permission-denied');
      const waiverId = `${memberId}_${month}_${Date.now()}`;
      try {
        await setDoc(doc(db, 'chandaWaivers', waiverId), {
          id: waiverId,
          memberId,
          month,
          amount,
          reason: reason.trim().slice(0, FINANCE_LIMITS.VOID_REASON_MAX),
          voidedBy: firebaseUser.uid,
          voidedByName: actorName.slice(0, 100),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `chandaWaivers/${waiverId}`);
      }
    },
    [firebaseUser, isPresident, actorName],
  );

  const saveApprovalThreshold = useCallback(
    async (threshold: number) => {
      if (!firebaseUser || !isPresident) throw new Error('permission-denied');
      const safe = Math.max(0, Math.round(threshold * 100) / 100);
      try {
        await setDoc(doc(db, 'financeSettings', 'approval'), {
          threshold: safe,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'financeSettings/approval');
      }
    },
    [firebaseUser, isPresident],
  );

  const createExpenseRequest = useCallback(
    async (input: ExpenseRequestFormInput): Promise<ExpenseRequestRecord> => {
      if (!firebaseUser || !canRequestExpense || !profile?.role) {
        throw new Error('permission-denied');
      }
      const ref = doc(collection(db, 'expenseRequests'));
      const hasProof = Boolean(input.proofDataUrl);
      const batch = writeBatch(db);
      const data = {
        id: ref.id,
        amount: input.amount,
        category: input.category.trim().slice(0, 80) || 'অন্যান্য খরচ',
        fundId: input.fundId,
        personName: input.personName.trim().slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
        reason: input.reason.trim().slice(0, FINANCE_LIMITS.NOTE_MAX),
        date: input.date,
        hasProof,
        status: ExpenseRequestStatus.PENDING,
        requestedBy: firebaseUser.uid,
        requestedByName: actorName.slice(0, 100),
        requestedByRole: profile.role as ExpenseRequesterRole,
        requestedAt: serverTimestamp(),
        approvedBy: '',
        approvedByName: '',
        rejectedBy: '',
        rejectedByName: '',
        rejectReason: '',
        paidBy: '',
        paidByName: '',
        paidEntryId: '',
        paymentMethod: '' as const,
        resubmittedFromId: input.resubmittedFromId || '',
        eventId: input.eventId || '',
        eventName: (input.eventName || '').trim().slice(0, 160),
        matchId: input.matchId || '',
        matchName: (input.matchName || '').trim().slice(0, 160),
        ...(input.inventoryItemId
          ? {
              inventoryItemId: input.inventoryItemId,
              inventoryItemName: (input.inventoryItemName || '').trim().slice(0, 160),
              inventoryPurchaseId: input.inventoryPurchaseId || '',
              inventoryRepairId: input.inventoryRepairId || '',
              inventoryActionQty: input.inventoryActionQty ?? 0,
            }
          : {}),
        ...(input.aidCaseId
          ? {
              aidCaseId: input.aidCaseId,
              aidCaseTitle: (input.aidCaseTitle || '').trim().slice(0, 160),
            }
          : {}),
        ...(input.socialActivityId
          ? {
              socialActivityId: input.socialActivityId,
              socialActivityName: (input.socialActivityName || '').trim().slice(0, 160),
            }
          : {}),
        ...(input.tournamentId
          ? {
              tournamentId: input.tournamentId,
              tournamentName: (input.tournamentName || '').trim().slice(0, 160),
            }
          : {}),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, data);

      if (hasProof && input.proofDataUrl) {
        batch.set(doc(db, 'expenseRequestProofs', ref.id), {
          requestId: ref.id,
          requestedBy: firebaseUser.uid,
          dataUrl: input.proofDataUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `expenseRequests/${ref.id}`);
      }

      return { ...data, requestedAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canRequestExpense, profile?.role, actorName],
  );

  const approveExpenseRequest = useCallback(
    async (req: ExpenseRequestRecord) => {
      if (!firebaseUser || !isPresident) throw new Error('permission-denied');
      if (req.requestedBy === firebaseUser.uid) throw new Error('self-approval-denied');
      const batch = writeBatch(db);
      batch.update(doc(db, 'expenseRequests', req.id), {
        status: ExpenseRequestStatus.APPROVED,
        approvedBy: firebaseUser.uid,
        approvedByName: actorName.slice(0, 100),
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${req.id}`);
      }
    },
    [firebaseUser, isPresident, actorName],
  );

  const rejectExpenseRequest = useCallback(
    async (req: ExpenseRequestRecord, reason: string) => {
      if (!firebaseUser || !isPresident) throw new Error('permission-denied');
      if (req.requestedBy === firebaseUser.uid) throw new Error('self-approval-denied');
      const cleanReason = reason.trim().slice(0, FINANCE_LIMITS.VOID_REASON_MAX);
      const batch = writeBatch(db);
      batch.update(doc(db, 'expenseRequests', req.id), {
        status: ExpenseRequestStatus.REJECTED,
        rejectedBy: firebaseUser.uid,
        rejectedByName: actorName.slice(0, 100),
        rejectReason: cleanReason,
        rejectedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${req.id}`);
      }
    },
    [firebaseUser, isPresident, actorName],
  );

  const payExpenseRequest = useCallback(
    async (
      req: ExpenseRequestRecord,
      paymentMethod: PaymentMethod,
      date: string,
      receiptDataUrl: string | null,
    ): Promise<MoneyEntryRecord> => {
      if (!firebaseUser || !canManageFinance) throw new Error('permission-denied');
      const entryRef = doc(collection(db, 'moneyEntries'));
      const hasReceipt = Boolean(receiptDataUrl);
      const batch = writeBatch(db);

      const entryData = {
        id: entryRef.id,
        type: MoneyEntryType.EXPENSE,
        amount: req.amount,
        date,
        fundId: req.fundId,
        toFundId: '',
        category: req.category.slice(0, 80),
        personName: req.personName.slice(0, FINANCE_LIMITS.PERSON_NAME_MAX),
        memberId: '',
        chandaMonth: '',
        paymentMethod,
        note: `অনুমোদিত খরচের আবেদন থেকে পরিশোধিত`,
        hasReceipt,
        status: MoneyEntryStatus.ACTIVE,
        voidReason: '',
        voidedBy: '',
        createdBy: firebaseUser.uid,
        createdByName: actorName.slice(0, 100),
        updatedBy: firebaseUser.uid,
        requestId: req.id,
        isPresidentDirectExpense: false,
        eventId: req.eventId || '',
        eventName: (req.eventName || '').trim().slice(0, 160),
        matchId: req.matchId || '',
        matchName: (req.matchName || '').trim().slice(0, 160),
        ...(req.inventoryItemId
          ? {
              inventoryItemId: req.inventoryItemId,
              inventoryItemName: (req.inventoryItemName || '').trim().slice(0, 160),
              inventoryPurchaseId: req.inventoryPurchaseId || '',
              inventoryRepairId: req.inventoryRepairId || '',
              inventoryActionQty: req.inventoryActionQty ?? 0,
            }
          : {}),
        ...(req.aidCaseId
          ? {
              aidCaseId: req.aidCaseId,
              aidCaseTitle: (req.aidCaseTitle || '').trim().slice(0, 160),
            }
          : {}),
        ...(req.socialActivityId
          ? {
              socialActivityId: req.socialActivityId,
              socialActivityName: (req.socialActivityName || '').trim().slice(0, 160),
            }
          : {}),
        ...(req.tournamentId
          ? {
              tournamentId: req.tournamentId,
              tournamentName: (req.tournamentName || '').trim().slice(0, 160),
              tournamentTeamId: '',
              tournamentTeamName: '',
            }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(entryRef, entryData);

      // Atomically finalize linked inventory purchase / repair & move stock ONCE
      if (req.inventoryItemId && req.inventoryPurchaseId) {
        const [itemSnap, purSnap] = await Promise.all([
          getDoc(doc(db, 'inventoryItems', req.inventoryItemId)),
          getDoc(doc(db, 'inventoryPurchases', req.inventoryPurchaseId)),
        ]);
        if (itemSnap.exists() && purSnap.exists()) {
          const itemData = itemSnap.data() as {
            totalQty: number;
            goodQty: number;
            repairQty: number;
            damagedQty: number;
          };
          const purData = purSnap.data() as {
            qty: number;
            paymentStatus: string;
            stockApplied: boolean;
          };
          if (purData.paymentStatus === 'pending_approval' && !purData.stockApplied) {
            batch.update(doc(db, 'inventoryPurchases', req.inventoryPurchaseId), {
              paymentStatus: 'paid',
              paymentMethod,
              moneyEntryId: entryRef.id,
              stockApplied: true,
              updatedAt: serverTimestamp(),
            });
            batch.update(doc(db, 'inventoryItems', req.inventoryItemId), {
              totalQty: itemData.totalQty + purData.qty,
              goodQty: itemData.goodQty + purData.qty,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } else if (req.inventoryItemId && req.inventoryRepairId) {
        const [itemSnap, repSnap] = await Promise.all([
          getDoc(doc(db, 'inventoryItems', req.inventoryItemId)),
          getDoc(doc(db, 'inventoryRepairs', req.inventoryRepairId)),
        ]);
        if (itemSnap.exists() && repSnap.exists()) {
          const itemData = itemSnap.data() as {
            totalQty: number;
            goodQty: number;
            repairQty: number;
            damagedQty: number;
          };
          const repData = repSnap.data() as {
            qty: number;
            paymentStatus: string;
            stockApplied: boolean;
          };
          if (repData.paymentStatus === 'pending_approval' && !repData.stockApplied) {
            const moveQty = Math.min(repData.qty, itemData.repairQty);
            batch.update(doc(db, 'inventoryRepairs', req.inventoryRepairId), {
              paymentStatus: 'paid',
              paymentMethod,
              moneyEntryId: entryRef.id,
              stockApplied: true,
              updatedAt: serverTimestamp(),
            });
            if (moveQty > 0) {
              batch.update(doc(db, 'inventoryItems', req.inventoryItemId), {
                repairQty: itemData.repairQty - moveQty,
                goodQty: itemData.goodQty + moveQty,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      }

      if (hasReceipt && receiptDataUrl) {
        batch.set(doc(db, 'moneyReceipts', entryRef.id), {
          entryId: entryRef.id,
          dataUrl: receiptDataUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'expenseRequests', req.id), {
        status: ExpenseRequestStatus.PAID,
        paidBy: firebaseUser.uid,
        paidByName: actorName.slice(0, 100),
        paidEntryId: entryRef.id,
        paymentMethod,
        paidAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `expenseRequests/${req.id}`);
      }

      return { ...entryData, createdAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canManageFinance, actorName],
  );

  const fetchRequestProof = useCallback(async (requestId: string): Promise<string | null> => {
    try {
      const snap = await getDoc(doc(db, 'expenseRequestProofs', requestId));
      if (!snap.exists()) return null;
      const data = snap.data() as { dataUrl?: string };
      return data.dataUrl || null;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<FinanceContextValue>(
    () => ({
      funds,
      entries,
      audits,
      receiptMap,
      customCategories,
      incomeCategories,
      expenseCategories,
      chandaSettings,
      chandaWaivers,
      totals,
      chandaLedgers,
      totalDueAmount,
      dueMemberCount,
      approvalThreshold,
      approvalSettings,
      expenseRequests,
      pendingRequestCount,
      approvedUnpaidCount,
      myPendingRequestCount,
      myRejectedRequestCount,
      loading,
      canManageFinance,
      isPresident,
      isCashier,
      isCommittee,
      canRequestExpense,
      selectedMonth,
      entryFilter,
      entrySearch,
      chandaMonth,
      chandaSearch,
      reportPreset,
      reportCustomFrom,
      reportCustomTo,
      setSelectedMonth,
      setEntryFilter,
      setEntrySearch,
      setChandaMonth,
      setChandaSearch,
      setReportPreset,
      setReportCustomFrom,
      setReportCustomTo,
      addFund,
      renameFund,
      setOpeningBalance,
      addCategory,
      saveChandaSettings,
      saveApprovalThreshold,
      createEntry,
      updateEntry,
      voidEntry,
      waiveChandaDue,
      createExpenseRequest,
      approveExpenseRequest,
      rejectExpenseRequest,
      payExpenseRequest,
      fetchRequestProof,
      getFundName,
    }),
    [
      funds,
      entries,
      audits,
      receiptMap,
      customCategories,
      incomeCategories,
      expenseCategories,
      chandaSettings,
      chandaWaivers,
      totals,
      chandaLedgers,
      totalDueAmount,
      dueMemberCount,
      approvalThreshold,
      approvalSettings,
      expenseRequests,
      pendingRequestCount,
      approvedUnpaidCount,
      myPendingRequestCount,
      myRejectedRequestCount,
      loading,
      canManageFinance,
      isPresident,
      isCashier,
      isCommittee,
      canRequestExpense,
      selectedMonth,
      entryFilter,
      entrySearch,
      chandaMonth,
      chandaSearch,
      reportPreset,
      reportCustomFrom,
      reportCustomTo,
      addFund,
      renameFund,
      setOpeningBalance,
      addCategory,
      saveChandaSettings,
      saveApprovalThreshold,
      createEntry,
      updateEntry,
      voidEntry,
      waiveChandaDue,
      createExpenseRequest,
      approveExpenseRequest,
      rejectExpenseRequest,
      payExpenseRequest,
      fetchRequestProof,
      getFundName,
    ],
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used inside FinanceProvider');
  }
  return ctx;
}
