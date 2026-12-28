import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileText,
  Image as ImageIcon,
  MapPin,
  Megaphone,
  Pin,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { MeetingFormSheet, type MeetingFormPreset } from '../components/MeetingFormSheet';
import { NoticeFormSheet, type NoticeFormPreset } from '../components/NoticeFormSheet';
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
import { toBanglaDigits } from '../lib/format';
import { ROLE_META } from '../lib/roles';
import { matchesAllWords } from '../lib/search';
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
    decisions,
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
  const [noticePreset, setNoticePreset] = useState<NoticeFormPreset | null>(null);
  const [meetingSheetOpen, setMeetingSheetOpen] = useState(false);
  const [meetingPreset, setMeetingPreset] = useState<MeetingFormPreset | null>(null);
  const [meetingFilter, setMeetingFilter] = useState<'all' | 'minutes' | 'upcoming'>('all');

  useEffect(() => {
    const segParam = searchParams.get('segment');
    if (segParam === 'meetings' || segParam === 'notices') {
      setSegment(segParam);
      const next = new URLSearchParams(searchParams);
      next.delete('segment');
      setSearchParams(next, { replace: true });
    }
    if (searchParams.get('add') === '1' && canManage) {
      setNoticePreset(null);
      setNoticeSheetOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, setSegment, canManage]);

  const decisionsByMeeting = useMemo(() => {
    const map: Record<string, typeof decisions> = {};
    for (const d of decisions) {
      if (!map[d.meetingId]) map[d.meetingId] = [];
      map[d.meetingId].push(d);
    }
    return map;
  }, [decisions]);

  const visibleNotices = useMemo(() => {
    const base = canManage && showArchive ? archivedNotices : activeNotices;
    return base.filter((n) => {
      if (noticeFilter !== 'all' && n.category !== noticeFilter) return false;
      if (!searchQuery.trim()) return true;
      return matchesAllWords(
        [n.title, n.body, n.authorName, n.deceasedName || ''],
        searchQuery,
      );
    });
  }, [canManage, showArchive, archivedNotices, activeNotices, noticeFilter, searchQuery]);

  const visibleMeetings = useMemo(() => {
    return meetings.filter((m) => {
      const mDecisions = decisionsByMeeting[m.id] || [];
      if (meetingFilter === 'minutes') {
        if (!m.minutesText?.trim() && mDecisions.length === 0) return false;
      } else if (meetingFilter === 'upcoming') {
        const p = getMeetingPhase(m);
        if (p !== 'upcoming' && p !== 'today') return false;
      }
      if (!searchQuery.trim()) return true;
      const decisionText = mDecisions
        .map((d) => `${d.text} ${d.responsibleMemberName || ''}`)
        .join(' ');
      return matchesAllWords(
        [m.title, m.place, m.agenda, m.minutesText || '', decisionText],
        searchQuery,
      );
    });
  }, [meetings, decisionsByMeeting, meetingFilter, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Compact Toolbar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-2 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 lg:inline-flex">
          <button
            type="button"
            onClick={() => setSegment('notices')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-colors sm:text-sm ${
              segment === 'notices'
                ? 'bg-white text-[#065F46] shadow-xs'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <Megaphone className="h-4 w-4 shrink-0" />
            <span>নোটিশ</span>
            {unreadNoticeCount > 0 && (
              <span className="min-w-[18px] rounded bg-[#065F46] px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-white">
                {unreadNoticeCount > 99 ? '৯৯+' : toBanglaDigits(unreadNoticeCount)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSegment('meetings')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-bold transition-colors sm:text-sm ${
              segment === 'meetings'
                ? 'bg-white text-[#065F46] shadow-xs'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <CalendarClock className="h-4 w-4 shrink-0" />
            <span>সভা ও কার্যবিবরণী</span>
            <span className="text-xs font-semibold tabular-nums text-[#47635A]">
              ({toBanglaDigits(meetings.length)})
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/notices/decisions"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5] sm:flex-none sm:text-sm"
          >
            <ClipboardList className="h-4 w-4 shrink-0 text-[#059669]" />
            <span className="whitespace-nowrap">বাকি সিদ্ধান্ত</span>
            {pendingDecisions.length > 0 && (
              <span className="min-w-[18px] rounded bg-[#ECFDF5] px-1.5 py-0.5 text-center text-[10px] font-bold leading-none tabular-nums text-[#065F46]">
                {toBanglaDigits(pendingDecisions.length)}
              </span>
            )}
          </Link>

          {canManage && segment === 'notices' && (
            <button
              type="button"
              onClick={() => {
                setNoticePreset(null);
                setNoticeSheetOpen(true);
              }}
              className="tap-scale inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:flex-none sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">নতুন নোটিশ</span>
            </button>
          )}

          {canManage && segment === 'meetings' && (
            <button
              type="button"
              onClick={() => {
                setMeetingPreset(null);
                setMeetingSheetOpen(true);
              }}
              className="tap-scale inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:flex-none sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">নতুন সভা</span>
            </button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            segment === 'notices'
              ? 'নোটিশ খুঁজুন'
              : 'সভা বা সিদ্ধান্ত খুঁজুন'
          }
          className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-10 text-sm text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="খোঁজ মুছুন"
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#F3F6F5]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Notices Segment */}
      {segment === 'notices' && (
        <section className="space-y-3">
          {/* Category Filter Bar + Archive Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 overflow-x-auto no-scrollbar">
              {FILTER_CHIPS.map((chip) => {
                const selected = noticeFilter === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => setNoticeFilter(chip.value)}
                    className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors ${
                      selected
                        ? 'bg-white text-[#065F46] shadow-xs'
                        : 'text-[#47635A] hover:text-[#10231C]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => setShowArchive(!showArchive)}
                className={`ml-auto inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors ${
                  showArchive
                    ? 'border-[#065F46] bg-[#065F46] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <Archive className="h-3.5 w-3.5" />
                <span className="tabular-nums">আর্কাইভ ({toBanglaDigits(archivedNotices.length)})</span>
              </button>
            )}
          </div>

          {loading ? (
            <SkeletonCards count={4} />
          ) : visibleNotices.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#065F46]">
                  {showArchive ? <Archive className="h-4 w-4" /> : <Megaphone className="h-4 w-4" />}
                </div>
                <p className="text-sm font-bold text-[#10231C]">
                  {searchQuery.trim()
                    ? 'কোনো ফলাফল পাওয়া যায়নি'
                    : showArchive
                      ? 'আর্কাইভে কোনো নোটিশ নেই'
                      : 'কোনো নোটিশ নেই'}
                </p>
              </div>
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>খোঁজ মুছুন</span>
                </button>
              ) : canManage && !showArchive && noticeFilter === 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setNoticePreset(null);
                    setNoticeSheetOpen(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>নতুন নোটিশ</span>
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
                    className={`list-card card-hover flex h-full flex-col overflow-hidden rounded-2xl p-4 transition-colors hover:bg-white ${
                      notice.pinned && !isJanaza
                        ? 'border-l-4 border-l-[#059669]'
                        : isJanaza
                          ? 'border border-slate-200 bg-white'
                          : ''
                    }`}
                  >
                    {/* Badges row */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-bold ${catMeta.badgeBg} ${catMeta.badgeText}`}
                      >
                        {catMeta.label}
                      </span>

                      {notice.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-xs font-bold text-[#065F46]">
                          <Pin className="h-3 w-3" />
                          <span>গুরুত্বপূর্ণ</span>
                        </span>
                      )}

                      {notice.audience === AudienceScope.COMMITTEE && (
                        <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-xs font-semibold text-[#065F46]">
                          {AUDIENCE_LABEL[AudienceScope.COMMITTEE]}
                        </span>
                      )}

                      {(isArchived || expired) && (
                        <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-xs font-semibold text-[#47635A]">
                          {isArchived ? 'আর্কাইভড' : 'মেয়াদোত্তীর্ণ'}
                        </span>
                      )}

                      {!isRead && !isArchived && !expired && (
                        <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-[#065F46] px-2 py-0.5 text-[11px] font-bold text-white">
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
                          <span className="inline-flex items-center gap-1 text-[#065F46]">
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>ছবি</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Eye className="h-3.5 w-3.5" />
                          <span>{toBanglaDigits(readCount)}</span>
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
          <div className="inline-flex gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', label: `সব সভা (${toBanglaDigits(meetings.length)})` },
                { key: 'minutes', label: 'কার্যবিবরণীযুক্ত' },
                { key: 'upcoming', label: 'আসন্ন ও আজ' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setMeetingFilter(chip.key)}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors ${
                  meetingFilter === chip.key
                    ? 'bg-white text-[#065F46] shadow-xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {loading ? (
            <SkeletonCards count={4} />
          ) : visibleMeetings.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#065F46]">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <p className="text-sm font-bold text-[#10231C]">
                  {searchQuery.trim() ? 'কোনো ফলাফল পাওয়া যায়নি' : 'কোনো সভা নির্ধারিত নেই'}
                </p>
              </div>
              {searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>খোঁজ মুছুন</span>
                </button>
              ) : canManage && meetingFilter === 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setMeetingPreset(null);
                    setMeetingSheetOpen(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>নতুন সভা</span>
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
                const meetingDecisions = decisionsByMeeting[meeting.id] || [];
                const hasMinutes = Boolean(meeting.minutesText?.trim());

                return (
                  <Link
                    key={meeting.id}
                    to={`/meetings/${meeting.id}`}
                    className="list-card card-hover flex h-full flex-col overflow-hidden rounded-2xl border-l-4 border-l-[#059669] bg-white p-4 hover:bg-[#F4F7F6]/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#10231C]/8">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#065F46]">
                        <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatMeetingDateTimeBnEn(meeting.dateTime)}</span>
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${phaseMeta.badgeBg} ${phaseMeta.badgeText}`}
                      >
                        {phaseMeta.label}
                      </span>
                    </div>

                    <div className="mt-2.5 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="break-words text-base font-bold leading-snug text-[#10231C]">
                          {meeting.title}
                        </h2>
                        {meeting.audience === AudienceScope.COMMITTEE && (
                          <span className="shrink-0 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                            {AUDIENCE_LABEL[AudienceScope.COMMITTEE]}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#47635A]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                        <span className="break-words">{meeting.place}</span>
                      </p>

                      {(hasMinutes || meetingDecisions.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {hasMinutes && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#065F46]">
                              <FileText className="h-3 w-3" />
                              <span>
                                কার্যবিবরণী ({meeting.minutesStatus === 'finalized' ? 'চূড়ান্ত' : 'খসড়া'})
                              </span>
                            </span>
                          )}
                          {meetingDecisions.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#47635A]">
                              <ClipboardList className="h-3 w-3" />
                              <span>সিদ্ধান্ত: {toBanglaDigits(meetingDecisions.length)}টি</span>
                            </span>
                          )}
                        </div>
                      )}

                      {meeting.cancelReason && phase === 'cancelled' && (
                        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800">
                          বাতিলের কারণ: {meeting.cancelReason}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#10231C]/8 pt-2.5 text-xs font-semibold text-[#47635A]">
                      <span className="inline-flex items-center gap-1 text-[#065F46] tabular-nums">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>আসব: {toBanglaDigits(yesCount)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-700 tabular-nums">
                        <Users className="h-3.5 w-3.5" />
                        <span>আসতে পারব না: {toBanglaDigits(noCount)}</span>
                      </span>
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
            initialPreset={noticePreset}
            onSaved={(msg, newId) => {
              onToast('success', msg);
              if (newId) navigate(`/notices/${newId}`);
            }}
          />
          <MeetingFormSheet
            open={meetingSheetOpen}
            onClose={() => setMeetingSheetOpen(false)}
            initialPreset={meetingPreset}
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
