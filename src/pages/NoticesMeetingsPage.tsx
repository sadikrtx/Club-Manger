import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  Image as ImageIcon,
  MapPin,
  Megaphone,
  Pin,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { MeetingFormSheet } from '../components/MeetingFormSheet';
import { NoticeFormSheet } from '../components/NoticeFormSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import {
  type NoticeFilter,
  useNoticeMeeting,
} from '../context/NoticeMeetingContext';
import {
  formatDateShortBnEn,
  formatMeetingDateTimeBnEn,
  formatTimestampBnEn,
  getMeetingPhase,
  isNoticeExpired,
} from '../lib/datetime';
import { ROLE_META } from '../lib/roles';
import {
  AUDIENCE_LABEL,
  AudienceScope,
  MEETING_PHASE_META,
  NOTICE_CATEGORY_META,
  NoticeCategory,
  NoticeStatus,
  RsvpChoice,
} from '../types/noticeMeeting';

interface NoticesMeetingsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

const FILTER_CHIPS: Array<{ value: NoticeFilter; label: string }> = [
  { value: 'all', label: 'সব' },
  { value: 'urgent', label: 'জরুরি' },
  { value: 'meeting', label: 'সভা' },
  { value: 'janaza', label: 'মৃত্যু/জানাজা' },
];

