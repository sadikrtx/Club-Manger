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
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { getTodayLocalDate } from '../lib/datetime';
import { useAuth } from './AuthContext';
import { AccountStatus, COMMITTEE_ROLES, ClubRole } from '../types/club';
import {
  DEFAULT_SMS_TEMPLATES,
  SmsBatchStatus,
  SmsDraftStatus,
  SmsRecipientGroup,
  SmsRecipientStatus,
  SmsTemplateKey,
  type SmsBalanceResult,
  type SmsBatchRecord,
  type SmsDraftRecord,
  type SmsQuickSendPayload,
  type SmsRecipientEntry,
  type SmsServerStatus,
  type SmsSettingsRecord,
  type SmsTemplateRecord,
} from '../types/sms';

const QUICK_SEND_STORAGE_KEY = 'bgsc_sms_compose_draft_v1';

export interface SavedComposeDraft {
  group: SmsRecipientGroup;
  templateKey: SmsTemplateKey;
  message: string;
  selectedMemberIds: string[];
  externalInput: string;
  bloodGroup: string;
  contextLabel: string;
  linkedRetryOfBatchId: string;
}

export interface SendBatchInput {
  idempotencyKey: string;
  group: SmsRecipientGroup;
  groupLabel: string;
  templateKey: SmsTemplateKey;
  templateLabel: string;
  messageTemplate: string;
  sandboxMode: boolean;
  linkedRetryOfBatchId?: string;
  recipients: Array<{
    key: string;
    memberId?: string;
    name: string;
    phone: string;
    message: string;
  }>;
}

export interface SmsContextValue {
  settings: SmsSettingsRecord | null;
  serverStatus: SmsServerStatus | null;
  templates: SmsTemplateRecord[];
  batches: SmsBatchRecord[];
  drafts: SmsDraftRecord[];
  balance: SmsBalanceResult | null;
  balanceLoading: boolean;
  loading: boolean;
  isCommittee: boolean;
  isPresident: boolean;
  isManager: boolean;
  isCashier: boolean;
  canSendDirect: boolean;
  canDraftOnly: boolean;
  isTestBuild: boolean;
  refreshServerStatus: () => Promise<void>;
  checkBalance: () => Promise<SmsBalanceResult>;
  saveApiKey: (apiKey: string) => Promise<{ keyMask: string; keyIsSandbox: boolean }>;
  removeApiKey: () => Promise<void>;
  saveSettings: (updates: {
    enabled: boolean;
    sandboxMode: boolean;
    allowDraftRoles: boolean;
    expenseNote: string;
    linkedExpenseEntryId: string;
    keyConfigured?: boolean;
    keyMask?: string;
    keyIsSandbox?: boolean;
  }) => Promise<void>;
  saveTemplate: (key: SmsTemplateKey, label: string, body: string) => Promise<void>;
  sendBatch: (input: SendBatchInput) => Promise<SmsBatchRecord>;
  submitDraft: (input: {
    group: SmsRecipientGroup;
    groupLabel: string;
    templateKey: SmsTemplateKey;
    message: string;
    note: string;
  }) => Promise<void>;
  updateDraftStatus: (draftId: string, status: SmsDraftStatus) => Promise<void>;
  hasDuplicateToday: (group: SmsRecipientGroup, templateKey: SmsTemplateKey) => SmsBatchRecord | null;
  composeDraft: SavedComposeDraft;
  setComposeDraft: (next: SavedComposeDraft | ((prev: SavedComposeDraft) => SavedComposeDraft)) => void;
  applyQuickSend: (payload: SmsQuickSendPayload) => void;
  resetComposeDraft: () => void;
}

const DEFAULT_DRAFT: SavedComposeDraft = {
  group: SmsRecipientGroup.ALL_MEMBERS,
  templateKey: SmsTemplateKey.BLANK,
  message: '',
  selectedMemberIds: [],
  externalInput: '',
  bloodGroup: '',
  contextLabel: '',
  linkedRetryOfBatchId: '',
};

