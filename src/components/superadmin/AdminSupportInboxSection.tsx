import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Image as ImageIcon,
  Inbox,
  Lock,
  Mail,
  MessageSquarePlus,
  Paperclip,
  Phone,
  Plus,
  Search,
  Send,
  Sliders,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatTimeBnEn } from '../../lib/datetime';
import { toBanglaDigits } from '../../lib/format';
import { compressImageToDataUrl } from '../../lib/image';
import type {
  SupportCannedReply,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketMessage,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../../types/features2';
import type { SuperAdminEmailEntry } from '../../types/platform';
import { ADMIN_CARD_CLS, ADMIN_INPUT_CLS, AdminConfirmModal, AdminEmptyState } from './AdminUI';
import { PortalActionMenu } from '../PortalActionMenu';

interface AdminSupportInboxSectionProps {
  currentUid: string;
  currentEmail: string;
  currentName: string;
  adminEmails: SuperAdminEmailEntry[];
  supportContacts?: { email?: string; whatsapp?: string; mobile?: string };
  initialTicketId?: string | null;
  readOnlyViewAs?: boolean;
  onClearInitialTicket?: () => void;
  onOpenSettings?: () => void;
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const PAGE_SIZE = 10;
const SLA_WARN_MS = 24 * 60 * 60 * 1000;

const STATUS_META: Record<SupportTicketStatus, { label: string; cls: string }> = {
  open: {
    label: 'খোলা',
    cls: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/30',
  },
  in_progress: {
    label: 'প্রক্রিয়াধীন',
    cls: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-500/30',
  },
  resolved: {
    label: 'সমাধান',
    cls: 'bg-emerald-100 text-[#065F46] border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/30',
  },
  closed: {
    label: 'বন্ধ',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/15',
  },
};

const PRIORITY_META: Record<SupportTicketPriority, { label: string; cls: string; rank: number }> = {
  urgent: {
    label: 'জরুরি',
    cls: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/30',
    rank: 4,
  },
  high: {
    label: 'উচ্চ',
    cls: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/30',
    rank: 3,
  },
  normal: {
    label: 'সাধারণ',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/15',
    rank: 2,
  },
  low: {
    label: 'কম',
    cls: 'bg-slate-50 text-slate-500 border-slate-200/70 dark:bg-white/[0.04] dark:text-slate-400 dark:border-white/10',
    rank: 1,
  },
};

const CATEGORY_BN: Record<SupportTicketCategory, string> = {
  billing: 'বিলিং ও পেমেন্ট',
  technical: 'প্রযুক্তিগত সমস্যা',
  feature: 'ফিচার অনুরোধ',
  account: 'অ্যাকাউন্ট সহায়তা',
  other: 'অন্যান্য',
};

function tsToMs(ts?: Timestamp | null): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  const s = (ts as { seconds?: number }).seconds;
  return typeof s === 'number' ? s * 1000 : 0;
}

function formatDurationBn(ms: number): string {
  if (!ms || ms < 0) return '—';
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${toBanglaDigits(Math.max(1, mins))} মিনিট`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${toBanglaDigits(hrs)} ঘণ্টা`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0
    ? `${toBanglaDigits(days)} দিন ${toBanglaDigits(remHrs)} ঘণ্টা`
    : `${toBanglaDigits(days)} দিন`;
}

function formatShortDateTime(ts?: Timestamp | null): string {
  const ms = tsToMs(ts);
  if (!ms) return '—';
  const d = new Date(ms);
  const day = toBanglaDigits(d.getDate());
  const months = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
  return `${day} ${months[d.getMonth()]} · ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

export function AdminSupportInboxSection({
  currentUid,
  currentEmail,
  currentName,
  adminEmails,
  supportContacts,
  initialTicketId,
  readOnlyViewAs = false,
  onClearInitialTicket,
  onOpenSettings,
  onLogAudit,
  onToast,
}: AdminSupportInboxSectionProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [ticketSearch, setTicketSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | SupportTicketPriority>('all');
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [replyAttachment, setReplyAttachment] = useState<string>('');
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Canned replies
  const [cannedReplies, setCannedReplies] = useState<SupportCannedReply[]>([]);
  const [cannedPickerAnchor, setCannedPickerAnchor] = useState<HTMLElement | null>(null);
  const [cannedManageOpen, setCannedManageOpen] = useState(false);
  const [cannedTitle, setCannedTitle] = useState('');
  const [cannedBody, setCannedBody] = useState('');
  const [cannedBusy, setCannedBusy] = useState(false);
  const [deleteCannedTarget, setDeleteCannedTarget] = useState<SupportCannedReply | null>(null);

  // Screenshot lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const myEmailLower = (currentEmail || '').trim().toLowerCase();

  // Live tickets list
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'supportTickets'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => {
            const aTime = tsToMs(a.lastMessageAt) || tsToMs(a.updatedAt) || tsToMs(a.createdAt);
            const bTime = tsToMs(b.lastMessageAt) || tsToMs(b.updatedAt) || tsToMs(b.createdAt);
            return bTime - aTime;
          });
        setTickets(list);
        setLoadingTickets(false);
      },
      () => {
        setLoadingTickets(false);
      },
    );
    return unsub;
  }, []);

  // Live canned replies
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'supportCannedReplies'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportCannedReply, 'id'>) }))
          .sort((a, b) => a.title.localeCompare(b.title));
        setCannedReplies(list);
      },
      () => {},
    );
    return unsub;
  }, []);

  // Sync deep-linked ticket from top-bar notification dropdown
  useEffect(() => {
    if (initialTicketId) {
      setSelectedTicketId(initialTicketId);
      setStatusFilter('all');
      setPriorityFilter('all');
      setAssignedToMeOnly(false);
      setTicketSearch('');
      onClearInitialTicket?.();
    }
  }, [initialTicketId, onClearInitialTicket]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId],
  );

  // Load thread messages for selected ticket
  useEffect(() => {
    if (!selectedTicketId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    const unsub = onSnapshot(
      query(collection(db, 'supportTickets', selectedTicketId, 'messages'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketMessage, 'id'>) }))
          .sort((a, b) => tsToMs(a.createdAt) - tsToMs(b.createdAt));
        setMessages(list);
        setLoadingMsgs(false);
      },
      () => {
        setMessages([]);
        setLoadingMsgs(false);
      },
    );
    return unsub;
  }, [selectedTicketId]);

  // Clear unreadByAdmin when an admin opens an unread ticket
  useEffect(() => {
    if (!selectedTicket || !selectedTicket.unreadByAdmin || readOnlyViewAs) return;
    void updateDoc(doc(db, 'supportTickets', selectedTicket.id), {
      unreadByAdmin: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [selectedTicket, readOnlyViewAs]);

  const counts = useMemo(() => {
    const now = Date.now();
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    let overdue = 0;
    for (const t of tickets) {
      if (t.status === 'open') open += 1;
      else if (t.status === 'in_progress') inProgress += 1;
      else if (t.status === 'resolved') resolved += 1;
      if ((t.status === 'open' || t.status === 'in_progress') && now - tsToMs(t.createdAt) > SLA_WARN_MS && tsToMs(t.createdAt) > 0) {
        overdue += 1;
      }
    }
    return { all: tickets.length, open, inProgress, resolved, overdue };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      const prio: SupportTicketPriority = t.priority || 'normal';
      if (priorityFilter !== 'all' && prio !== priorityFilter) return false;
      if (assignedToMeOnly && (t.assignedToEmail || '').toLowerCase() !== myEmailLower) return false;
      if (q) {
        const hay = `${t.subject} ${t.clubNameBn} ${t.createdByName} ${t.createdByEmail || ''} ${t.message} ${t.lastMessagePreview || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, ticketSearch, statusFilter, priorityFilter, assignedToMeOnly, myEmailLower]);

  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedTickets = filteredTickets.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [ticketSearch, statusFilter, priorityFilter, assignedToMeOnly]);

  const assignableAdmins = useMemo(
    () => adminEmails.filter((a) => a.active),
    [adminEmails],
  );

  const handleAttachReplyImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 180000, 900);
      setReplyAttachment(dataUrl);
    } catch {
      onToast('error', 'ছবি সংযুক্ত করা যায়নি।');
    }
  };

  const handleUpdateMeta = async (
    ticket: SupportTicket,
    patch: Partial<Pick<SupportTicket, 'status' | 'priority' | 'assignedToEmail' | 'assignedToName'>>,
    auditAction: string,
    reason: string,
  ) => {
    if (readOnlyViewAs) {
      onToast('error', 'প্রিভিউ মোডে পরিবর্তন করা যাবে না।');
      return;
    }
    try {
      const updatePayload: Record<string, unknown> = {
        ...patch,
        updatedAt: serverTimestamp(),
      };
      if (patch.status === 'resolved' && !ticket.resolvedAt) {
        updatePayload.resolvedAt = serverTimestamp();
      }
      if (patch.status && patch.status !== 'resolved' && patch.status !== 'closed' && ticket.resolvedAt) {
        updatePayload.resolvedAt = null;
      }
      await updateDoc(doc(db, 'supportTickets', ticket.id), updatePayload);
      await onLogAudit(auditAction, ticket.id, ticket.subject, reason);
      onToast('success', 'টিকিট হালনাগাদ হয়েছে।');
    } catch {
      onToast('error', 'টিকিট হালনাগাদ করা যায়নি।');
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || readOnlyViewAs) return;
    const body = replyText.trim();
    if (!body && !replyAttachment) {
      onToast('error', 'উত্তর বা ছবি যোগ করুন।');
      return;
    }
    setSending(true);
    try {
      const msgRef = doc(collection(db, 'supportTickets', selectedTicket.id, 'messages'));
      const safeBody = (body || 'ছবি সংযুক্ত').slice(0, 2000);
      await setDoc(msgRef, {
        id: msgRef.id,
        ticketId: selectedTicket.id,
        senderUid: currentUid,
        senderName: (currentName || currentEmail || 'অ্যাডমিন').slice(0, 100),
        senderRole: 'admin',
        body: safeBody,
        internal: isInternalNote,
        ...(replyAttachment ? { screenshotDataUrl: replyAttachment } : {}),
        createdAt: serverTimestamp(),
      });

      const ticketPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
        unreadByAdmin: false,
      };
      if (!isInternalNote) {
        ticketPatch.adminReply = safeBody;
        ticketPatch.lastMessagePreview = safeBody.slice(0, 160);
        ticketPatch.lastMessageAt = serverTimestamp();
        ticketPatch.unreadByUser = true;
        if (!selectedTicket.firstResponseAt) {
          ticketPatch.firstResponseAt = serverTimestamp();
        }
        if (selectedTicket.status === 'open') {
          ticketPatch.status = 'in_progress';
        }
      }
      await updateDoc(doc(db, 'supportTickets', selectedTicket.id), ticketPatch);
      await onLogAudit(
        isInternalNote ? 'সাপোর্ট অভ্যন্তরীণ নোট' : 'সাপোর্ট টিকিটের উত্তর',
        selectedTicket.id,
        selectedTicket.subject,
        isInternalNote ? 'শুধু অ্যাডমিন নোট' : body.slice(0, 120),
      );
      setReplyText('');
      setReplyAttachment('');
      setIsInternalNote(false);
      onToast('success', isInternalNote ? 'অভ্যন্তরীণ নোট সংরক্ষিত।' : 'উত্তর পাঠানো হয়েছে।');
    } catch {
      onToast('error', 'বার্তা পাঠানো যায়নি।');
    } finally {
      setSending(false);
    }
  };

  const handleSaveCannedReply = async (e: FormEvent) => {
    e.preventDefault();
    if (readOnlyViewAs) return;
    const title = cannedTitle.trim().slice(0, 80);
    const body = cannedBody.trim().slice(0, 1500);
    if (!title || !body) {
      onToast('error', 'শিরোনাম ও বার্তা লিখুন।');
      return;
    }
    setCannedBusy(true);
    try {
      const ref = doc(collection(db, 'supportCannedReplies'));
      await setDoc(ref, {
        id: ref.id,
        title,
        body,
        updatedBy: currentUid,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit('প্রস্তুত উত্তর যোগ', ref.id, title, body.slice(0, 80));
      setCannedTitle('');
      setCannedBody('');
      onToast('success', 'প্রস্তুত উত্তর সংরক্ষিত।');
    } catch {
      onToast('error', 'প্রস্তুত উত্তর সংরক্ষণ করা যায়নি।');
    } finally {
      setCannedBusy(false);
    }
  };

  const handleDeleteCanned = async () => {
    if (!deleteCannedTarget || readOnlyViewAs) return;
    try {
      await deleteDoc(doc(db, 'supportCannedReplies', deleteCannedTarget.id));
      await onLogAudit('প্রস্তুত উত্তর মুছে ফেলা', deleteCannedTarget.id, deleteCannedTarget.title, 'অ্যাডমিন মুছেছেন');
      setDeleteCannedTarget(null);
      onToast('success', 'প্রস্তুত উত্তর মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'মুছে ফেলা যায়নি।');
    }
  };

  const nowMs = Date.now();
  const hasAnySupportContact = Boolean(
    supportContacts?.email?.trim() || supportContacts?.whatsapp?.trim() || supportContacts?.mobile?.trim(),
  );

  return (
    <div className="space-y-4">
      {/* Read-only support contacts bar from Settings */}
      <div className={`${ADMIN_CARD_CLS} flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#47635A] dark:text-slate-300">
          {hasAnySupportContact ? (
            <>
              {supportContacts?.email && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Mail className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                  <span className="break-all">{supportContacts.email}</span>
                </span>
              )}
              {supportContacts?.whatsapp && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                  <span className="tabular-nums">{supportContacts.whatsapp}</span>
                </span>
              )}
              {supportContacts?.mobile && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Phone className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                  <span className="tabular-nums">{supportContacts.mobile}</span>
                </span>
              )}
            </>
          ) : (
            <span className="font-medium text-amber-700 dark:text-amber-300">
              সাপোর্ট যোগাযোগের তথ্য এখনো সেটিংসে যোগ করা হয়নি
            </span>
          )}
        </div>
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F6FAF8] px-3 text-xs font-bold text-[#065F46] transition hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300 dark:hover:bg-white/[0.1]"
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>সেটিংসে সম্পাদনা</span>
          </button>
        )}
      </div>

      {/* Clickable real count chips (no zero decorative stat cards) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
            statusFilter === 'all' && !assignedToMeOnly
              ? 'border-[#059669] bg-[#059669] text-white'
              : 'border-[#10231C]/12 bg-white text-[#10231C] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200'
          }`}
        >
          <span>সব</span>
          <span className="tabular-nums opacity-85">{toBanglaDigits(counts.all)}</span>
        </button>
        {counts.open > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('open')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              statusFilter === 'open'
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
            }`}
          >
            <span>খোলা</span>
            <span className="tabular-nums">{toBanglaDigits(counts.open)}</span>
          </button>
        )}
        {counts.inProgress > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('in_progress')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              statusFilter === 'in_progress'
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200'
            }`}
          >
            <span>প্রক্রিয়াধীন</span>
            <span className="tabular-nums">{toBanglaDigits(counts.inProgress)}</span>
          </button>
        )}
        {counts.resolved > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('resolved')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              statusFilter === 'resolved'
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-emerald-200 bg-emerald-50 text-[#065F46] hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
            }`}
          >
            <span>সমাধান</span>
            <span className="tabular-nums">{toBanglaDigits(counts.resolved)}</span>
          </button>
        )}
        {counts.overdue > 0 && (
          <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>২৪+ ঘণ্টা অপেক্ষায় {toBanglaDigits(counts.overdue)}</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => setCannedManageOpen(true)}
          className="ml-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>প্রস্তুত উত্তর</span>
        </button>
      </div>

      {/* Split Pane: List + Thread (Desktop), Single Pane toggle on Mobile */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
        {/* Ticket List Pane */}
        <section
          className={`${ADMIN_CARD_CLS} flex min-w-0 flex-col overflow-hidden ${
            selectedTicket ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="space-y-2.5 border-b border-[#10231C]/8 p-3.5 dark:border-white/10">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A] dark:text-slate-400" />
              <input
                type="search"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
                placeholder="বিষয়, ক্লাব বা ব্যবহারকারী খুঁজুন"
                className={`${ADMIN_INPUT_CLS} !min-h-[38px] !pl-9 !text-xs`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | SupportTicketStatus)}
                aria-label="অবস্থা ফিল্টার"
                className={`${ADMIN_INPUT_CLS} !min-h-[36px] flex-1 !py-1 !text-xs font-semibold`}
              >
                <option value="all">সব অবস্থা</option>
                <option value="open">খোলা</option>
                <option value="in_progress">প্রক্রিয়াধীন</option>
                <option value="resolved">সমাধান</option>
                <option value="closed">বন্ধ</option>
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'all' | SupportTicketPriority)}
                aria-label="অগ্রাধিকার ফিল্টার"
                className={`${ADMIN_INPUT_CLS} !min-h-[36px] flex-1 !py-1 !text-xs font-semibold`}
              >
                <option value="all">সব অগ্রাধিকার</option>
                <option value="urgent">জরুরি</option>
                <option value="high">উচ্চ</option>
                <option value="normal">সাধারণ</option>
                <option value="low">কম</option>
              </select>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#47635A] dark:text-slate-300">
              <input
                type="checkbox"
                checked={assignedToMeOnly}
                onChange={(e) => setAssignedToMeOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#059669] focus:ring-[#059669]"
              />
              <span>শুধু আমার দায়িত্বে</span>
            </label>
          </div>

          <div className="max-h-[620px] flex-1 divide-y divide-[#10231C]/6 overflow-y-auto dark:divide-white/8">
            {loadingTickets ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
                ))}
              </div>
            ) : pagedTickets.length === 0 ? (
              <div className="p-6">
                <AdminEmptyState
                  icon={Inbox}
                  title="কোনো সাপোর্ট টিকিট নেই"
                  action={
                    ticketSearch || statusFilter !== 'all' || priorityFilter !== 'all' || assignedToMeOnly ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTicketSearch('');
                          setStatusFilter('all');
                          setPriorityFilter('all');
                          setAssignedToMeOnly(false);
                        }}
                        className="text-xs font-bold text-[#059669] hover:underline dark:text-emerald-400"
                      >
                        ফিল্টার রিসেট করুন
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              pagedTickets.map((t) => {
                const isSelected = selectedTicketId === t.id;
                const prio: SupportTicketPriority = t.priority || 'normal';
                const createdMs = tsToMs(t.createdAt);
                const waitingMs = createdMs > 0 ? nowMs - createdMs : 0;
                const isOverdue =
                  (t.status === 'open' || t.status === 'in_progress') && waitingMs > SLA_WARN_MS;
                const preview = (t.lastMessagePreview || t.adminReply || t.message || '').trim();
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTicketId(t.id)}
                    className={`w-full p-3.5 text-left transition ${
                      isSelected
                        ? 'bg-emerald-50/90 dark:bg-emerald-500/15'
                        : 'hover:bg-[#F6FAF8] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                        {t.unreadByAdmin && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-rose-500"
                            aria-label="অপঠিত"
                          />
                        )}
                        <span className="truncate">{t.subject}</span>
                      </p>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_META[t.status].cls}`}
                      >
                        {STATUS_META[t.status].label}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-[11px] font-medium text-[#47635A] dark:text-slate-300">
                      {t.createdByName || 'ব্যবহারকারী'}
                      {t.clubNameBn ? ` · ${t.clubNameBn}` : ''}
                    </p>

                    <p className="mt-1 line-clamp-2 text-[11px] text-[#47635A]/90 dark:text-slate-400">
                      {preview}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                      <div className="flex items-center gap-1.5">
                        {prio !== 'normal' && (
                          <span className={`rounded-md border px-1.5 py-0.5 font-bold ${PRIORITY_META[prio].cls}`}>
                            {PRIORITY_META[prio].label}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                            isOverdue
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-[#47635A] dark:text-slate-400'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {waitingMs > 0 ? formatDurationBn(waitingMs) : 'এইমাত্র'}
                        </span>
                      </div>
                      {t.assignedToName && (
                        <span className="inline-flex max-w-[120px] items-center gap-1 truncate text-[#065F46] dark:text-emerald-300">
                          <UserCheck className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.assignedToName}</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {filteredTickets.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-[#10231C]/8 px-3.5 py-2.5 text-xs dark:border-white/10">
              <span className="font-semibold text-[#47635A] tabular-nums dark:text-slate-400">
                পৃষ্ঠা {toBanglaDigits(safePage)} / {toBanglaDigits(totalPages)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="আগের পৃষ্ঠা"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#10231C]/12 disabled:opacity-40 dark:border-white/12"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="পরের পৃষ্ঠা"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#10231C]/12 disabled:opacity-40 dark:border-white/12"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Thread Pane */}
        <section
          className={`${ADMIN_CARD_CLS} flex min-w-0 flex-col overflow-hidden ${
            selectedTicket ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!selectedTicket ? (
            <div className="flex flex-1 items-center justify-center p-10">
              <AdminEmptyState icon={Inbox} title="একটি টিকিট নির্বাচন করুন" />
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="space-y-3 border-b border-[#10231C]/8 p-4 dark:border-white/10">
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedTicketId(null)}
                    aria-label="তালিকায় ফিরুন"
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10231C]/12 text-[#064E3B] lg:hidden dark:border-white/12 dark:text-emerald-300"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-sm font-bold text-[#072B22] sm:text-base dark:text-white">
                      {selectedTicket.subject}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#47635A] dark:text-slate-300">
                      <span className="font-semibold">{selectedTicket.createdByName || 'ব্যবহারকারী'}</span>
                      {selectedTicket.clubNameBn && <span>· {selectedTicket.clubNameBn}</span>}
                      <span>· {CATEGORY_BN[selectedTicket.category] || selectedTicket.category}</span>
                      <span>· {formatShortDateTime(selectedTicket.createdAt)}</span>
                    </p>
                  </div>
                  {selectedTicket.createdByEmail && (
                    <a
                      href={`mailto:${encodeURIComponent(selectedTicket.createdByEmail)}?subject=${encodeURIComponent(`Re: ${selectedTicket.subject}`)}`}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F6FAF8] px-2.5 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">ইমেইল</span>
                    </a>
                  )}
                </div>

                {/* Controls Row: Status, Priority, Assignee */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={selectedTicket.status}
                    disabled={readOnlyViewAs}
                    onChange={(e) => {
                      const nextStatus = e.target.value as SupportTicketStatus;
                      void handleUpdateMeta(
                        selectedTicket,
                        { status: nextStatus },
                        'টিকিট অবস্থা পরিবর্তন',
                        `${STATUS_META[selectedTicket.status].label} → ${STATUS_META[nextStatus].label}`,
                      );
                    }}
                    aria-label="টিকিট অবস্থা"
                    className={`${ADMIN_INPUT_CLS} !min-h-[36px] !py-1 !text-xs font-bold`}
                  >
                    <option value="open">খোলা</option>
                    <option value="in_progress">প্রক্রিয়াধীন</option>
                    <option value="resolved">সমাধান</option>
                    <option value="closed">বন্ধ</option>
                  </select>

                  <select
                    value={selectedTicket.priority || 'normal'}
                    disabled={readOnlyViewAs}
                    onChange={(e) => {
                      const nextPriority = e.target.value as SupportTicketPriority;
                      void handleUpdateMeta(
                        selectedTicket,
                        { priority: nextPriority },
                        'টিকিট অগ্রাধিকার পরিবর্তন',
                        `${PRIORITY_META[selectedTicket.priority || 'normal'].label} → ${PRIORITY_META[nextPriority].label}`,
                      );
                    }}
                    aria-label="টিকিট অগ্রাধিকার"
                    className={`${ADMIN_INPUT_CLS} !min-h-[36px] !py-1 !text-xs font-bold`}
                  >
                    <option value="urgent">জরুরি</option>
                    <option value="high">উচ্চ</option>
                    <option value="normal">সাধারণ</option>
                    <option value="low">কম</option>
                  </select>

                  <select
                    value={selectedTicket.assignedToEmail || ''}
                    disabled={readOnlyViewAs}
                    onChange={(e) => {
                      const emailVal = e.target.value;
                      const match = assignableAdmins.find((a) => a.email === emailVal);
                      void handleUpdateMeta(
                        selectedTicket,
                        {
                          assignedToEmail: emailVal,
                          assignedToName: match ? match.name || emailVal.split('@')[0] : '',
                        },
                        'টিকিট দায়িত্ব নির্ধারণ',
                        match ? `${match.name || emailVal}` : 'দায়িত্ব মুক্ত',
                      );
                    }}
                    aria-label="দায়িত্বপ্রাপ্ত অ্যাডমিন"
                    className={`${ADMIN_INPUT_CLS} !min-h-[36px] !py-1 !text-xs font-semibold`}
                  >
                    <option value="">দায়িত্ব অনির্ধারিত</option>
                    {assignableAdmins.map((a) => (
                      <option key={a.email} value={a.email}>
                        {a.name || a.email}
                      </option>
                    ))}
                  </select>
                </div>

                {/* SLA Timings */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-[#47635A] dark:text-slate-400">
                  {(() => {
                    const createdMs = tsToMs(selectedTicket.createdAt);
                    const firstMs = tsToMs(selectedTicket.firstResponseAt);
                    const resMs = tsToMs(selectedTicket.resolvedAt);
                    const isOverdue =
                      (selectedTicket.status === 'open' || selectedTicket.status === 'in_progress') &&
                      createdMs > 0 &&
                      nowMs - createdMs > SLA_WARN_MS;
                    return (
                      <>
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>২৪ ঘণ্টার বেশি অপেক্ষায়</span>
                          </span>
                        )}
                        <span className="tabular-nums">
                          প্রথম উত্তর: {createdMs && firstMs ? formatDurationBn(firstMs - createdMs) : 'বাকি'}
                        </span>
                        <span className="tabular-nums">
                          সমাধান সময়: {createdMs && resMs ? formatDurationBn(resMs - createdMs) : 'চলমান'}
                        </span>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Conversation Body */}
              <div className="max-h-[430px] flex-1 space-y-3 overflow-y-auto bg-[#F8FBFA] p-4 dark:bg-[#07111A]">
                {/* Initial user message */}
                <div className="max-w-[92%] rounded-2xl rounded-tl-md border border-[#10231C]/10 bg-white p-3.5 text-xs shadow-sm sm:max-w-[82%] dark:border-white/10 dark:bg-[#0D1B27]">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold text-[#47635A] dark:text-slate-400">
                    <span>{selectedTicket.createdByName || 'ব্যবহারকারী'}</span>
                    <span>{formatShortDateTime(selectedTicket.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-wrap break-words leading-relaxed text-[#10231C] dark:text-slate-100">
                    {selectedTicket.message}
                  </p>
                  {selectedTicket.screenshotDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(selectedTicket.screenshotDataUrl || null)}
                      className="mt-2.5 block overflow-hidden rounded-xl border border-[#10231C]/10 dark:border-white/10"
                    >
                      <img
                        src={selectedTicket.screenshotDataUrl}
                        alt="সংযুক্ত স্ক্রিনশট"
                        className="max-h-48 w-auto object-contain"
                      />
                    </button>
                  )}
                </div>

                {/* Legacy adminReply fallback when messages subcollection is empty */}
                {!loadingMsgs && messages.length === 0 && selectedTicket.adminReply && (
                  <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-md border border-emerald-200 bg-emerald-50 p-3.5 text-xs sm:max-w-[82%] dark:border-emerald-500/30 dark:bg-emerald-500/15">
                    <div className="mb-1 text-[10.5px] font-bold text-[#065F46] dark:text-emerald-300">
                      পূর্ববর্তী অ্যাডমিন উত্তর
                    </div>
                    <p className="whitespace-pre-wrap break-words leading-relaxed text-[#072B22] dark:text-emerald-50">
                      {selectedTicket.adminReply}
                    </p>
                  </div>
                )}

                {loadingMsgs ? (
                  <div className="py-4 text-center text-xs text-[#47635A] dark:text-slate-400">
                    বার্তা লোড হচ্ছে…
                  </div>
                ) : (
                  messages.map((m) => {
                    const isAdminMsg = m.senderRole === 'admin';
                    if (m.internal) {
                      return (
                        <div
                          key={m.id}
                          className="ml-auto max-w-[92%] rounded-2xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs sm:max-w-[82%] dark:border-amber-500/35 dark:bg-amber-500/15"
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold text-amber-800 dark:text-amber-200">
                            <span className="inline-flex items-center gap-1">
                              <Lock className="h-3 w-3" /> অভ্যন্তরীণ নোট — শুধু অ্যাডমিন · {m.senderName}
                            </span>
                            <span>{formatShortDateTime(m.createdAt)}</span>
                          </div>
                          {m.body && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed text-amber-950 dark:text-amber-100">
                              {m.body}
                            </p>
                          )}
                          {m.screenshotDataUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(m.screenshotDataUrl || null)}
                              className="mt-2 block overflow-hidden rounded-xl border border-amber-300/60"
                            >
                              <img src={m.screenshotDataUrl} alt="নোটের ছবি" className="max-h-40 object-contain" />
                            </button>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={m.id}
                        className={`max-w-[92%] rounded-2xl border p-3.5 text-xs shadow-sm sm:max-w-[82%] ${
                          isAdminMsg
                            ? 'ml-auto rounded-tr-md border-emerald-200 bg-emerald-50/95 dark:border-emerald-500/30 dark:bg-emerald-500/15'
                            : 'rounded-tl-md border-[#10231C]/10 bg-white dark:border-white/10 dark:bg-[#0D1B27]'
                        }`}
                      >
                        <div
                          className={`mb-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold ${
                            isAdminMsg
                              ? 'text-[#065F46] dark:text-emerald-300'
                              : 'text-[#47635A] dark:text-slate-400'
                          }`}
                        >
                          <span>{m.senderName}</span>
                          <span>{formatShortDateTime(m.createdAt)}</span>
                        </div>
                        {m.body && (
                          <p className="whitespace-pre-wrap break-words leading-relaxed text-[#10231C] dark:text-slate-100">
                            {m.body}
                          </p>
                        )}
                        {m.screenshotDataUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(m.screenshotDataUrl || null)}
                            className="mt-2 block overflow-hidden rounded-xl border border-[#10231C]/10 dark:border-white/10"
                          >
                            <img src={m.screenshotDataUrl} alt="সংযুক্ত ছবি" className="max-h-44 object-contain" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply Composer */}
              <form
                onSubmit={handleSendReply}
                className={`space-y-2.5 border-t border-[#10231C]/8 p-3.5 dark:border-white/10 ${
                  isInternalNote ? 'bg-amber-50/60 dark:bg-amber-500/[0.06]' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#10231C] dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      disabled={readOnlyViewAs}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span className={isInternalNote ? 'text-amber-800 dark:text-amber-200' : ''}>
                      অভ্যন্তরীণ নোট (শুধু অ্যাডমিন)
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={readOnlyViewAs}
                      onClick={(e) => {
                        const btn = e.currentTarget;
                        setCannedPickerAnchor((prev) => (prev ? null : btn));
                      }}
                      aria-expanded={Boolean(cannedPickerAnchor)}
                      aria-haspopup="menu"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      <span>প্রস্তুত উত্তর</span>
                    </button>
                    <PortalActionMenu
                      open={Boolean(cannedPickerAnchor)}
                      anchorEl={cannedPickerAnchor}
                      onClose={() => setCannedPickerAnchor(null)}
                      align="right"
                      widthClass="w-64"
                      mobileTitle="প্রস্তুত উত্তর নির্বাচন"
                      ariaLabel="প্রস্তুত উত্তর নির্বাচন"
                    >
                      <div className="hidden items-center justify-between border-b border-[#10231C]/8 px-2.5 py-1.5 text-[11px] font-bold sm:flex dark:border-white/10">
                        <span>প্রস্তুত উত্তর নির্বাচন</span>
                        <button type="button" onClick={() => setCannedPickerAnchor(null)} aria-label="বন্ধ করুন">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {cannedReplies.length === 0 ? (
                        <div className="p-3 text-center text-[11px] text-[#47635A] dark:text-slate-400">
                          কোনো প্রস্তুত উত্তর নেই
                        </div>
                      ) : (
                        <div className="max-h-56 divide-y divide-[#10231C]/6 overflow-y-auto dark:divide-white/8">
                          {cannedReplies.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setReplyText((prev) => (prev ? `${prev}\n${c.body}` : c.body));
                                setCannedPickerAnchor(null);
                              }}
                              className="block w-full rounded-lg px-2.5 py-2 text-left text-[11px] hover:bg-emerald-50 dark:hover:bg-white/[0.06]"
                            >
                              <p className="font-bold text-[#10231C] dark:text-white">{c.title}</p>
                              <p className="truncate text-[#47635A] dark:text-slate-400">{c.body}</p>
                            </button>
                          ))}
                        </div>
                      )}
                    </PortalActionMenu>
                    <button
                      type="button"
                      disabled={readOnlyViewAs}
                      onClick={() => fileRef.current?.click()}
                      aria-label="ছবি সংযুক্ত করুন"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#10231C]/12 bg-white text-[#47635A] hover:bg-emerald-50 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-300"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAttachReplyImage}
                      className="hidden"
                    />
                  </div>
                </div>

                {replyAttachment && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-2.5 py-1.5 text-[11px] dark:border-white/10 dark:bg-white/[0.05]">
                    <ImageIcon className="h-3.5 w-3.5 text-[#059669]" />
                    <span>ছবি সংযুক্ত আছে</span>
                    <button
                      type="button"
                      onClick={() => setReplyAttachment('')}
                      aria-label="ছবি সরান"
                      className="text-rose-600 hover:text-rose-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <textarea
                  rows={3}
                  value={replyText}
                  disabled={readOnlyViewAs}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={isInternalNote ? 'শুধু অ্যাডমিনদের জন্য নোট লিখুন…' : 'ব্যবহারকারীকে উত্তর লিখুন…'}
                  className={`${ADMIN_INPUT_CLS} !min-h-[82px] py-2.5 !text-xs`}
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={sending || readOnlyViewAs || (!replyText.trim() && !replyAttachment)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50 ${
                      isInternalNote
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-[#059669] hover:bg-[#047857]'
                    }`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{sending ? 'পাঠানো হচ্ছে…' : isInternalNote ? 'নোট রাখুন' : 'উত্তর পাঠান'}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Canned Replies Manager Modal */}
      {cannedManageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#10231C]/12 bg-white shadow-2xl dark:border-white/12 dark:bg-[#0B1722]">
            <div className="flex items-center justify-between border-b border-[#10231C]/8 px-5 py-4 dark:border-white/10">
              <h2 className="text-base font-bold text-[#072B22] dark:text-white">প্রস্তুত উত্তর পরিচালনা</h2>
              <button
                type="button"
                onClick={() => setCannedManageOpen(false)}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto p-5">
              <form onSubmit={handleSaveCannedReply} className="space-y-2.5">
                <input
                  type="text"
                  value={cannedTitle}
                  onChange={(e) => setCannedTitle(e.target.value)}
                  placeholder="শিরোনাম (যেমন: পেমেন্ট যাচাই)"
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
                <textarea
                  rows={3}
                  value={cannedBody}
                  onChange={(e) => setCannedBody(e.target.value)}
                  placeholder="উত্তরের বিবরণ লিখুন"
                  className={`${ADMIN_INPUT_CLS} !min-h-[80px] py-2.5 !text-xs`}
                />
                <button
                  type="submit"
                  disabled={cannedBusy || readOnlyViewAs}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>যোগ করুন</span>
                </button>
              </form>

              <div className="space-y-2">
                {cannedReplies.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#47635A] dark:text-slate-400">
                    এখনো কোনো প্রস্তুত উত্তর সংরক্ষিত নেই
                  </p>
                ) : (
                  cannedReplies.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] p-3 text-xs dark:border-white/10 dark:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#10231C] dark:text-white">{c.title}</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[#47635A] dark:text-slate-300">
                          {c.body}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={readOnlyViewAs}
                        onClick={() => setDeleteCannedTarget(c)}
                        aria-label="মুছে ফেলুন"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-300 dark:hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Canned Reply Confirmation */}
      <AdminConfirmModal
        open={Boolean(deleteCannedTarget)}
        title="প্রস্তুত উত্তর মুছে ফেলবেন?"
        message={deleteCannedTarget ? `"${deleteCannedTarget.title}" স্থায়ীভাবে মুছে যাবে।` : ''}
        confirmText="মুছে ফেলুন"
        tone="danger"
        onCancel={() => setDeleteCannedTarget(null)}
        onConfirm={() => void handleDeleteCanned()}
      />

      {/* Lightbox for attached screenshots */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="বন্ধ করুন"
              className="absolute -right-2 -top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxUrl}
              alt="সংযুক্ত স্ক্রিনশট"
              className="max-h-[85vh] max-w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
