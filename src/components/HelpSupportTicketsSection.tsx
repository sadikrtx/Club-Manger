import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ChevronDown,
  Image as ImageIcon,
  Mail,
  MessageSquarePlus,
  Paperclip,
  Phone,
  Send,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { usePlatform } from '../context/PlatformContext';
import { formatTimeBnEn } from '../lib/datetime';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import type {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketMessage,
  SupportTicketStatus,
} from '../types/features2';

const STATUS_META: Record<SupportTicketStatus, { label: string; cls: string }> = {
  open: {
    label: 'খোলা',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  },
  in_progress: {
    label: 'প্রক্রিয়াধীন',
    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  },
  resolved: {
    label: 'সমাধান',
    cls: 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200',
  },
  closed: {
    label: 'বন্ধ',
    cls: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300',
  },
};

const CATEGORY_OPTIONS: Array<{ value: SupportTicketCategory; label: string }> = [
  { value: 'technical', label: 'প্রযুক্তিগত সমস্যা' },
  { value: 'account', label: 'অ্যাকাউন্ট সহায়তা' },
  { value: 'billing', label: 'বিলিং ও পেমেন্ট' },
  { value: 'feature', label: 'ফিচার অনুরোধ' },
  { value: 'other', label: 'অন্যান্য' },
];

function tsToMs(ts?: Timestamp | null): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  const s = (ts as { seconds?: number }).seconds;
  return typeof s === 'number' ? s * 1000 : 0;
}