export function NoticesMeetingsPage({ onToast }: NoticesMeetingsPageProps) {
  const navigate = useNavigate();
  const {
    activeNotices,
    archivedNotices,
    photoMap,
    readsByNotice,
    readNoticeIds,
    meetings,
    rsvpsByMeeting,
    pendingDecisions,
    unreadNoticeCount,
    loading,
    canManage,
    segment,
    searchQuery,
    noticeFilter,
    showArchive,
    setSegment,
    setSearchQuery,
    setNoticeFilter,
    setShowArchive,
  } = useNoticeMeeting();

  const [searchParams, setSearchParams] = useSearchParams();
  const [noticeSheetOpen, setNoticeSheetOpen] = useState(false);
  const [meetingSheetOpen, setMeetingSheetOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('add') === '1' && canManage) {
      setNoticeSheetOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canManage]);

  const visibleNotices = useMemo(() => {
    const base = canManage && showArchive ? archivedNotices : activeNotices;
    const q = searchQuery.trim().toLowerCase();
    return base.filter((n) => {
      if (noticeFilter !== 'all' && n.category !== noticeFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.authorName.toLowerCase().includes(q) ||
        (n.deceasedName && n.deceasedName.toLowerCase().includes(q))
      );
    });
  }, [canManage, showArchive, archivedNotices, activeNotices, noticeFilter, searchQuery]);

  const visibleMeetings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.place.toLowerCase().includes(q) ||
        m.agenda.toLowerCase().includes(q),
    );
  }, [meetings, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Header Card (amber accent) */}
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
              <Megaphone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-snug text-[#10231C]">
                নোটিশ ও সভা
              </h1>
              <p className="text-sm text-[#47635A]">
                ক্লাবের ঘোষণা, সভার সময়সূচি ও সিদ্ধান্ত
              </p>
            </div>
          </div>

          {unreadNoticeCount > 0 && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[#059669] px-3 py-1 text-xs font-bold tabular-nums text-white shadow-sm">
              {unreadNoticeCount}টি অপঠিত
            </span>
          )}
        </div>

        {/* Segment switcher */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#065F46]/8 p-1">
          <button
            type="button"
            onClick={() => setSegment('notices')}
            className={`tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
              segment === 'notices'
                ? 'bg-white text-[#065F46] shadow-sm'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <Megaphone className="h-4 w-4 shrink-0" />
            <span>নোটিশ</span>
            {unreadNoticeCount > 0 && (
              <span className="min-w-[20px] rounded-full bg-[#059669] px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums text-white">
                {unreadNoticeCount > 99 ? '99+' : unreadNoticeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSegment('meetings')}
            className={`tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${
              segment === 'meetings'
                ? 'bg-white text-[#065F46] shadow-sm'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span>সভা</span>
            <span className="text-xs font-semibold tabular-nums text-[#47635A]">
              ({meetings.length})
            </span>
          </button>
        </div>

        {/* Quick Actions Row */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link
            to="/notices/decisions"
            className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#059669]/25 bg-emerald-50/90 px-3 text-sm font-bold text-[#065F46] hover:bg-emerald-100"
          >
            <ClipboardList className="h-4 w-4 shrink-0 text-[#059669]" />
            <span className="whitespace-nowrap">বাকি সিদ্ধান্ত</span>
            {pendingDecisions.length > 0 && (
              <span className="min-w-[22px] rounded-full bg-[#059669] px-1.5 py-0.5 text-center text-[11px] font-bold leading-none tabular-nums text-white">
                {pendingDecisions.length}
              </span>
            )}
          </Link>

          {canManage && segment === 'notices' && (
            <button
              type="button"
              onClick={() => setNoticeSheetOpen(true)}
              className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">নতুন নোটিশ</span>
            </button>
          )}

          {canManage && segment === 'meetings' && (
            <button
              type="button"
              onClick={() => setMeetingSheetOpen(true)}
              className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">নতুন সভা</span>
            </button>
          )}
        </div>
      </section>

      {/* Search Bar */}
      <div className="list-card relative rounded-[20px] p-2">
        <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#47635A]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            segment === 'notices'
              ? 'যেমন: নোটিশের শিরোনাম বা বিষয় খুঁজুন'
              : 'যেমন: সভার নাম বা স্থান খুঁজুন'
          }
          className="w-full min-h-[48px] rounded-xl bg-transparent pl-10 pr-10 text-base text-[#10231C] placeholder:text-[#47635A]/70 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="খোঁজ মুছুন"
            className="tap-scale absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#47635A] hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Notices Segment */}
      {segment === 'notices' && (
        <section className="space-y-3">
          {/* Category Filter Chips + Archive Toggle for Managers */}
          <div className="flex flex-wrap items-center gap-2">
            {FILTER_CHIPS.map((chip) => {
              const selected = noticeFilter === chip.value;
              const catMeta =
                chip.value !== 'all'
                  ? NOTICE_CATEGORY_META[chip.value as NoticeCategory]
                  : null;
              return (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setNoticeFilter(chip.value)}
                  className={`tap-scale min-h-[48px] whitespace-nowrap rounded-full px-3.5 text-sm font-bold transition-colors ${
                    selected
                      ? catMeta
                        ? `${catMeta.chipActiveBg} ${catMeta.chipActiveText} shadow-sm`
                        : 'bg-[#059669] text-white shadow-sm'
                      : 'border border-white bg-white/80 text-[#47635A] hover:bg-white'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}

            {canManage && (
              <button
                type="button"
                onClick={() => setShowArchive(!showArchive)}
                className={`tap-scale ml-auto inline-flex min-h-[48px] items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors ${
                  showArchive
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'border border-white bg-white/80 text-[#47635A] hover:bg-white'
                }`}
              >
                <Archive className="h-3.5 w-3.5" />
                <span>আর্কাইভ ({archivedNotices.length})</span>
              </button>
            )}
          </div>

          {loading ? (
            <SkeletonCards count={4} />
          ) : visibleNotices.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                {showArchive ? <Archive className="h-7 w-7" /> : <Megaphone className="h-7 w-7" />}
              </div>
              <h2 className="mt-3 text-lg font-bold text-[#10231C]">
                {showArchive ? 'আর্কাইভে কোনো নোটিশ নেই' : 'কোনো নোটিশ পাওয়া যায়নি'}
              </h2>
              <p className="mt-1 text-sm text-[#47635A]">
                {searchQuery || noticeFilter !== 'all'
                  ? 'ফিল্টার বা খোঁজার লেখা বদলে আবার চেষ্টা করুন।'
                  : canManage
                    ? 'ক্লাবের সদস্যদের জানাতে প্রথম নোটিশ প্রকাশ করুন।'
                    : 'নতুন কোনো নোটিশ প্রকাশিত হলে এখানে দেখা যাবে।'}
              </p>
              {canManage && !showArchive && !searchQuery && noticeFilter === 'all' && (
                <button
                  type="button"
                  onClick={() => setNoticeSheetOpen(true)}
                  className="tap-scale mt-4 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন নোটিশ প্রকাশ করুন</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {visibleNotices.map((notice) => {
                const catMeta =
                  NOTICE_CATEGORY_META[notice.category] ||
                  NOTICE_CATEGORY_META[NoticeCategory.GENERAL];
                const isJanaza = notice.category === NoticeCategory.JANAZA;
                const isRead = readNoticeIds.has(notice.id);
                const readCount = (readsByNotice[notice.id] || []).length;
                const roleLabel = ROLE_META[notice.authorRole]?.label || '';
                const hasPhoto = Boolean(notice.hasPhoto && photoMap[notice.id]);
                const expired = isNoticeExpired(notice);
                const isArchived = notice.status === NoticeStatus.ARCHIVED;

                return (
                  <Link
                    key={notice.id}
                    to={`/notices/${notice.id}`}
                    className={`list-card card-hover tap-scale flex h-full flex-col overflow-hidden rounded-[22px] p-4 transition-colors hover:bg-white ${
                      notice.pinned && !isJanaza
                        ? 'ring-1 ring-amber-300/80'
                        : isJanaza
                          ? 'border border-slate-200 bg-white/95'
                          : ''
                    }`}
                  >
                    {/* Badges row */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${catMeta.badgeBg} ${catMeta.badgeText}`}
                      >
                        {catMeta.label}
                      </span>

                      {notice.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          <Pin className="h-3 w-3" />
                          <span>গুরুত্বপূর্ণ</span>
                        </span>
                      )}

                      {notice.audience === AudienceScope.COMMITTEE && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          {AUDIENCE_LABEL[AudienceScope.COMMITTEE]}
                        </span>
                      )}

                      {(isArchived || expired) && (
                        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {isArchived ? 'আর্কাইভড' : 'মেয়াদোত্তীর্ণ'}
                        </span>
                      )}

                      {!isRead && !isArchived && !expired && (
                        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          <span>নতুন</span>
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h2 className="mt-2.5 break-words text-lg font-bold leading-snug text-[#10231C]">
                      {notice.title}
                    </h2>

                    {/* Plain janaza summary */}
                    {isJanaza && (notice.deceasedName || notice.janazaTime || notice.janazaPlace) && (
                      <div className="mt-2 space-y-0.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-800">
                        {notice.deceasedName && (
                          <p>
                            <span className="font-semibold">মৃত ব্যক্তির নাম:</span>{' '}
                            {notice.deceasedName}
                          </p>
                        )}
                        {notice.janazaTime && (
                          <p>
                            <span className="font-semibold">জানাজার সময়:</span>{' '}
                            {notice.janazaTime}
                          </p>
                        )}
                        {notice.janazaPlace && (
                          <p>
                            <span className="font-semibold">জানাজার স্থান:</span>{' '}
                            {notice.janazaPlace}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Body snippet */}
                    <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-[#47635A]">
                      {notice.body}
                    </p>

                    {/* Footer metadata */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2.5 text-xs text-[#47635A]">
                      <div className="min-w-0 truncate">
                        <span className="font-semibold text-[#10231C]">
                          {notice.authorName}
                        </span>
                        {roleLabel && <span> · {roleLabel}</span>}
                        {notice.createdAt && (
                          <span className="tabular-nums">
                            {' '}
                            · {formatTimestampBnEn(notice.createdAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {hasPhoto && (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>ছবি</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Eye className="h-3.5 w-3.5" />
                          <span>{readCount}</span>
                        </span>
                      </div>
                    </div>

                    {notice.expiryDate && !expired && !isArchived && (
                      <p className="mt-1.5 text-[11px] font-medium tabular-nums text-[#47635A]">
                        মেয়াদ: {formatDateShortBnEn(notice.expiryDate)}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Meetings Segment */}
      {segment === 'meetings' && (
        <section className="space-y-3">
          {loading ? (
            <SkeletonCards count={4} />
          ) : visibleMeetings.length === 0 ? (
            <div className="list-card rounded-[22px] p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CalendarClock className="h-7 w-7" />
              </div>
              <h2 className="mt-3 text-lg font-bold text-[#10231C]">
                কোনো সভা নির্ধারিত নেই
              </h2>
              <p className="mt-1 text-sm text-[#47635A]">
                {searchQuery
                  ? 'খোঁজার লেখা বদলে আবার চেষ্টা করুন।'
                  : canManage
                    ? 'ক্লাবের আলোচনার জন্য প্রথম সভা নির্ধারণ করুন।'
                    : 'নতুন কোনো সভা ঘোষণা হলে এখানে দেখা যাবে।'}
              </p>
              {canManage && !searchQuery && (
                <button
                  type="button"
                  onClick={() => setMeetingSheetOpen(true)}
                  className="tap-scale mt-4 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন সভা নির্ধারণ করুন</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
              {visibleMeetings.map((meeting) => {
                const phase = getMeetingPhase(meeting);
                const phaseMeta = MEETING_PHASE_META[phase];
                const meetingRsvps = rsvpsByMeeting[meeting.id] || [];
                const yesCount = meetingRsvps.filter((r) => r.response === RsvpChoice.YES).length;
                const noCount = meetingRsvps.filter((r) => r.response === RsvpChoice.NO).length;

                return (
                  <Link
                    key={meeting.id}
                    to={`/meetings/${meeting.id}`}
                    className="glass-surface card-hover tap-scale flex h-full flex-col overflow-hidden rounded-[22px] hover:bg-white/85"
                  >
                    {/* Solid violet-to-indigo gradient header strip */}
                    <div className="bg-gradient-to-r from-emerald-600 to-emerald-600 px-4 py-3 text-white">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold tabular-nums">
                          <CalendarClock className="h-4 w-4 shrink-0" />
                          <span>{formatMeetingDateTimeBnEn(meeting.dateTime)}</span>
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${phaseMeta.badgeBg} ${phaseMeta.badgeText}`}
                        >
                          {phaseMeta.label}
                        </span>
                      </div>
                    </div>

                    {/* Glass body */}
                    <div className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="break-words text-lg font-bold leading-snug text-[#10231C]">
                          {meeting.title}
                        </h2>
                        {meeting.audience === AudienceScope.COMMITTEE && (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            {AUDIENCE_LABEL[AudienceScope.COMMITTEE]}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 flex items-start gap-1.5 text-sm text-[#47635A]">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span className="break-words">{meeting.place}</span>
                      </p>

                      {meeting.cancelReason && phase === 'cancelled' && (
                        <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                          বাতিলের কারণ: {meeting.cancelReason}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#10231C]/8 pt-2.5 text-xs font-semibold text-[#47635A]">
                        <span className="inline-flex items-center gap-1 text-emerald-700 tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>আসব: {yesCount}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-rose-700 tabular-nums">
                          <Users className="h-3.5 w-3.5" />
                          <span>আসতে পারব না: {noCount}</span>
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Bottom Sheets */}
      {canManage && (
        <>
          <NoticeFormSheet
            open={noticeSheetOpen}
            onClose={() => setNoticeSheetOpen(false)}
            onSaved={(msg, newId) => {
              onToast('success', msg);
              if (newId) navigate(`/notices/${newId}`);
            }}
          />
          <MeetingFormSheet
            open={meetingSheetOpen}
            onClose={() => setMeetingSheetOpen(false)}
            onSaved={(msg, newId) => {
              onToast('success', msg);
              if (newId) navigate(`/meetings/${newId}`);
            }}
          />
        </>
      )}
    </div>
  );
}
