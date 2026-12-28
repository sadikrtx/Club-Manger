import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useSms } from '../context/SmsContext';
import { useSocial } from '../context/SocialContext';
import { deriveDownloadSlug } from '../lib/clubBranding';
import { formatMeetingDateTimeBnEn, getTodayLocalDate } from '../lib/datetime';
import { formatMonthLabel } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES, ClubRole, MemberStatus } from '../types/club';
import { MoneyEntryType } from '../types/finance';
import {
  SMS_RECIPIENT_GROUP_LABEL,
  SMS_STATUS_META,
  SmsDraftStatus,
  SmsRecipientGroup,
  SmsRecipientStatus,
  SmsTemplateKey,
  buildSmsHistoryCsv,
  calculateSmsParts,
  fillSmsPlaceholders,
  findUnresolvedPlaceholders,
  normalizeBdMobile,
  type SmsBatchRecord,
} from '../types/sms';

export type SmsTab = 'send' | 'history' | 'settings';

interface ResolvedRecipient {
  key: string;
  memberId?: string;
  name: string;
  phone: string;
  monthLabel?: string;
  dueAmount?: number;
}

function makeIdempotencyKey(): string {
  return `sms_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function SmsPage({
  tab,
  onToast,
}: {
  tab: SmsTab;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const { isCommittee, isPresident } = useSms();
  if (!isCommittee) {
    return <Navigate to="/home" replace />;
  }
  if (tab === 'settings' && !isPresident) {
    return <Navigate to="/sms" replace />;
  }
  return <SmsPageInner tab={tab} onToast={onToast} />;
}

function SmsPageInner({
  tab,
  onToast,
}: {
  tab: SmsTab;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const navigate = useNavigate();
  const { clubProfile } = useAuth();
  const { members } = useMembers();
  const { chandaLedgers, entries } = useFinance();
  const { activeDonors } = useSocial();
  const {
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
    resetComposeDraft,
  } = useSms();

  const [memberSearch, setMemberSearch] = useState('');
  const [showSkipped, setShowSkipped] = useState(false);
  const [tplSaving, setTplSaving] = useState(false);
  const [draftNote, setDraftNote] = useState('');
  const [draftBusy, setDraftBusy] = useState(false);

  // Preview & confirm sheet state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIdemKey, setPreviewIdemKey] = useState('');
  const [dupConfirmed, setDupConfirmed] = useState(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [composeError, setComposeError] = useState('');

  // History state
  const [historyQuery, setHistoryQuery] = useState('');
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);

  // Settings form state (President only)
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false);
  const [setEnabled, setSetEnabled] = useState(false);
  const [setSandbox, setSetSandbox] = useState(true);
  const [setAllowDrafts, setSetAllowDrafts] = useState(false);
  const [setExpenseNote, setSetExpenseNote] = useState('');
  const [setLinkedExpenseId, setSetLinkedExpenseId] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [testResultMsg, setTestResultMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (settings) {
      setSetEnabled(settings.enabled);
      setSetSandbox(settings.sandboxMode);
      setSetAllowDrafts(settings.allowDraftRoles);
      setSetExpenseNote(settings.expenseNote || '');
      setSetLinkedExpenseId(settings.linkedExpenseEntryId || '');
    } else if (isTestBuild) {
      setSetEnabled(false);
      setSetSandbox(true);
    }
  }, [isTestBuild, settings]);

  // Refresh live balance once when SMS screen opens and is configured
  useEffect(() => {
    if (
      canSendDirect &&
      serverStatus?.serverKeyPresent &&
      settings?.enabled &&
      !balance &&
      !balanceLoading
    ) {
      void checkBalance();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSendDirect, serverStatus?.serverKeyPresent, settings?.enabled]);

  // Enforce cashier template restriction
  useEffect(() => {
    if (isCashier && composeDraft.templateKey !== SmsTemplateKey.CHANDA_REMINDER) {
      const chandaTpl = templates.find((t) => t.key === SmsTemplateKey.CHANDA_REMINDER);
      setComposeDraft((prev) => ({
        ...prev,
        group: SmsRecipientGroup.DUE_MEMBERS,
        templateKey: SmsTemplateKey.CHANDA_REMINDER,
        message: prev.message || chandaTpl?.body || '',
      }));
    }
  }, [composeDraft.templateKey, isCashier, setComposeDraft, templates]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  // Resolve valid recipients & explicitly skipped members (no silent skipping!)
  const { validRecipients, skippedMembers, invalidExternalNumbers } = useMemo(() => {
    const valid: ResolvedRecipient[] = [];
    const skipped: Array<{ id: string; name: string; reason: string }> = [];
    const invalidExt: string[] = [];
    const seenPhones = new Set<string>();

    const pushMember = (
      m: (typeof activeMembers)[number],
      extra?: { monthLabel?: string; dueAmount?: number },
    ) => {
      const phone = normalizeBdMobile(m.mobile || '');
      if (!phone) {
        skipped.push({ id: m.id, name: m.name, reason: 'সঠিক মোবাইল নম্বর নেই' });
        return;
      }
      if (seenPhones.has(phone)) return;
      seenPhones.add(phone);
      valid.push({
        key: `m_${m.id}`,
        memberId: m.id,
        name: m.name,
        phone,
        monthLabel: extra?.monthLabel,
        dueAmount: extra?.dueAmount,
      });
    };

    if (composeDraft.group === SmsRecipientGroup.ALL_MEMBERS) {
      for (const m of activeMembers) pushMember(m);
    } else if (composeDraft.group === SmsRecipientGroup.COMMITTEE) {
      for (const m of activeMembers) {
        if (COMMITTEE_ROLES.includes(m.role as ClubRole)) pushMember(m);
      }
    } else if (composeDraft.group === SmsRecipientGroup.DUE_MEMBERS) {
      for (const m of activeMembers) {
        const ledger = chandaLedgers[m.id];
        if (ledger && ledger.totalDue > 0) {
          pushMember(m, {
            monthLabel: ledger.oldestDueMonth ? formatMonthLabel(ledger.oldestDueMonth) : '',
            dueAmount: ledger.totalDue,
          });
        }
      }
    } else if (
      composeDraft.group === SmsRecipientGroup.SELECTED_MEMBERS ||
      composeDraft.group === SmsRecipientGroup.MATCH_PLAYERS
    ) {
      const chosen = new Set(composeDraft.selectedMemberIds);
      for (const m of activeMembers) {
        if (chosen.has(m.id)) {
          const ledger = chandaLedgers[m.id];
          pushMember(m, {
            monthLabel: ledger?.oldestDueMonth ? formatMonthLabel(ledger.oldestDueMonth) : '',
            dueAmount: ledger?.totalDue || 0,
          });
        }
      }
    } else if (composeDraft.group === SmsRecipientGroup.BLOOD_DONORS) {
      const groupTarget = composeDraft.bloodGroup;
      for (const d of activeDonors) {
        if (groupTarget && d.bloodGroup !== groupTarget) continue;
        if (!d.willingToDonate) continue;
        const phone = normalizeBdMobile(d.mobile || '');
        if (!phone) {
          skipped.push({ id: d.id, name: d.name, reason: 'সঠিক মোবাইল নম্বর নেই' });
          continue;
        }
        if (seenPhones.has(phone)) continue;
        seenPhones.add(phone);
        valid.push({
          key: `d_${d.id}`,
          name: d.name,
          phone,
        });
      }
    } else if (composeDraft.group === SmsRecipientGroup.EXTERNAL_NUMBERS) {
      const rawList = composeDraft.externalInput
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      rawList.forEach((raw, idx) => {
        const phone = normalizeBdMobile(raw);
        if (!phone) {
          invalidExt.push(raw);
          return;
        }
        if (seenPhones.has(phone)) return;
        seenPhones.add(phone);
        valid.push({
          key: `ext_${idx}_${phone}`,
          name: phone,
          phone,
        });
      });
    }

    return {
      validRecipients: valid,
      skippedMembers: skipped,
      invalidExternalNumbers: invalidExt,
    };
  }, [
    activeDonors,
    activeMembers,
    chandaLedgers,
    composeDraft.bloodGroup,
    composeDraft.externalInput,
    composeDraft.group,
    composeDraft.selectedMemberIds,
  ]);

  // Live group counts for chips
  const groupCounts = useMemo(() => {
    const all = activeMembers.filter((m) => normalizeBdMobile(m.mobile)).length;
    const committee = activeMembers.filter(
      (m) => COMMITTEE_ROLES.includes(m.role as ClubRole) && normalizeBdMobile(m.mobile),
    ).length;
    const dues = activeMembers.filter((m) => {
      const l = chandaLedgers[m.id];
      return l && l.totalDue > 0 && normalizeBdMobile(m.mobile);
    }).length;
    return { all, committee, dues };
  }, [activeMembers, chandaLedgers]);

  // Personalized final messages per recipient
  const preparedRecipients = useMemo(() => {
    return validRecipients.map((r) => {
      const filled = fillSmsPlaceholders(composeDraft.message, {
        name: r.name,
        month: r.monthLabel ?? '',
        due: r.dueAmount !== undefined && r.dueAmount > 0 ? String(r.dueAmount) : '',
      });
      const stats = calculateSmsParts(filled);
      return {
        ...r,
        filledMessage: filled,
        chars: stats.chars,
        parts: stats.parts,
        isUnicode: stats.isUnicode,
      };
    });
  }, [composeDraft.message, validRecipients]);

  const rawMsgStats = useMemo(
    () => calculateSmsParts(composeDraft.message),
    [composeDraft.message],
  );
  const totalSmsCost = useMemo(
    () => preparedRecipients.reduce((s, r) => s + r.parts, 0),
    [preparedRecipients],
  );

  // Check if any placeholder cannot be filled or remains unresolved
  const placeholderError = useMemo(() => {
    const rawPlaceholders = findUnresolvedPlaceholders(composeDraft.message);
    if (rawPlaceholders.length === 0) return '';
    const allowed = new Set(['{নাম}', '{মাস}', '{বকেয়া}']);
    const unknown = rawPlaceholders.filter((p) => !allowed.has(p));
    if (unknown.length > 0) {
      return `অজানা placeholder পাওয়া গেছে: ${unknown.join(', ')}`;
    }
    if (composeDraft.message.includes('{বকেয়া}') || composeDraft.message.includes('{মাস}')) {
      const missingDue = preparedRecipients.filter(
        (r) =>
          (composeDraft.message.includes('{মাস}') && !r.monthLabel) ||
          (composeDraft.message.includes('{বকেয়া}') && !(r.dueAmount && r.dueAmount > 0)),
      );
      if (missingDue.length > 0) {
        return `${missingDue.length} জন প্রাপকের জন্য {মাস}/{বকেয়া} তথ্য নেই। শুধু "বকেয়া আছে যাদের" দল নির্বাচন করুন অথবা placeholder সরান।`;
      }
    }
    return '';
  }, [composeDraft.message, preparedRecipients]);

  const duplicateBatch = useMemo(
    () => hasDuplicateToday(composeDraft.group, composeDraft.templateKey),
    [composeDraft.group, composeDraft.templateKey, hasDuplicateToday],
  );

  const insufficientBalance =
    balance?.ok && balance.balance !== null && totalSmsCost > balance.balance;

  const filteredMemberPicker = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        (m.mobile || '').includes(q),
    );
  }, [activeMembers, memberSearch]);

  const filteredBatches = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.dateKey.includes(q) ||
        b.groupLabel.toLowerCase().includes(q) ||
        b.templateLabel.toLowerCase().includes(q) ||
        b.sentByName.toLowerCase().includes(q),
    );
  }, [batches, historyQuery]);

  const expenseEntries = useMemo(
    () =>
      entries
        .filter((e) => e.type === MoneyEntryType.EXPENSE && e.status === 'active')
        .slice(0, 30),
    [entries],
  );

  const selectTemplate = (key: SmsTemplateKey) => {
    if (isCashier && key !== SmsTemplateKey.CHANDA_REMINDER) return;
    const tpl = templates.find((t) => t.key === key);
    setComposeDraft((prev) => ({
      ...prev,
      templateKey: key,
      message: tpl?.body ?? '',
      group:
        key === SmsTemplateKey.CHANDA_REMINDER
          ? SmsRecipientGroup.DUE_MEMBERS
          : prev.group,
    }));
    setComposeError('');
  };

  const handleSaveTemplateEdit = async () => {
    if (!isManager) return;
    const tpl = templates.find((t) => t.key === composeDraft.templateKey);
    if (!tpl) return;
    setTplSaving(true);
    try {
      await saveTemplate(tpl.key, tpl.label, composeDraft.message);
      onToast('success', `"${tpl.label}" টেমপ্লেট সংরক্ষণ হয়েছে।`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সংরক্ষণ হয়নি।');
    } finally {
      setTplSaving(false);
    }
  };

  const handleOpenPreview = () => {
    setComposeError('');
    if (!composeDraft.message.trim()) {
      setComposeError('বার্তার লেখা লিখুন।');
      return;
    }
    if (preparedRecipients.length === 0) {
      setComposeError('সঠিক মোবাইল নম্বরযুক্ত কোনো প্রাপক নেই।');
      return;
    }
    if (invalidExternalNumbers.length > 0) {
      setComposeError(`অবৈধ নম্বর ঠিক করুন: ${invalidExternalNumbers.slice(0, 3).join(', ')}`);
      return;
    }
    if (placeholderError) {
      setComposeError(placeholderError);
      return;
    }
    if (!settings?.enabled) {
      setComposeError('SMS সংযোগ বর্তমানে বন্ধ আছে। সভাপতি সেটিংস থেকে চালু করতে পারবেন।');
      return;
    }
    if (!serverStatus?.serverKeyPresent) {
      setComposeError('SendX API Key এখনো সেটিংসে যুক্ত করা হয়নি।');
      return;
    }
    setPreviewIdemKey(makeIdempotencyKey());
    setDupConfirmed(false);
    setPreviewOpen(true);
    void checkBalance();
  };

  const handleConfirmSend = async () => {
    if (sendingRef.current || sending) return;
    if (insufficientBalance) return;
    if (duplicateBatch && !dupConfirmed) return;
    sendingRef.current = true;
    setSending(true);
    try {
      const tpl = templates.find((t) => t.key === composeDraft.templateKey);
      const groupLabel =
        composeDraft.contextLabel || SMS_RECIPIENT_GROUP_LABEL[composeDraft.group];
      const result = await sendBatch({
        idempotencyKey: previewIdemKey,
        group: composeDraft.group,
        groupLabel,
        templateKey: composeDraft.templateKey,
        templateLabel: tpl?.label || 'খালি বার্তা',
        messageTemplate: composeDraft.message,
        sandboxMode: Boolean(settings?.sandboxMode || serverStatus?.keyIsSandbox),
        linkedRetryOfBatchId: composeDraft.linkedRetryOfBatchId || '',
        recipients: preparedRecipients.map((r) => ({
          key: r.key,
          memberId: r.memberId,
          name: r.name,
          phone: r.phone,
          message: r.filledMessage,
        })),
      });
      setPreviewOpen(false);
      resetComposeDraft();
      onToast(
        result.failedCount === result.totalRecipients ? 'error' : 'success',
        `সফল: ${result.sentCount}, অপেক্ষমাণ: ${result.pendingCount}, ব্যর্থ: ${result.failedCount}`,
      );
      navigate('/sms/history');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'SMS পাঠানো যায়নি।');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleSendDraftRequest = async () => {
    setComposeError('');
    if (!composeDraft.message.trim()) {
      setComposeError('বার্তার লেখা লিখুন।');
      return;
    }
    setDraftBusy(true);
    try {
      await submitDraft({
        group: composeDraft.group,
        groupLabel: composeDraft.contextLabel || SMS_RECIPIENT_GROUP_LABEL[composeDraft.group],
        templateKey: composeDraft.templateKey,
        message: composeDraft.message,
        note: draftNote,
      });
      resetComposeDraft();
      setDraftNote('');
      onToast('success', 'SMS খসড়া অনুমোদনের জন্য পাঠানো হয়েছে।');
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : 'খসড়া পাঠানো যায়নি।');
    } finally {
      setDraftBusy(false);
    }
  };

  const handleRetryFailed = (batch: SmsBatchRecord) => {
    const failed = (batch.recipients || []).filter(
      (r) => r.status === SmsRecipientStatus.FAILED,
    );
    if (failed.length === 0) return;
    setComposeDraft({
      group: SmsRecipientGroup.EXTERNAL_NUMBERS,
      templateKey: batch.templateKey,
      message: failed[0].message || batch.messageTemplate,
      selectedMemberIds: [],
      externalInput: failed.map((r) => r.phone).join(', '),
      bloodGroup: '',
      contextLabel: `পুনরায় প্রেরণ (${batch.groupLabel})`,
      linkedRetryOfBatchId: batch.id,
    });
    navigate('/sms');
  };

  const handleExportCsv = () => {
    if (filteredBatches.length === 0) {
      onToast('error', 'এক্সপোর্ট করার মতো কোনো ইতিহাস নেই।');
      return;
    }
    const csv = buildSmsHistoryCsv(filteredBatches);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deriveDownloadSlug(clubProfile?.nameEn, clubProfile?.nameBn)}-sms-history-${getTodayLocalDate()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('success', 'ইতিহাস CSV ফাইল ডাউনলোড হয়েছে।');
  };

  const handleSaveApiKey = async () => {
    if (!apiKeyInput.trim()) {
      onToast('error', 'SendX API Key লিখুন।');
      return;
    }
    setKeyBusy(true);
    setTestResultMsg(null);
    try {
      const res = await saveApiKey(apiKeyInput);
      setApiKeyInput(''); // Never keep full key in UI memory!
      setShowKeyInput(false);
      await saveSettings({
        enabled: setEnabled,
        sandboxMode: res.keyIsSandbox ? true : setSandbox,
        allowDraftRoles: setAllowDrafts,
        expenseNote: setExpenseNote,
        linkedExpenseEntryId: setLinkedExpenseId,
        keyConfigured: true,
        keyMask: res.keyMask,
        keyIsSandbox: res.keyIsSandbox,
      });
      if (res.keyIsSandbox) setSetSandbox(true);
      onToast('success', 'API Key সার্ভারে নিরাপদে সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleRemoveApiKey = async () => {
    setKeyBusy(true);
    setTestResultMsg(null);
    try {
      await removeApiKey();
      await saveSettings({
        enabled: false,
        sandboxMode: true,
        allowDraftRoles: setAllowDrafts,
        expenseNote: setExpenseNote,
        linkedExpenseEntryId: setLinkedExpenseId,
        keyConfigured: false,
        keyMask: '',
        keyIsSandbox: false,
      });
      setSetEnabled(false);
      onToast('success', 'সংরক্ষিত API Key মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'মোছা যায়নি।');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleSaveSettingsForm = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    try {
      await saveSettings({
        enabled: setEnabled,
        sandboxMode: setSandbox,
        allowDraftRoles: setAllowDrafts,
        expenseNote: setExpenseNote,
        linkedExpenseEntryId: setLinkedExpenseId,
      });
      onToast('success', 'SMS সেটিংস সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTestResultMsg(null);
    const res = await checkBalance();
    if (res.ok) {
      const balLabel = res.balance !== null ? `ব্যালেন্স ${res.balance}টি SMS` : 'সংযোগ সফল হয়েছে';
      const modeLabel = res.isSandbox ? ' (টেস্ট / Sandbox)' : ' (লাইভ)';
      setTestResultMsg({ ok: true, text: `${balLabel}${modeLabel}` });
      onToast('success', `${balLabel}${modeLabel}`);
    } else {
      const errText = res.errorMessage || 'সংযোগ ব্যর্থ হয়েছে।';
      setTestResultMsg({ ok: false, text: errText });
      onToast('error', errText);
    }
  };

  const pendingDrafts = drafts.filter((d) => d.status === SmsDraftStatus.PENDING);
  const serverUnavailable = Boolean(serverStatus && !serverStatus.serverAvailable);

  const smsConfiguredAndActive = Boolean(
    !serverUnavailable && settings?.enabled && serverStatus?.serverKeyPresent,
  );

  return (
    <div className="space-y-4">
      {/* Glass Emerald Header */}
      <section className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg shadow-emerald-700/20">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-snug">SMS পাঠান</h1>
            <p className="mt-0.5 text-xs font-medium text-emerald-100">
              SendX BD গেটওয়ে • বাংলা ও ইংরেজি SMS
            </p>
          </div>
          {canSendDirect && smsConfiguredAndActive && (
            <button
              type="button"
              onClick={() => void checkBalance()}
              disabled={balanceLoading}
              className="tap-scale min-h-[48px] shrink-0 rounded-2xl bg-white/18 px-3.5 py-2 text-right hover:bg-white/25"
            >
              <p className="flex items-center justify-end gap-1 text-[10px] font-semibold text-emerald-100">
                <RefreshCw className={`h-3 w-3 ${balanceLoading ? 'animate-spin' : ''}`} />
                <span>ব্যালেন্স</span>
              </p>
              <p className="text-sm font-extrabold tabular-nums">
                {balanceLoading
                  ? '…'
                  : balance?.ok && balance.balance !== null
                    ? `${balance.balance} SMS`
                    : 'যাচাই হয়নি'}
              </p>
              {balance?.checkedAtIso && (
                <p className="text-[9px] tabular-nums text-emerald-100/90">
                  {new Date(balance.checkedAtIso).toLocaleTimeString('bn-BD', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              )}
            </button>
          )}
        </div>

        {/* Segments */}
        <div className={`mt-4 grid gap-1.5 ${isPresident ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <Link
            to="/sms"
            className={`tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-full text-xs font-bold ${
              tab === 'send'
                ? 'bg-white text-[#065F46] shadow-sm'
                : 'bg-white/18 text-white hover:bg-white/28'
            }`}
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>পাঠান</span>
          </Link>
          <Link
            to="/sms/history"
            className={`tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-full text-xs font-bold ${
              tab === 'history'
                ? 'bg-white text-[#065F46] shadow-sm'
                : 'bg-white/18 text-white hover:bg-white/28'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>ইতিহাস</span>
          </Link>
          {isPresident && (
            <Link
              to="/sms/settings"
              className={`tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-full text-xs font-bold ${
                tab === 'settings'
                  ? 'bg-white text-[#065F46] shadow-sm'
                  : 'bg-white/18 text-white hover:bg-white/28'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>সেটিংস</span>
            </Link>
          )}
        </div>
      </section>

      {/* TEST build safety notice */}
      {isTestBuild && !settings?.enabled && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            এটি TEST বিল্ড — নিরাপত্তা নিশ্চিত করতে SMS পাঠানো ডিফল্টভাবে বন্ধ রাখা হয়েছে। শুধু সভাপতি সেটিংস থেকে স্যান্ডবক্স মোডে চালু করতে পারবেন।
          </p>
        </div>
      )}

      {/* TAB: SEND / COMPOSE */}
      {tab === 'send' && (
        <div className="space-y-4">
          {!smsConfiguredAndActive ? (
            <section className="glass-surface rounded-[24px] p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <MessageSquareText className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold text-[#10231C]">SMS সেবা এখনো সক্রিয় নয়</h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#47635A]">
                    {serverUnavailable
                      ? 'এই মুহূর্তে SMS পাঠানোর সার্ভার গেটওয়ে সংযোগ চালু নেই। গেটওয়ে চালু হলে এক ক্লিকেই সদস্যদের বকেয়া তাগাদা, সভার নোটিশ ও জরুরি রক্তদানের SMS পাঠাতে পারবেন।'
                      : !serverStatus?.serverKeyPresent
                        ? 'SendX BD API Key এখনো যুক্ত করা হয়নি। সভাপতি সেটিংস থেকে API Key যুক্ত ও চালু করলে এখানেই সরাসরি SMS কম্পোজ ও পাঠানো যাবে।'
                        : 'SMS সংযোগ বর্তমানে বন্ধ আছে। সভাপতি সেটিংস থেকে এটি চালু করলে পাঠানো শুরু করতে পারবেন।'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-2xl bg-white/85 p-3.5">
                  <p className="text-xs font-bold text-[#065F46]">কীভাবে কাজ করে</p>
                  <p className="mt-1 text-xs text-[#47635A]">
                    সদস্য, কমিটি, বকেয়া তালিকা বা রক্তদাতাদের একসাথে SMS পাঠান।
                  </p>
                </div>
                <div className="rounded-2xl bg-white/85 p-3.5">
                  <p className="text-xs font-bold text-[#065F46]">বাংলা SMS হিসাব</p>
                  <p className="mt-1 text-xs text-[#47635A]">
                    বাংলায় প্রতিটি SMS ৭০ অক্ষর (ইংরেজি ১৬০ অক্ষর)। বড় বার্তায় একাধিক অংশ কাটে।
                  </p>
                </div>
                <div className="rounded-2xl bg-white/85 p-3.5">
                  <p className="text-xs font-bold text-[#065F46]">খরচ ও নিয়ন্ত্রণ</p>
                  <p className="mt-1 text-xs text-[#47635A]">
                    ক্লাবের নিজস্ব SendX BD ব্যালেন্স থেকে খরচ হয়; পাঠানোর আগে মোট হিসাব দেখায়।
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {isPresident && (
                  <Link
                    to="/sms/settings"
                    className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                  >
                    <Settings className="h-4 w-4" />
                    <span>SMS সেটিংস ও সক্রিয়করণ</span>
                  </Link>
                )}
                <Link
                  to="/sms/history"
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#065F46]/20 bg-white px-5 text-sm font-bold text-[#065F46] hover:bg-emerald-50"
                >
                  <History className="h-4 w-4" />
                  <span>আগের ইতিহাস দেখুন</span>
                </Link>
              </div>
            </section>
          ) : !canSendDirect && !canDraftOnly ? (
            <div className="list-card rounded-[22px] p-6 text-center">
              <p className="text-base font-bold text-[#10231C]">SMS পাঠানোর অনুমতি বন্ধ আছে</p>
              <p className="mt-1 text-xs text-[#47635A]">
                সভাপতি সেটিংস থেকে অনুমতি দিলে আপনি SMS খসড়া পাঠাতে পারবেন।
              </p>
            </div>
          ) : (
            <>
              {/* Pending drafts for managers */}
              {isManager && pendingDrafts.length > 0 && (
                <section className="list-card rounded-[22px] p-4 space-y-2">
                  <h2 className="text-sm font-bold text-emerald-900">
                    অনুমোদনের অপেক্ষায় খসড়া ({toBanglaDigits(pendingDrafts.length)})
                  </h2>
                  {pendingDrafts.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2"
                    >
                      <p className="text-xs font-bold text-[#10231C]">
                        {d.groupLabel} · {d.createdByName}
                      </p>
                      <p className="text-xs text-[#47635A] whitespace-pre-wrap">{d.message}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setComposeDraft((prev) => ({
                              ...prev,
                              group: d.group,
                              templateKey: d.templateKey,
                              message: d.message,
                              contextLabel: d.groupLabel,
                            }));
                            void updateDraftStatus(d.id, SmsDraftStatus.APPROVED);
                          }}
                          className="min-h-[38px] rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"
                        >
                          কম্পোজে নিন
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateDraftStatus(d.id, SmsDraftStatus.DISMISSED)}
                          className="min-h-[38px] rounded-xl bg-white px-3 text-xs font-bold text-[#47635A]"
                        >
                          বাদ দিন
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Quick-send context banner */}
              {composeDraft.contextLabel && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
                  <span className="truncate">উৎস: {composeDraft.contextLabel}</span>
                  <button
                    type="button"
                    onClick={resetComposeDraft}
                    className="shrink-0 text-emerald-700 underline"
                  >
                    রিসেট
                  </button>
                </div>
              )}

              {/* Compose Card */}
              <section className="list-card rounded-[24px] p-4 space-y-4">
                {/* Recipient selector chips */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#10231C]">
                    <Users className="h-4 w-4 text-emerald-600" />
                    <span>কাকে পাঠাবেন?</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(isCashier
                      ? [
                          {
                            key: SmsRecipientGroup.DUE_MEMBERS,
                            label: `বকেয়া আছে যাদের (${groupCounts.dues})`,
                          },
                          {
                            key: SmsRecipientGroup.SELECTED_MEMBERS,
                            label: 'নির্দিষ্ট সদস্য',
                          },
                        ]
                      : [
                          {
                            key: SmsRecipientGroup.ALL_MEMBERS,
                            label: `সব সদস্য (${groupCounts.all})`,
                          },
                          {
                            key: SmsRecipientGroup.COMMITTEE,
                            label: `শুধু কমিটি (${groupCounts.committee})`,
                          },
                          {
                            key: SmsRecipientGroup.DUE_MEMBERS,
                            label: `বকেয়া আছে (${groupCounts.dues})`,
                          },
                          {
                            key: SmsRecipientGroup.SELECTED_MEMBERS,
                            label: 'নির্দিষ্ট সদস্য',
                          },
                          {
                            key: SmsRecipientGroup.EXTERNAL_NUMBERS,
                            label: 'বাইরের নম্বর',
                          },
                          ...(composeDraft.group === SmsRecipientGroup.MATCH_PLAYERS
                            ? [
                                {
                                  key: SmsRecipientGroup.MATCH_PLAYERS,
                                  label: `খেলোয়াড় (${composeDraft.selectedMemberIds.length})`,
                                },
                              ]
                            : []),
                          ...(composeDraft.group === SmsRecipientGroup.BLOOD_DONORS
                            ? [
                                {
                                  key: SmsRecipientGroup.BLOOD_DONORS,
                                  label: `রক্তদাতা ${composeDraft.bloodGroup || ''}`,
                                },
                              ]
                            : []),
                        ]
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setComposeDraft((prev) => ({
                            ...prev,
                            group: opt.key,
                            contextLabel: '',
                          }))
                        }
                        className={`tap-scale min-h-[42px] rounded-full border px-3.5 text-xs font-bold ${
                          composeDraft.group === opt.key
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                            : 'border-[#10231C]/12 bg-white text-[#47635A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Member multi-select picker */}
                {(composeDraft.group === SmsRecipientGroup.SELECTED_MEMBERS ||
                  composeDraft.group === SmsRecipientGroup.MATCH_PLAYERS) && (
                  <div className="space-y-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                      <input
                        type="search"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="যেমন: নাম, সদস্য নম্বর বা মোবাইল"
                        className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-3 text-xs"
                      />
                    </div>
                    <div className="max-h-44 space-y-1 overflow-y-auto">
                      {filteredMemberPicker.map((m) => {
                        const checked = composeDraft.selectedMemberIds.includes(m.id);
                        const hasPhone = Boolean(normalizeBdMobile(m.mobile));
                        return (
                          <label
                            key={m.id}
                            className={`flex min-h-[42px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-xs ${
                              checked
                                ? 'border-emerald-400 bg-emerald-100/70'
                                : 'border-[#10231C]/8 bg-white'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setComposeDraft((prev) => ({
                                    ...prev,
                                    selectedMemberIds: prev.selectedMemberIds.includes(m.id)
                                      ? prev.selectedMemberIds.filter((id) => id !== m.id)
                                      : [...prev.selectedMemberIds, m.id],
                                  }))
                                }
                                className="h-4 w-4 accent-sky-600"
                              />
                              <span className="truncate font-bold text-[#10231C]">{m.name}</span>
                            </span>
                            <span className={`shrink-0 tabular-nums text-[11px] ${hasPhone ? 'text-[#47635A]' : 'text-rose-600 font-semibold'}`}>
                              {hasPhone ? m.mobile : 'নম্বর নেই'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* External numbers input */}
                {composeDraft.group === SmsRecipientGroup.EXTERNAL_NUMBERS && (
                  <div>
                    <label htmlFor="sms-ext" className="mb-1 block text-xs font-bold text-[#10231C]">
                      মোবাইল নম্বর লিখুন (কমা বা নতুন লাইনে)
                    </label>
                    <textarea
                      id="sms-ext"
                      rows={2}
                      value={composeDraft.externalInput}
                      onChange={(e) =>
                        setComposeDraft((prev) => ({ ...prev, externalInput: e.target.value }))
                      }
                      placeholder="যেমন: 01712345678, 01812345678"
                      className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm tabular-nums"
                    />
                    {invalidExternalNumbers.length > 0 && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-700">
                        অবৈধ নম্বর: {invalidExternalNumbers.join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {/* Skipped members disclosure (never silently skipped!) */}
                {skippedMembers.length > 0 && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2">
                    <button
                      type="button"
                      onClick={() => setShowSkipped((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-bold text-amber-900"
                    >
                      <span>বাদ পড়েছেন ({skippedMembers.length} জন — সঠিক নম্বর নেই)</span>
                      {showSkipped ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    {showSkipped && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-amber-900">
                        {skippedMembers.map((s) => s.name).join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {/* Templates */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#10231C]">বার্তার টেমপ্লেট</p>
                    {isManager && (
                      <button
                        type="button"
                        disabled={tplSaving}
                        onClick={() => void handleSaveTemplateEdit()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{tplSaving ? 'সংরক্ষণ হচ্ছে…' : 'টেমপ্লেট সেভ করুন'}</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {templates
                      .filter((t) => !isCashier || t.key === SmsTemplateKey.CHANDA_REMINDER)
                      .map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => selectTemplate(t.key)}
                          className={`tap-scale min-h-[38px] rounded-xl border px-3 text-xs font-semibold ${
                            composeDraft.templateKey === t.key
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-[#10231C]/10 bg-white text-[#47635A]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                  </div>
                </div>

                {/* Message box */}
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="sms-msg" className="text-xs font-bold text-[#10231C]">
                      বার্তার লেখা
                    </label>
                    <span className="text-[11px] font-bold tabular-nums text-emerald-800">
                      {rawMsgStats.chars} অক্ষর • {rawMsgStats.parts} SMS/জন
                      {rawMsgStats.isUnicode ? ' (বাংলা/৭০)' : ' (ইংরেজি/১৬০)'}
                    </span>
                  </div>
                  <textarea
                    id="sms-msg"
                    rows={4}
                    maxLength={1000}
                    value={composeDraft.message}
                    onChange={(e) => {
                      setComposeError('');
                      setComposeDraft((prev) => ({ ...prev, message: e.target.value }));
                    }}
                    placeholder="যেমন: আগামী শুক্রবার বিকাল ৪টায় ক্লাবের জরুরি সভা অনুষ্ঠিত হবে।"
                    className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm leading-relaxed text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
                  />
                  {rawMsgStats.isUnicode && (
                    <p className="mt-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
                      মনে রাখুন: বাংলা SMS-এ ৭০ অক্ষরে ১টি SMS গণনা হয় ({rawMsgStats.parts}টি অংশ কাটবে)।
                    </p>
                  )}
                  {composeDraft.templateKey === SmsTemplateKey.CHANDA_REMINDER && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {['{নাম}', '{মাস}', '{বকেয়া}'].map((ph) => (
                        <button
                          key={ph}
                          type="button"
                          onClick={() =>
                            setComposeDraft((prev) => ({
                              ...prev,
                              message: `${prev.message}${ph}`,
                            }))
                          }
                          className="rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-800"
                        >
                          + {ph}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Cost Summary */}
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-emerald-50 p-3 text-center">
                  <div>
                    <p className="text-[10.5px] font-semibold text-emerald-800">প্রাপক</p>
                    <p className="text-base font-extrabold tabular-nums text-[#10231C]">
                      {validRecipients.length} জন
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-semibold text-emerald-800">মোট SMS কাটবে</p>
                    <p className="text-base font-extrabold tabular-nums text-emerald-700">
                      {totalSmsCost}টি
                    </p>
                  </div>
                  <div>
                    <p className="text-[10.5px] font-semibold text-emerald-800">ব্যালেন্স</p>
                    <p className="text-base font-extrabold tabular-nums text-[#10231C]">
                      {balance?.ok && balance.balance !== null ? balance.balance : '—'}
                    </p>
                  </div>
                </div>

                {(composeError || placeholderError) && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                    {composeError || placeholderError}
                  </div>
                )}

                {canDraftOnly && (
                  <div>
                    <input
                      type="text"
                      value={draftNote}
                      onChange={(e) => setDraftNote(e.target.value)}
                      placeholder="যেমন: সভাপতি/সম্পাদকের জন্য সংক্ষিপ্ত নোট (ঐচ্ছিক)"
                      className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/12 bg-white px-4 text-xs"
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={draftBusy || serverUnavailable}
                  onClick={() =>
                    canSendDirect ? handleOpenPreview() : void handleSendDraftRequest()
                  }
                  className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-[#065F46] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-5 w-5" />
                  <span>
                    {serverUnavailable
                      ? 'SMS সেবা এখনো চালু হয়নি'
                      : canSendDirect
                        ? 'প্রিভিউ ও পাঠান'
                        : draftBusy
                          ? 'খসড়া পাঠানো হচ্ছে…'
                          : 'খসড়া অনুমোদনে পাঠান'}
                  </span>
                </button>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB: HISTORY */}
      {tab === 'history' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="যেমন: 2026-12 বা বকেয়া"
                className="min-h-[46px] w-full rounded-2xl border border-[#10231C]/12 bg-white pl-10 pr-3 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="tap-scale inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl border border-emerald-200 bg-white px-4 text-xs font-bold text-emerald-800"
            >
              <Download className="h-4 w-4" />
              <span>CSV</span>
            </button>
          </div>

          {loading && batches.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-600" />
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <History className="mx-auto h-9 w-9 text-emerald-300" />
              <p className="mt-2 text-base font-bold text-[#10231C]">
                এখনো কোনো SMS পাঠানো হয়নি
              </p>
              <p className="mt-1 text-xs text-[#47635A]">
                পাঠানো প্রতিটি ব্যাচের প্রকৃত অবস্থা ও হিসাব এখানে সংরক্ষিত থাকবে।
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredBatches.map((b) => {
                const stMeta = SMS_STATUS_META[b.status];
                const expanded = expandedBatchId === b.id;
                return (
                  <article key={b.id} className="list-card rounded-[22px] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${stMeta.badgeBg} ${stMeta.badgeText}`}
                          >
                            {stMeta.label}
                          </span>
                          {b.sandboxMode && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              টেস্ট (Sandbox)
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#10231C]">
                          {b.groupLabel} — {b.templateLabel}
                        </h3>
                        <p className="text-[11px] text-[#47635A] tabular-nums">
                          {b.createdAt
                            ? formatMeetingDateTimeBnEn(
                                new Date(b.createdAt.toMillis()).toISOString().slice(0, 16),
                              )
                            : b.dateKey}{' '}
                          • প্রেরক: {b.sentByName}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-extrabold tabular-nums text-emerald-800">
                        {b.totalSmsParts} SMS
                      </span>
                    </div>

                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-[#10231C] whitespace-pre-wrap break-words">
                      {b.messageTemplate}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
                      <span className="text-[#47635A]">
                        সফল: <span className="text-emerald-700">{b.sentCount}</span> • অপেক্ষমাণ:{' '}
                        <span className="text-amber-700">{b.pendingCount}</span> • ব্যর্থ:{' '}
                        <span className="text-rose-700">{b.failedCount}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        {b.failedCount > 0 && canSendDirect && (
                          <button
                            type="button"
                            onClick={() => handleRetryFailed(b)}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>ব্যর্থদের আবার দিন</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedBatchId(expanded ? null : b.id)}
                          className="text-xs font-bold text-emerald-700"
                        >
                          {expanded ? 'লুকান' : 'বিস্তারিত'}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="space-y-1.5 border-t border-[#10231C]/8 pt-2.5">
                        {(b.recipients || []).map((r) => {
                          const rm = SMS_STATUS_META[r.status];
                          return (
                            <div
                              key={r.key}
                              className="flex items-start justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#10231C]">
                                  {r.name} <span className="font-normal text-[#47635A] tabular-nums">({r.phone})</span>
                                </p>
                                {r.reason && (
                                  <p className="mt-0.5 text-[11px] text-rose-700">{r.reason}</p>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${rm.badgeBg} ${rm.badgeText}`}
                              >
                                {rm.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: SETTINGS (President ONLY) */}
      {tab === 'settings' && isPresident && (
        <div className="space-y-4">
          {/* API Key Management Card */}
          <section className="list-card rounded-[24px] p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#10231C]">SendX API Key</h2>
                <p className="text-[11px] text-[#47635A]">
                  সার্ভারে এনক্রিপ্ট করে রাখা হয় — ব্রাউজার বা সদস্যরা কখনো পুরো Key দেখতে পায় না।
                </p>
              </div>
            </div>

            {serverStatus?.serverKeyPresent ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                <div>
                  <p className="text-xs font-bold text-emerald-900 tabular-nums">
                    সংরক্ষিত Key: {serverStatus.keyMask}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-800">
                    {serverStatus.keyIsSandbox ? 'স্যান্ডবক্স মোড (sxb_test_)' : 'লাইভ মোড (sxb_)'}
                    {serverStatus.envKeyConfigured ? ' • সার্ভার Secrets থেকে' : ''}
                  </p>
                </div>
                {!serverStatus.envKeyConfigured && (
                  <button
                    type="button"
                    disabled={keyBusy}
                    onClick={() => void handleRemoveApiKey()}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-rose-100 px-3 text-xs font-bold text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>মুছুন</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                {settings?.keyConfigured
                  ? 'সার্ভার রিস্টার্ট হওয়ায় Key আবার সংরক্ষণ করুন (অথবা Secrets-এ SENDX_API_KEY যোগ করুন)।'
                  : 'এখনো কোনো API Key সেট করা হয়নি।'}
              </div>
            )}

            <div className="space-y-2">
              <div className="relative">
                <input
                  type={showKeyInput ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="যেমন: sxb_test_xxxxxxxxxxxx"
                  autoComplete="off"
                  className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white pl-4 pr-12 text-sm tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowKeyInput((v) => !v)}
                  aria-label="দেখুন বা লুকান"
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#47635A]"
                >
                  {showKeyInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={keyBusy || serverUnavailable || !apiKeyInput.trim()}
                  onClick={() => void handleSaveApiKey()}
                  className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {keyBusy ? 'সংরক্ষণ হচ্ছে…' : 'Key সংরক্ষণ করুন'}
                </button>
                <button
                  type="button"
                  disabled={balanceLoading || serverUnavailable || !serverStatus?.serverKeyPresent}
                  onClick={() => void handleTestConnection()}
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#065F46]/25 bg-emerald-50 text-sm font-bold text-[#065F46] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{balanceLoading ? 'পরীক্ষা হচ্ছে…' : 'সংযোগ পরীক্ষা'}</span>
                </button>
              </div>
              {testResultMsg && (
                <div
                  className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-bold ${
                    testResultMsg.ok
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {testResultMsg.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{testResultMsg.text}</span>
                </div>
              )}
            </div>
          </section>

          {/* Toggles & Fund Expense Note */}
          <form onSubmit={handleSaveSettingsForm} className="list-card rounded-[24px] p-5 space-y-3.5">
            <h2 className="text-base font-bold text-[#10231C]">সংযোগ ও অনুমতি</h2>

            <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4">
              <span className="text-sm font-semibold text-[#10231C]">SMS সংযোগ চালু</span>
              <input
                type="checkbox"
                checked={setEnabled}
                onChange={(e) => setSetEnabled(e.target.checked)}
                className="h-5 w-5 accent-sky-600"
              />
            </label>

            <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4">
              <div>
                <p className="text-sm font-semibold text-[#10231C]">টেস্ট মোড (Sandbox)</p>
                <p className="text-[11px] text-[#47635A]">কোনো আসল SMS যাবে না বা টাকা কাটবে না</p>
              </div>
              <input
                type="checkbox"
                checked={setSandbox}
                onChange={(e) => setSetSandbox(e.target.checked)}
                className="h-5 w-5 accent-sky-600"
              />
            </label>

            <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4">
              <div>
                <p className="text-sm font-semibold text-[#10231C]">অন্য কমিটির খসড়া অনুরোধ</p>
                <p className="text-[11px] text-[#47635A]">ক্রীড়া ও সমাজকল্যাণ সম্পাদক খসড়া পাঠাতে পারবে</p>
              </div>
              <input
                type="checkbox"
                checked={setAllowDrafts}
                onChange={(e) => setSetAllowDrafts(e.target.checked)}
                className="h-5 w-5 accent-sky-600"
              />
            </label>

            <div className="pt-1 space-y-2">
              <label htmlFor="sms-exp-note" className="block text-xs font-bold text-[#10231C]">
                SMS খরচের হিসাব (ঐচ্ছিক — শুধু নোট)
              </label>
              <input
                id="sms-exp-note"
                type="text"
                maxLength={300}
                value={setExpenseNote}
                onChange={(e) => setSetExpenseNote(e.target.value)}
                placeholder="যেমন: ১০০০ SMS প্যাক কেনা হয়েছে ৫০০ টাকায়"
                className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm"
              />
              {expenseEntries.length > 0 && (
                <select
                  value={setLinkedExpenseId}
                  onChange={(e) => setSetLinkedExpenseId(e.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 text-xs"
                >
                  <option value="">ফান্ডের খরচের এন্ট্রির সাথে লিংক করুন (ঐচ্ছিক)</option>
                  {expenseEntries.map((en) => (
                    <option key={en.id} value={en.id}>
                      {en.date} — {en.category || en.note || 'ব্যয়'} ({en.amount}৳)
                    </option>
                  ))}
                </select>
              )}
              <p className="text-[11px] text-[#47635A]">
                অ্যাপ কখনো SMS-এর জন্য স্বয়ংক্রিয়ভাবে ফান্ড এন্ট্রি তৈরি করে না।
              </p>
            </div>

            <button
              type="submit"
              disabled={settingsSaving}
              className="tap-scale min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {settingsSaving ? 'সংরক্ষণ হচ্ছে…' : 'সেটিংস সংরক্ষণ করুন'}
            </button>
          </form>
        </div>
      )}

      {/* MANDATORY PREVIEW & CONFIRM SHEET */}
      <BottomSheet
        open={previewOpen}
        onClose={() => {
          if (!sending) setPreviewOpen(false);
        }}
        title="SMS পাঠানোর আগে যাচাই করুন"
        subtitle={
          settings?.sandboxMode || serverStatus?.keyIsSandbox
            ? 'স্যান্ডবক্স মোড — কোনো আসল SMS যাবে না।'
            : 'লাইভ মোড — নিশ্চিত করলে আসল SMS যাবে।'
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={sending}
              onClick={() => setPreviewOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              disabled={
                sending ||
                insufficientBalance ||
                (Boolean(duplicateBatch) && !dupConfirmed)
              }
              onClick={() => void handleConfirmSend()}
              className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              {sending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>পাঠানো হচ্ছে…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>নিশ্চিত ও পাঠান</span>
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-3 pb-2">
          {duplicateBatch && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
              <input
                type="checkbox"
                checked={dupConfirmed}
                onChange={(e) => setDupConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-amber-600"
              />
              <span>
                আজ এই বার্তা এই দলকে ইতিমধ্যেই পাঠানো হয়েছে। তবুও আবার পাঠাতে চাইলে টিক দিন।
              </span>
            </label>
          )}

          {insufficientBalance && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
              পর্যাপ্ত ব্যালেন্স নেই। প্রয়োজন {totalSmsCost}টি SMS, বর্তমান ব্যালেন্স{' '}
              {balance?.balance}টি SMS।
            </div>
          )}

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1">
            <p className="text-[11px] font-bold text-emerald-800">
              নমুনা বার্তা ({preparedRecipients[0]?.name || 'প্রথম প্রাপক'}):
            </p>
            <p className="whitespace-pre-wrap break-words text-sm text-[#10231C]">
              {preparedRecipients[0]?.filledMessage}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-[#47635A]">প্রাপক</p>
              <p className="text-base font-bold tabular-nums text-[#10231C]">
                {preparedRecipients.length} জন
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-[#47635A]">বাদ পড়েছেন</p>
              <p className="text-base font-bold tabular-nums text-amber-800">
                {skippedMembers.length} জন
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-[#47635A]">মোট SMS কাটবে</p>
              <p className="text-base font-bold tabular-nums text-emerald-700">
                {totalSmsCost}টি
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-[#47635A]">পাঠানোর পর ব্যালেন্স</p>
              <p className="text-base font-bold tabular-nums text-[#10231C]">
                {balance?.ok && balance.balance !== null
                  ? `${balance.balance - totalSmsCost}টি`
                  : 'যাচাই হচ্ছে…'}
              </p>
            </div>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