function formatDateTimeShort(ts?: Timestamp | null): string {
  const ms = tsToMs(ts);
  if (!ms) return 'এইমাত্র';
  const d = new Date(ms);
  const months = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
  return `${toBanglaDigits(d.getDate())} ${months[d.getMonth()]} · ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

function TicketThread({
  ticket,
  uid,
  senderName,
  onToast,
}: {
  ticket: SupportTicket;
  uid: string;
  senderName: string;
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'supportTickets', ticket.id, 'messages'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketMessage, 'id'>) }))
          .filter((m) => !m.internal)
          .sort((a, b) => tsToMs(a.createdAt) - tsToMs(b.createdAt));
        setMessages(list);
      },
      () => {},
    );
    return unsub;
  }, [ticket.id]);

  // Clear unreadByUser flag once expanded
  useEffect(() => {
    if (!ticket.unreadByUser || ticket.status === 'closed') return;
    void updateDoc(doc(db, 'supportTickets', ticket.id), {
      unreadByUser: false,
      status: 'open',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [ticket.id, ticket.unreadByUser, ticket.status]);

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    const body = replyText.trim().slice(0, 2000);
    if (!body) return;
    setSending(true);
    try {
      const msgRef = doc(collection(db, 'supportTickets', ticket.id, 'messages'));
      await setDoc(msgRef, {
        id: msgRef.id,
        ticketId: ticket.id,
        senderUid: uid,
        senderName: senderName.slice(0, 100),
        senderRole: 'user',
        body,
        internal: false,
        createdAt: serverTimestamp(),
      });
      if (ticket.status !== 'closed') {
        await updateDoc(doc(db, 'supportTickets', ticket.id), {
          status: 'open',
          lastMessagePreview: body.slice(0, 160),
          lastMessageAt: serverTimestamp(),
          unreadByAdmin: true,
          unreadByUser: false,
          updatedAt: serverTimestamp(),
        });
      }
      setReplyText('');
      onToast('success', 'বার্তা পাঠানো হয়েছে।');
    } catch {
      onToast('error', 'বার্তা পাঠানো যায়নি।');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-[#10231C]/8 bg-[#F8FAF9] p-4 dark:border-emerald-200/10 dark:bg-white/[0.03]">
      <div className="rounded-xl border border-[#10231C]/10 bg-white p-3 text-xs dark:border-white/10 dark:bg-[#0B1722]">
        <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#47635A] dark:text-slate-400">
          <span>আপনি</span>
          <span>{formatDateTimeShort(ticket.createdAt)}</span>
        </div>
        <p className="whitespace-pre-wrap break-words leading-relaxed text-[#10231C] dark:text-slate-100">
          {ticket.message}
        </p>
        {ticket.screenshotDataUrl && (
          <img
            src={ticket.screenshotDataUrl}
            alt="সংযুক্ত স্ক্রিনশট"
            className="mt-2 max-h-40 rounded-lg border border-[#10231C]/10 object-contain"
          />
        )}
      </div>

      {messages.length === 0 && ticket.adminReply && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/15">
          <div className="mb-1 text-[10.5px] font-bold text-[#065F46] dark:text-emerald-300">
            সাপোর্ট টিম
          </div>
          <p className="whitespace-pre-wrap break-words leading-relaxed text-[#072B22] dark:text-emerald-50">
            {ticket.adminReply}
          </p>
        </div>
      )}

      {messages.map((m) => (
        <div
          key={m.id}
          className={`rounded-xl border p-3 text-xs ${
            m.senderRole === 'admin'
              ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/15'
              : 'border-[#10231C]/10 bg-white dark:border-white/10 dark:bg-[#0B1722]'
          }`}
        >
          <div
            className={`mb-1 flex items-center justify-between gap-2 text-[10.5px] font-bold ${
              m.senderRole === 'admin'
                ? 'text-[#065F46] dark:text-emerald-300'
                : 'text-[#47635A] dark:text-slate-400'
            }`}
          >
            <span>{m.senderRole === 'admin' ? 'সাপোর্ট টিম' : 'আপনি'}</span>
            <span>{formatDateTimeShort(m.createdAt)}</span>
          </div>
          <p className="whitespace-pre-wrap break-words leading-relaxed text-[#10231C] dark:text-slate-100">
            {m.body}
          </p>
          {m.screenshotDataUrl && (
            <img
              src={m.screenshotDataUrl}
              alt="সংযুক্ত ছবি"
              className="mt-2 max-h-40 rounded-lg border border-[#10231C]/10 object-contain"
            />
          )}
        </div>
      ))}

      {ticket.status !== 'closed' && (
        <form onSubmit={handleSendReply} className="flex items-end gap-2 pt-1">
          <textarea
            rows={2}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="আরও কিছু জানাতে লিখুন…"
            className="min-h-[42px] flex-1 rounded-xl border border-[#10231C]/12 bg-white px-3 py-2 text-xs text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none dark:border-white/15 dark:bg-[#0B1722] dark:text-white"
          />
          <button
            type="submit"
            disabled={sending || !replyText.trim()}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>পাঠান</span>
          </button>
        </form>
      )}
    </div>
  );
}

export function HelpSupportTicketsSection() {
  const { firebaseUser, profile, clubProfile } = useAuth();
  const { isDemo } = useDemoMode();
  const { platformSettings, activeClub, activeClubId } = usePlatform();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicketCategory>('technical');
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  useEffect(() => {
    if (!firebaseUser || isDemo) {
      setTickets([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'supportTickets'), where('createdBy', '==', firebaseUser.uid), limit(25)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
          .sort((a, b) => tsToMs(b.updatedAt || b.createdAt) - tsToMs(a.updatedAt || a.createdAt));
        setTickets(list);
      },
      () => {},
    );
    return unsub;
  }, [firebaseUser, isDemo]);

  const handleAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 180000, 900);
      setScreenshot(dataUrl);
    } catch {
      showToast('error', 'ছবি সংযুক্ত করা যায়নি।');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || isDemo) {
      showToast('error', 'টিকিট পাঠাতে আসল অ্যাকাউন্ট দিয়ে লগইন করুন।');
      return;
    }
    const cleanSubject = subject.trim().slice(0, 160);
    const cleanMessage = message.trim().slice(0, 2000);
    if (!cleanSubject || !cleanMessage) {
      showToast('error', 'বিষয় এবং বিস্তারিত বার্তা লিখুন।');
      return;
    }
    setSubmitting(true);
    try {
      const ref = doc(collection(db, 'supportTickets'));
      const clubId = activeClub?.id || activeClubId || '';
      const clubNameBn = activeClub?.nameBn || clubProfile?.nameBn || '';
      const senderName = (profile?.name || firebaseUser.displayName || 'ব্যবহারকারী').slice(0, 100);
      await setDoc(ref, {
        id: ref.id,
        clubId,
        clubNameBn,
        subject: cleanSubject,
        message: cleanMessage,
        category,
        status: 'open',
        priority: 'normal',
        adminReply: '',
        ...(screenshot ? { screenshotDataUrl: screenshot } : {}),
        lastMessagePreview: cleanMessage.slice(0, 160),
        lastMessageAt: serverTimestamp(),
        unreadByAdmin: true,
        unreadByUser: false,
        createdBy: firebaseUser.uid,
        createdByName: senderName,
        ...(firebaseUser.email ? { createdByEmail: firebaseUser.email.slice(0, 128) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubject('');
      setMessage('');
      setScreenshot('');
      setExpandedId(ref.id);
      showToast('success', 'সাপোর্ট অনুরোধ পাঠানো হয়েছে।');
    } catch {
      showToast('error', 'অনুরোধ পাঠানো যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const hasSupportContact = Boolean(
    platformSettings.supportEmail || platformSettings.supportWhatsapp || platformSettings.supportMobile,
  );

  return (
    <section className="list-card overflow-hidden rounded-[20px]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#10231C] dark:text-white">
          <MessageSquarePlus className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
          <span>সাপোর্ট ও যোগাযোগ</span>
        </h2>
        {hasSupportContact && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#47635A] dark:text-emerald-200/80">
            {platformSettings.supportEmail && (
              <a href={`mailto:${platformSettings.supportEmail}`} className="inline-flex items-center gap-1 hover:underline">
                <Mail className="h-3.5 w-3.5" />
                <span>{platformSettings.supportEmail}</span>
              </a>
            )}
            {platformSettings.supportMobile && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="h-3.5 w-3.5" />
                <span>{platformSettings.supportMobile}</span>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="space-y-4 border-t border-[#10231C]/8 p-4 sm:p-5 dark:border-emerald-200/10">
        {toast && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200'
            }`}
          >
            {toast.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_180px]">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="বিষয় লিখুন"
              className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-xs text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-200/15 dark:bg-white/5 dark:text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
              aria-label="সমস্যার ধরন"
              className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#10231C] focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-200/15 dark:bg-white/5 dark:text-white"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="আপনার সমস্যা বা প্রশ্ন বিস্তারিত লিখুন…"
            className="w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] px-3 py-2.5 text-xs text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-200/15 dark:bg-white/5 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#47635A] hover:bg-emerald-50 dark:border-white/15 dark:bg-white/5 dark:text-emerald-100"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span>স্ক্রিনশট</span>
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleAttach} className="hidden" />
              {screenshot && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                  <ImageIcon className="h-3 w-3" /> যুক্ত হয়েছে
                  <button type="button" onClick={() => setScreenshot('')} aria-label="ছবি সরান">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={submitting || !subject.trim() || !message.trim() || !firebaseUser || isDemo}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? 'পাঠানো হচ্ছে…' : 'অনুরোধ পাঠান'}</span>
            </button>
          </div>
        </form>

        {/* User's own tickets */}
        {tickets.length > 0 && (
          <div className="space-y-2 pt-2">
            <h3 className="text-xs font-bold text-[#47635A] dark:text-emerald-200/80">
              আমার সাপোর্ট অনুরোধ ({toBanglaDigits(tickets.length)})
            </h3>
            <div className="divide-y divide-[#10231C]/8 overflow-hidden rounded-2xl border border-[#10231C]/10 dark:divide-white/10 dark:border-white/10">
              {tickets.map((t) => {
                const isOpen = expandedId === t.id;
                return (
                  <div key={t.id}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : t.id)}
                      className="flex min-h-[50px] w-full items-center justify-between gap-2 bg-white px-3.5 py-2.5 text-left hover:bg-[#ECFDF5]/40 dark:bg-transparent dark:hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                          {t.unreadByUser && <span className="h-2 w-2 shrink-0 rounded-full bg-[#059669]" />}
                          <span className="truncate">{t.subject}</span>
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-[#47635A] dark:text-slate-400">
                          {formatDateTimeShort(t.updatedAt || t.createdAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_META[t.status].cls}`}>
                          {STATUS_META[t.status].label}
                        </span>
                        <ChevronDown className={`h-4 w-4 text-[#47635A] transition ${isOpen ? 'rotate-180' : ''}`} />
                      </div>
                    </button>
                    {isOpen && firebaseUser && (
                      <TicketThread
                        ticket={t}
                        uid={firebaseUser.uid}
                        senderName={profile?.name || firebaseUser.displayName || 'ব্যবহারকারী'}
                        onToast={showToast}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