function loadInitialComposeDraft(): SavedComposeDraft {
  try {
    const raw = sessionStorage.getItem(QUICK_SEND_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SavedComposeDraft>;
    return {
      ...DEFAULT_DRAFT,
      ...parsed,
      selectedMemberIds: Array.isArray(parsed.selectedMemberIds) ? parsed.selectedMemberIds : [],
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

export const SmsContext = createContext<SmsContextValue | null>(null);

export function SmsProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile } = useAuth();
  const uid = firebaseUser?.uid || '';
  const isApproved =
    Boolean(uid) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const role = profile?.role as ClubRole | undefined;
  const isCommittee = isApproved && Boolean(role && COMMITTEE_ROLES.includes(role));
  const isPresident = isApproved && role === ClubRole.PRESIDENT;
  const isManager =
    isApproved && (role === ClubRole.PRESIDENT || role === ClubRole.GENERAL_SECRETARY);
  const isCashier = isApproved && role === ClubRole.CASHIER;
  const canSendDirect = isManager || isCashier;

  const [settings, setSettings] = useState<SmsSettingsRecord | null>(null);
  const [serverStatus, setServerStatus] = useState<SmsServerStatus | null>(null);
  const [rawTemplates, setRawTemplates] = useState<SmsTemplateRecord[]>([]);
  const [batches, setBatches] = useState<SmsBatchRecord[]>([]);
  const [drafts, setDrafts] = useState<SmsDraftRecord[]>([]);
  const [balance, setBalance] = useState<SmsBalanceResult | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [composeDraft, setComposeDraftState] = useState<SavedComposeDraft>(loadInitialComposeDraft);

  const canDraftOnly = isCommittee && !canSendDirect && Boolean(settings?.allowDraftRoles);

  const isTestBuild =
    Boolean(serverStatus?.isTestEnv) ||
    (typeof window !== 'undefined' &&
      (window.location.hostname.includes('ais-dev-') ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1'));

  const setComposeDraft = useCallback(
    (next: SavedComposeDraft | ((prev: SavedComposeDraft) => SavedComposeDraft)) => {
      setComposeDraftState((prev) => {
        const value = typeof next === 'function' ? next(prev) : next;
        try {
          sessionStorage.setItem(QUICK_SEND_STORAGE_KEY, JSON.stringify(value));
        } catch {
          // ignore storage quota
        }
        return value;
      });
    },
    [],
  );

  const applyQuickSend = useCallback(
    (payload: SmsQuickSendPayload) => {
      setComposeDraft({
        group: payload.group,
        templateKey: payload.templateKey,
        message: payload.message ?? '',
        selectedMemberIds: payload.selectedMemberIds || [],
        externalInput: (payload.externalNumbers || []).join(', '),
        bloodGroup: payload.bloodGroup || '',
        contextLabel: payload.contextLabel || '',
        linkedRetryOfBatchId: '',
      });
    },
    [setComposeDraft],
  );

  const resetComposeDraft = useCallback(() => {
    setComposeDraft(DEFAULT_DRAFT);
  }, [setComposeDraft]);

  const getAuthHeader = useCallback(async (): Promise<Record<string, string>> => {
    if (!firebaseUser) throw new Error('লগইন প্রয়োজন।');
    const token = await firebaseUser.getIdToken();
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }, [firebaseUser]);

  const refreshServerStatus = useCallback(async () => {
    if (!isCommittee || !firebaseUser) return;
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/sms/status', { headers });
      if (!res.ok) {
        setServerStatus({
          serverAvailable: false,
          isTestEnv: isTestBuild,
          envKeyConfigured: false,
          vaultKeyConfigured: false,
          serverKeyPresent: false,
          keyMask: '',
          keyIsSandbox: false,
        });
        return;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setServerStatus({
          serverAvailable: false,
          isTestEnv: isTestBuild,
          envKeyConfigured: false,
          vaultKeyConfigured: false,
          serverKeyPresent: false,
          keyMask: '',
          keyIsSandbox: false,
        });
        return;
      }
      const data = (await res.json()) as SmsServerStatus;
      setServerStatus(data);
    } catch {
      setServerStatus({
        serverAvailable: false,
        isTestEnv: isTestBuild,
        envKeyConfigured: false,
        vaultKeyConfigured: false,
        serverKeyPresent: false,
        keyMask: '',
        keyIsSandbox: false,
      });
    }
  }, [firebaseUser, getAuthHeader, isCommittee, isTestBuild]);

  const checkBalance = useCallback(async (): Promise<SmsBalanceResult> => {
    if (!canSendDirect) {
      return {
        ok: false,
        balance: null,
        checkedAtIso: new Date().toISOString(),
        errorMessage: 'ব্যালেন্স দেখার অনুমতি নেই।',
      };
    }
    setBalanceLoading(true);
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/sms/balance', { headers });
      const data = (await res.json()) as SmsBalanceResult & { error?: string };
      if (!res.ok) {
        const fail: SmsBalanceResult = {
          ok: false,
          balance: null,
          checkedAtIso: new Date().toISOString(),
          errorMessage: data.error || 'ব্যালেন্স যাচাই করা যায়নি।',
        };
        setBalance(fail);
        return fail;
      }
      setBalance(data);
      return data;
    } catch {
      const fail: SmsBalanceResult = {
        ok: false,
        balance: null,
        checkedAtIso: new Date().toISOString(),
        errorMessage: 'সার্ভারের সাথে সংযোগ করা যায়নি।',
      };
      setBalance(fail);
      return fail;
    } finally {
      setBalanceLoading(false);
    }
  }, [canSendDirect, getAuthHeader]);

  const shouldSubscribe = useIdleActivation(isCommittee, ['/sms'], false, 850);

  useEffect(() => {
    if (!isCommittee) {
      setSettings(null);
      setServerStatus(null);
      setRawTemplates([]);
      setBatches([]);
      setDrafts([]);
      setBalance(null);
      setLoading(false);
      return;
    }
    if (!shouldSubscribe) {
      return;
    }

    setLoading(true);
    void refreshServerStatus();

    const unsubSettings = onSnapshot(
      doc(db, 'smsSettings', 'config'),
      (snap) => {
        setSettings(snap.exists() ? (snap.data() as SmsSettingsRecord) : null);
        setLoading(false);
      },
      (err) => {
        console.error('smsSettings listen error:', err);
        setLoading(false);
      },
    );

    const unsubTemplates = onSnapshot(
      query(collection(db, 'smsTemplates'), limit(60)),
      (snap) => {
        setRawTemplates(snap.docs.map((d) => d.data() as SmsTemplateRecord));
      },
      (err) => console.error('smsTemplates listen error:', err),
    );

    const unsubBatches = onSnapshot(
      query(collection(db, 'smsBatches'), limit(80)),
      (snap) => {
        setBatches(
          snap.docs
            .map((d) => d.data() as SmsBatchRecord)
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)),
        );
      },
      (err) => console.error('smsBatches listen error:', err),
    );

    const unsubDrafts = onSnapshot(
      query(collection(db, 'smsDrafts'), limit(80)),
      (snap) => {
        setDrafts(
          snap.docs
            .map((d) => d.data() as SmsDraftRecord)
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)),
        );
      },
      (err) => console.error('smsDrafts listen error:', err),
    );

    return () => {
      unsubSettings();
      unsubTemplates();
      unsubBatches();
      unsubDrafts();
    };
  }, [isCommittee, shouldSubscribe, refreshServerStatus]);

  // Auto-merge defaults with any saved overrides so templates are always editable
  const templates = useMemo<SmsTemplateRecord[]>(() => {
    const map = new Map<string, SmsTemplateRecord>();
    for (const t of rawTemplates) map.set(t.key, t);
    return DEFAULT_SMS_TEMPLATES.map((def) => {
      const saved = map.get(def.key);
      return (
        saved || {
          id: def.key,
          key: def.key,
          label: def.label,
          body: def.body,
        }
      );
    });
  }, [rawTemplates]);

  const saveApiKey = useCallback(
    async (apiKey: string) => {
      if (!isPresident) throw new Error('শুধু সভাপতি API Key সংরক্ষণ করতে পারবেন।');
      const headers = await getAuthHeader();
      const res = await fetch('/api/sms/settings/key', {
        method: 'POST',
        headers,
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        keyMask?: string;
        keyIsSandbox?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'API Key সংরক্ষণ করা যায়নি।');
      }
      await refreshServerStatus();
      return {
        keyMask: data.keyMask || '',
        keyIsSandbox: Boolean(data.keyIsSandbox),
      };
    },
    [getAuthHeader, isPresident, refreshServerStatus],
  );

  const removeApiKey = useCallback(async () => {
    if (!isPresident) throw new Error('শুধু সভাপতি API Key মুছতে পারবেন।');
    const headers = await getAuthHeader();
    const res = await fetch('/api/sms/settings/key', {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'API Key মোছা যায়নি।');
    }
    await refreshServerStatus();
    setBalance(null);
  }, [getAuthHeader, isPresident, refreshServerStatus]);

  const saveSettings = useCallback(
    async (updates: {
      enabled: boolean;
      sandboxMode: boolean;
      allowDraftRoles: boolean;
      expenseNote: string;
      linkedExpenseEntryId: string;
      keyConfigured?: boolean;
      keyMask?: string;
      keyIsSandbox?: boolean;
    }) => {
      if (!isPresident || !profile) {
        throw new Error('শুধু সভাপতি সেটিংস পরিবর্তন করতে পারবেন।');
      }
      await setDoc(doc(db, 'smsSettings', 'config'), {
        id: 'config',
        enabled: updates.enabled,
        sandboxMode: updates.sandboxMode,
        allowDraftRoles: updates.allowDraftRoles,
        keyConfigured: updates.keyConfigured ?? settings?.keyConfigured ?? false,
        keyMask: updates.keyMask ?? settings?.keyMask ?? '',
        keyIsSandbox: updates.keyIsSandbox ?? settings?.keyIsSandbox ?? false,
        expenseNote: updates.expenseNote.trim().slice(0, 300),
        linkedExpenseEntryId: updates.linkedExpenseEntryId || '',
        updatedBy: uid,
        updatedByName: profile.name,
        updatedAt: serverTimestamp(),
      });
    },
    [isPresident, profile, settings, uid],
  );

  const saveTemplate = useCallback(
    async (key: SmsTemplateKey, label: string, body: string) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক টেমপ্লেট সম্পাদনা করতে পারবেন।');
      }
      await setDoc(doc(db, 'smsTemplates', key), {
        id: key,
        key,
        label,
        body: body.slice(0, 1000),
        updatedBy: uid,
        updatedByName: profile.name,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager, profile, uid],
  );

  const sendBatch = useCallback(
    async (input: SendBatchInput): Promise<SmsBatchRecord> => {
      if (!canSendDirect || !profile) {
        throw new Error('SMS পাঠানোর অনুমতি আপনার নেই।');
      }
      const headers = await getAuthHeader();
      const res = await fetch('/api/sms/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          idempotencyKey: input.idempotencyKey,
          templateKey: input.templateKey,
          sandboxMode: input.sandboxMode,
          recipients: input.recipients,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        deduplicated?: boolean;
        sandboxMode?: boolean;
        isTestEnv?: boolean;
        batchStatus?: SmsBatchStatus;
        sentCount?: number;
        pendingCount?: number;
        failedCount?: number;
        totalSmsParts?: number;
        recipients?: SmsRecipientEntry[];
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'SMS পাঠানো যায়নি।');
      }

      if (data.deduplicated) {
        const existing = batches.find((b) => b.idempotencyKey === input.idempotencyKey);
        if (existing) return existing;
      }

      const dateKey = getTodayLocalDate();
      const ref = doc(collection(db, 'smsBatches'));
      const payload = {
        id: ref.id,
        idempotencyKey: input.idempotencyKey,
        group: input.group,
        groupLabel: input.groupLabel,
        templateKey: input.templateKey,
        templateLabel: input.templateLabel,
        messageTemplate: input.messageTemplate.slice(0, 1000),
        sandboxMode: Boolean(data.sandboxMode),
        isTestEnv: Boolean(data.isTestEnv),
        totalRecipients: (data.recipients || []).length,
        sentCount: data.sentCount ?? 0,
        pendingCount: data.pendingCount ?? 0,
        failedCount: data.failedCount ?? 0,
        totalSmsParts: data.totalSmsParts ?? 0,
        status: data.batchStatus || SmsBatchStatus.PENDING,
        dateKey,
        duplicateKey: `${dateKey}|${input.group}|${input.templateKey}`,
        linkedRetryOfBatchId: input.linkedRetryOfBatchId || '',
        recipients: (data.recipients || []).map((r) => ({
          key: r.key,
          ...(r.memberId ? { memberId: r.memberId } : {}),
          name: r.name,
          phone: r.phone,
          message: r.message,
          parts: r.parts,
          status: r.status || SmsRecipientStatus.PENDING,
          reason: r.reason || '',
          ...(r.providerMessageId ? { providerMessageId: r.providerMessageId } : {}),
        })),
        sentBy: uid,
        sentByName: profile.name,
        sentByRole: profile.role || '',
        createdAt: serverTimestamp(),
      };
      const batch = writeBatch(db);
      batch.set(ref, payload);
      await batch.commit();

      // Refresh balance honestly after send
      void checkBalance();

      return payload as unknown as SmsBatchRecord;
    },
    [batches, canSendDirect, checkBalance, getAuthHeader, profile, uid],
  );

  const submitDraft = useCallback(
    async (input: {
      group: SmsRecipientGroup;
      groupLabel: string;
      templateKey: SmsTemplateKey;
      message: string;
      note: string;
    }) => {
      if (!isCommittee || !profile) throw new Error('অনুমতি নেই।');
      const ref = doc(collection(db, 'smsDrafts'));
      await setDoc(ref, {
        id: ref.id,
        group: input.group,
        groupLabel: input.groupLabel,
        templateKey: input.templateKey,
        message: input.message.trim().slice(0, 1000),
        note: input.note.trim().slice(0, 300),
        status: SmsDraftStatus.PENDING,
        createdBy: uid,
        createdByName: profile.name,
        createdByRole: profile.role || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [isCommittee, profile, uid],
  );

  const updateDraftStatus = useCallback(
    async (draftId: string, status: SmsDraftStatus) => {
      if (!isManager) throw new Error('অনুমতি নেই।');
      await updateDoc(doc(db, 'smsDrafts', draftId), {
        status,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager],
  );

  const hasDuplicateToday = useCallback(
    (group: SmsRecipientGroup, templateKey: SmsTemplateKey): SmsBatchRecord | null => {
      const todayKey = `${getTodayLocalDate()}|${group}|${templateKey}`;
      return (
        batches.find(
          (b) => b.duplicateKey === todayKey && b.status !== SmsBatchStatus.FAILED,
        ) || null
      );
    },
    [batches],
  );

  const value = useMemo<SmsContextValue>(
    () => ({
      settings,
      serverStatus,
      templates,
      batches,
      drafts,
      balance,
      balanceLoading,
      loading,
      isCommittee,
      isPresident,
      isManager,
      isCashier,
      canSendDirect,
      canDraftOnly,
      isTestBuild,
      refreshServerStatus,
      checkBalance,
      saveApiKey,
      removeApiKey,
      saveSettings,
      saveTemplate,
      sendBatch,
      submitDraft,
      updateDraftStatus,
      hasDuplicateToday,
      composeDraft,
      setComposeDraft,
      applyQuickSend,
      resetComposeDraft,
    }),
    [
      applyQuickSend,
      balance,
      balanceLoading,
      batches,
      canDraftOnly,
      canSendDirect,
      checkBalance,
      composeDraft,
      drafts,
      hasDuplicateToday,
      isCashier,
      isCommittee,
      isManager,
      isPresident,
      isTestBuild,
      loading,
      refreshServerStatus,
      removeApiKey,
      resetComposeDraft,
      saveApiKey,
      saveSettings,
      saveTemplate,
      sendBatch,
      serverStatus,
      setComposeDraft,
      settings,
      submitDraft,
      templates,
      updateDraftStatus,
    ],
  );

  return <SmsContext.Provider value={value}>{children}</SmsContext.Provider>;
}

export function useSms() {
  const ctx = useContext(SmsContext);
  if (!ctx) {
    throw new Error('useSms must be used within SmsProvider');
  }
  return ctx;
}
