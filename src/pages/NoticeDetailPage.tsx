import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  Eye,
  EyeOff,
  Megaphone,
  MessageSquareText,
  Pencil,
  Pin,
} from 'lucide-react';
import { SkeletonCards } from '../components/SkeletonCards';
import { BottomSheet } from '../components/BottomSheet';
import { NoticeFormSheet } from '../components/NoticeFormSheet';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useSms } from '../context/SmsContext';
import { SmsRecipientGroup, SmsTemplateKey } from '../types/sms';
import {
  buildNoticeShareText,
  formatDateShortBnEn,
  formatTimestampBnEn,
  isNoticeExpired,
} from '../lib/datetime';
import { getSaveErrorMessage } from '../lib/errors';
import { ROLE_META } from '../lib/roles';
import { AccountStatus, MemberStatus } from '../types/club';
import {
  AUDIENCE_LABEL,
  AudienceScope,
  NOTICE_CATEGORY_META,
  NoticeCategory,
  NoticeStatus,
} from '../types/noticeMeeting';

interface NoticeDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

export function NoticeDetailPage({ onToast }: NoticeDetailPageProps) {
  const { noticeId } = useParams<{ noticeId: string }>();
  const navigate = useNavigate();
  const { firebaseUser, allUsers } = useAuth();
  const { members } = useMembers();
  const {
    notices,
    photoMap,
    readsByNotice,
    loading,
    canManage,
    isPresident,
    markNoticeRead,
    archiveNotice,
  } = useNoticeMeeting();
  const { applyQuickSend } = useSms();

  const [editOpen, setEditOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSeenPanel, setShowSeenPanel] = useState(false);

  const notice = useMemo(
    () => notices.find((n) => n.id === noticeId) || null,
    [notices, noticeId],
  );

  // Auto-mark notice as read when opened
  useEffect(() => {
    if (notice && notice.status === NoticeStatus.ACTIVE && !isNoticeExpired(notice)) {
      void markNoticeRead(notice);
    }
  }, [notice, markNoticeRead]);

  const readers = useMemo(
    () => (notice ? readsByNotice[notice.id] || [] : []),
    [notice, readsByNotice],
  );

  // Seen vs Not-seen list for managers (president uses approved accounts; general secretary compares against active members)
  const notSeenNames = useMemo(() => {
    if (!canManage || !notice) return [];
    if (isPresident && allUsers.length > 0) {
      const seenUids = new Set(readers.map((r) => r.uid));
      return allUsers
        .filter((u) => {
          if (u.status !== AccountStatus.APPROVED) return false;
          if (notice.audience === AudienceScope.COMMITTEE && u.role === 'member') {
            return false;
          }
          return !seenUids.has(u.uid);
        })
        .map((u) => ({
          key: u.uid,
          name: u.name,
          roleLabel: u.role ? ROLE_META[u.role as keyof typeof ROLE_META]?.label || '' : '',
        }));
    }

    const seenNames = new Set(readers.map((r) => r.userName.trim().toLowerCase()));
    return members
      .filter((m) => {
        if (m.status !== MemberStatus.ACTIVE) return false;
        if (notice.audience === AudienceScope.COMMITTEE && m.role === 'member') {
          return false;
        }
        return !seenNames.has(m.name.trim().toLowerCase());
      })
      .map((m) => ({
        key: m.id,
        name: m.name,
        roleLabel: ROLE_META[m.role]?.label || '',
      }));
  }, [canManage, isPresident, allUsers, members, notice, readers]);

  if (loading && !notice) {
    return <SkeletonCards count={3} />;
  }

  if (!notice) {
    return (
      <div className="space-y-4">
        <Link
          to="/notices"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>নোটিশ বোর্ডে ফিরুন</span>
        </Link>

        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Megaphone className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-[#10231C]">
            নোটিশ পাওয়া যায়নি
          </h1>
          <p className="mt-1 text-sm text-[#47635A]">
            নোটিশটি হয়তো আর্কাইভে আছে অথবা আপনার দেখার অনুমতি নেই।
          </p>
        </div>
      </div>
    );
  }

  const catMeta =
    NOTICE_CATEGORY_META[notice.category] ||
    NOTICE_CATEGORY_META[NoticeCategory.GENERAL];
  const isJanaza = notice.category === NoticeCategory.JANAZA;
  const photoUrl = notice.hasPhoto ? photoMap[notice.id] : null;
  const isArchived = notice.status === NoticeStatus.ARCHIVED;
  const expired = isNoticeExpired(notice);
  const canEditThisNotice =
    canManage && (isPresident || notice.authorUid === firebaseUser?.uid);
  const authorRoleLabel = ROLE_META[notice.authorRole]?.label || '';

  const handleCopy = async () => {
    try {
      await copyToClipboard(buildNoticeShareText(notice));
      setCopied(true);
      onToast('success', 'নোটিশের লেখা কপি হয়েছে।');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onToast('error', 'লেখা কপি করা যায়নি।');
    }
  };

  const handleArchive = async () => {
    setArchiveBusy(true);
    try {
      await archiveNotice(notice);
      setArchiveConfirmOpen(false);
      onToast('success', 'নোটিশটি আর্কাইভে সরানো হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setArchiveBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/notices"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>নোটিশ বোর্ড</span>
        </Link>

        <div className="flex items-center gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(buildNoticeShareText(notice))}`}
            target="_blank"
            rel="noreferrer"
            className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-[#059669] px-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#047857]"
          >
            <span>WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 text-sm font-bold text-amber-900 shadow-sm hover:bg-amber-100"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'কপি হয়েছে' : 'কপি'}</span>
          </button>
        </div>
      </div>

      {/* Main Notice Card */}
      <article
        className={`glass-surface overflow-hidden rounded-[24px] p-5 sm:p-6 ${
          notice.pinned && !isJanaza
            ? 'ring-1 ring-amber-300/80'
            : isJanaza
              ? 'bg-white/95 border border-slate-200'
              : ''
        }`}
      >
        {/* Badges */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${catMeta.badgeBg} ${catMeta.badgeText}`}
          >
            {catMeta.label}
          </span>

          {notice.pinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <Pin className="h-3.5 w-3.5" />
              <span>গুরুত্বপূর্ণ</span>
            </span>
          )}

          <span className="rounded-full bg-[#10231C]/6 px-3 py-1 text-xs font-semibold text-[#47635A]">
            {AUDIENCE_LABEL[notice.audience]}
          </span>

          {(isArchived || expired) && (
            <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700">
              {isArchived ? 'আর্কাইভড' : 'মেয়াদোত্তীর্ণ'}
            </span>
          )}
        </div>

        <h1 className="mt-3 break-words text-2xl font-bold leading-snug text-[#10231C]">
          {notice.title}
        </h1>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#47635A]">
          <span className="font-bold text-[#10231C]">{notice.authorName}</span>
          {authorRoleLabel && <span>({authorRoleLabel})</span>}
          {notice.createdAt && (
            <span className="tabular-nums">· {formatTimestampBnEn(notice.createdAt)}</span>
          )}
        </div>

        {notice.editedAt && (
          <p className="mt-1 text-xs font-medium tabular-nums text-amber-800">
            সম্পাদিত · {formatTimestampBnEn(notice.editedAt)}
            {notice.editedByName ? ` (${notice.editedByName})` : ''}
          </p>
        )}

        {/* Respectful plain Janaza details */}
        {isJanaza && (notice.deceasedName || notice.janazaTime || notice.janazaPlace) && (
          <div className="mt-4 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900">
            {notice.deceasedName && (
              <p>
                <span className="font-bold">মৃত ব্যক্তির নাম:</span> {notice.deceasedName}
              </p>
            )}
            {notice.janazaTime && (
              <p>
                <span className="font-bold">জানাজার সময়:</span> {notice.janazaTime}
              </p>
            )}
            {notice.janazaPlace && (
              <p>
                <span className="font-bold">জানাজার স্থান:</span> {notice.janazaPlace}
              </p>
            )}
          </div>
        )}

        {/* Body */}
        <p className="mt-4 whitespace-pre-wrap break-words text-base leading-relaxed text-[#10231C]">
          {notice.body}
        </p>

        {/* Photo */}
        {photoUrl && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
            <img
              src={photoUrl}
              alt={notice.title}
              className="max-h-[420px] w-full object-contain"
            />
          </div>
        )}

        {notice.expiryDate && (
          <p className="mt-4 text-xs font-semibold tabular-nums text-[#47635A]">
            মেয়াদ শেষের তারিখ: {formatDateShortBnEn(notice.expiryDate)}
          </p>
        )}

        {/* Link to Meeting if this notice was auto-created from a meeting */}
        {notice.linkedMeetingId && (
          <Link
            to={`/meetings/${notice.linkedMeetingId}`}
            className="tap-scale mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-600 px-4 text-sm font-bold text-white shadow-sm hover:from-emerald-700 hover:to-emerald-700"
          >
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span>সভার বিস্তারিত, RSVP ও সিদ্ধান্ত দেখুন</span>
          </Link>
        )}

        {/* Manager Actions */}
        {canManage && (
          <div className="mt-5 flex flex-wrap gap-2.5 border-t border-[#10231C]/10 pt-4">
            {!isArchived && (
              <button
                type="button"
                onClick={() => {
                  const shortBody = notice.body.replace(/\s+/g, ' ').trim();
                  const snippet =
                    shortBody.length > 140 ? `${shortBody.slice(0, 140)}…` : shortBody;
                  applyQuickSend({
                    group:
                      notice.audience === AudienceScope.COMMITTEE
                        ? SmsRecipientGroup.COMMITTEE
                        : SmsRecipientGroup.ALL_MEMBERS,
                    templateKey: SmsTemplateKey.URGENT,
                    message: `${notice.title}: ${snippet}`,
                    contextLabel: `নোটিশ: ${notice.title}`,
                  });
                  navigate('/sms');
                }}
                className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <MessageSquareText className="h-4 w-4" />
                <span>SMS-এও পাঠান</span>
              </button>
            )}

            {canEditThisNotice && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-white px-4 text-sm font-bold text-amber-800 hover:bg-amber-50"
              >
                <Pencil className="h-4 w-4" />
                <span>সম্পাদনা</span>
              </button>
            )}

            {!isArchived && (
              <button
                type="button"
                onClick={() => setArchiveConfirmOpen(true)}
                className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-100 px-4 text-sm font-bold text-slate-800 hover:bg-slate-200"
              >
                <Archive className="h-4 w-4" />
                <span>আর্কাইভে পাঠান</span>
              </button>
            )}
          </div>
        )}
      </article>

      {/* Read Count & Manager Seen/Unseen List */}
      <section className="list-card rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-bold text-[#10231C]">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <Eye className="h-5 w-5" />
            </div>
            <span className="tabular-nums">দেখেছেন: {readers.length} জন</span>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setShowSeenPanel((v) => !v)}
              className="tap-scale min-h-[44px] rounded-xl bg-amber-50 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              {showSeenPanel ? 'লুকান' : 'তালিকা দেখুন'}
            </button>
          )}
        </div>

        {canManage && showSeenPanel && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#10231C]/8 pt-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                <Eye className="h-4 w-4" />
                <span className="tabular-nums">দেখেছেন ({readers.length})</span>
              </p>
              {readers.length === 0 ? (
                <p className="mt-2 text-xs text-[#47635A]">এখনো কেউ দেখেননি।</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {readers.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-2 text-xs text-[#10231C]"
                    >
                      <span className="font-semibold break-words">{r.userName}</span>
                      <span className="shrink-0 text-[#47635A]">
                        {ROLE_META[r.userRole]?.label || ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <EyeOff className="h-4 w-4" />
                <span className="tabular-nums">এখনো দেখেননি ({notSeenNames.length})</span>
              </p>
              {notSeenNames.length === 0 ? (
                <p className="mt-2 text-xs text-[#47635A]">সবাই নোটিশটি দেখেছেন।</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {notSeenNames.map((person) => (
                    <li
                      key={person.key}
                      className="flex items-center justify-between gap-2 text-xs text-[#10231C]"
                    >
                      <span className="font-medium break-words">{person.name}</span>
                      <span className="shrink-0 text-[#47635A]">{person.roleLabel}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Edit Notice Sheet */}
      {canEditThisNotice && (
        <NoticeFormSheet
          open={editOpen}
          onClose={() => setEditOpen(false)}
          editingNotice={notice}
          initialPhotoUrl={photoUrl}
          onSaved={(msg) => onToast('success', msg)}
        />
      )}

      {/* Archive Confirmation */}
      <BottomSheet
        open={archiveConfirmOpen}
        onClose={() => {
          if (!archiveBusy) setArchiveConfirmOpen(false);
        }}
        title="নোটিশ আর্কাইভে পাঠাবেন?"
        subtitle="আর্কাইভে পাঠালে সাধারণ সদস্যরা আর এই নোটিশটি দেখতে পাবেন না। সভাপতি ও সাধারণ সম্পাদক আর্কাইভ থেকে পরে দেখতে পারবেন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setArchiveConfirmOpen(false)}
              disabled={archiveBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => void handleArchive()}
              disabled={archiveBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-slate-800 px-4 text-base font-bold text-white shadow-sm hover:bg-slate-900 disabled:opacity-60"
            >
              {archiveBusy ? 'সরানো হচ্ছে…' : 'হ্যাঁ, আর্কাইভ করুন'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#47635A]">
          কোনো তথ্য স্থায়ীভাবে মুছে ফেলা হবে না।
        </p>
      </BottomSheet>
    </div>
  );
}
