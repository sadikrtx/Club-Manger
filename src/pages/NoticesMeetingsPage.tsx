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
    return meetings.filter((m) => {
      const mDecisions = decisionsByMeeting[m.id] || [];
      if (meetingFilter === 'minutes') {
        if (!m.minutesText?.trim() && mDecisions.length === 0) return false;
      } else if (meetingFilter === 'upcoming') {
        const p = getMeetingPhase(m);
        if (p !== 'upcoming' && p !== 'today') return false;
      }
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.place.toLowerCase().includes(q) ||
        m.agenda.toLowerCase().includes(q) ||
        (m.minutesText || '').toLowerCase().includes(q) ||
        mDecisions.some(
          (d) =>
            d.text.toLowerCase().includes(q) ||
            (d.responsibleMemberName || '').toLowerCase().includes(q),
        )
      );
    });
  }, [meetings, decisionsByMeeting, meetingFilter, searchQuery]);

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
              {toBanglaDigits(unreadNoticeCount)}টি অপঠিত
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
                {unreadNoticeCount > 99 ? '৯৯+' : toBanglaDigits(unreadNoticeCount)}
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
            <span>সভা ও কার্যবিবরণী</span>
            <span className="text-xs font-semibold tabular-nums text-[#47635A]">
              ({toBanglaDigits(meetings.length)})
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
              className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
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
              : 'সভার নাম, স্থান, কার্যবিবরণী বা সিদ্ধান্ত খুঁজুন'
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
                <span className="tabular-nums">আর্কাইভ ({toBanglaDigits(archivedNotices.length)})</span>
              </button>
            )}
          </div>

          {loading ? (
            <SkeletonCards count={4} />
          ) : visibleNotices.length === 0 ? (
            <div className="space-y-3">
              <div className="list-card rounded-[22px] p-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  {showArchive ? <Archive className="h-6 w-6" /> : <Megaphone className="h-6 w-6" />}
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
                    onClick={() => {
                      setNoticePreset(null);
                      setNoticeSheetOpen(true);
                    }}
                    className="tap-scale mt-4 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>নতুন নোটিশ প্রকাশ করুন</span>
                  </button>
                )}
              </div>

              {!showArchive && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {(canManage
                    ? [
                        {
                          label: 'মাসিক চাঁদা বিজ্ঞপ্তি',
                          desc: 'সদস্যদের চলতি মাসের চাঁদা পরিশোধের তাগাদা',
                          preset: {
                            title: 'চলতি মাসের চাঁদা পরিশোধ সংক্রান্ত বিজ্ঞপ্তি',
                            body: 'সকল সম্মানিত সদস্যকে অনুরোধ করা যাচ্ছে, নির্ধারিত সময়ের মধ্যে চলতি মাসের ক্লাব চাঁদা bKash/Nagad অথবা কোষাধ্যক্ষের নিকট পরিশোধ করুন।',
                            category: NoticeCategory.GENERAL,
                          },
                        },
                        {
                          label: 'জরুরি ঘোষণা',
                          desc: 'তাৎক্ষণিক গুরুত্বপূর্ণ বিষয় সবার কাছে পিন করুন',
                          preset: {
                            title: 'সদস্যদের জন্য জরুরি বিজ্ঞপ্তি',
                            body: 'ক্লাবের জরুরি প্রয়োজনে সকল সদস্যকে নির্ধারিত সময়ে উপস্থিত থাকার জন্য বিশেষভাবে অনুরোধ করা হচ্ছে।',
                            category: NoticeCategory.URGENT,
                            pinned: true,
                          },
                        },
                        {
                          label: 'টুর্নামেন্ট / ক্রীড়া খবর',
                          desc: 'আগামী ম্যাচ ও খেলোয়াড় নির্বাচনের ঘোষণা',
                          preset: {
                            title: 'ক্রীড়া ও অনুশীলন কর্মসূচির নোটিশ',
                            body: 'আসন্ন ম্যাচ ও দলীয় অনুশীলনে অংশগ্রহণের জন্য সকল খেলোয়াড়কে সময়মতো মাঠে উপস্থিত থাকতে অনুরোধ করা হলো।',
                            category: NoticeCategory.SPORTS,
                          },
                        },
                        {
                          label: 'শোক ও দোয়া সংবাদ',
                          desc: 'জানাজার সময় ও স্থানের তথ্যসহ শোক বার্তা',
                          preset: {
                            title: 'ইন্না লিল্লাহি ওয়া ইন্না ইলাইহি রাজিউন',
                            body: 'ক্লাবের পক্ষ থেকে গভীর শোক ও শোকসন্তপ্ত পরিবারের প্রতি আন্তরিক সমবেদনা জানানো হচ্ছে।',
                            category: NoticeCategory.JANAZA,
                          },
                        },
                      ]
                    : []
                  ).map((tpl) => (
                    <div key={tpl.label} className="list-card flex flex-col justify-between gap-2.5 rounded-[20px] p-4">
                      <div>
                        <p className="text-sm font-bold text-[#10231C]">{tpl.label}</p>
                        <p className="mt-1 text-xs text-[#47635A]">{tpl.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNoticePreset(tpl.preset);
                          setNoticeSheetOpen(true);
                        }}
                        className="tap-scale min-h-[38px] rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                      >
                        টেমপ্লেট ব্যবহার করুন →
                      </button>
                    </div>
                  ))}
                  {!canManage && (
                    <>
                      <Link to="/calendar" className="list-card rounded-[20px] p-4 hover:bg-white">
                        <p className="text-sm font-bold text-[#10231C]">ক্লাব ক্যালেন্ডার</p>
                        <p className="mt-1 text-xs text-[#47635A]">সামনের সভা, অনুষ্ঠান ও খেলার সময়সূচি দেখুন →</p>
                      </Link>
                      <Link to="/chat" className="list-card rounded-[20px] p-4 hover:bg-white">
                        <p className="text-sm font-bold text-[#10231C]">ক্লাব চ্যাট</p>
                        <p className="mt-1 text-xs text-[#47635A]">সদস্যদের সাথে দলীয় আলোচনায় যোগ দিন →</p>
                      </Link>
                    </>
                  )}
                </div>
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
          <div className="flex flex-wrap items-center gap-2">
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
                className={`tap-scale min-h-[42px] whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                  meetingFilter === chip.key
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'border border-white bg-white/80 text-[#47635A] hover:bg-white'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {loading ? (
            <SkeletonCards count={4} />
          ) : visibleMeetings.length === 0 ? (
            <div className="space-y-3">
              <div className="list-card rounded-[22px] p-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CalendarClock className="h-6 w-6" />
                </div>
                <h2 className="mt-3 text-lg font-bold text-[#10231C]">
                  কোনো সভা নির্ধারিত নেই
                </h2>
                <p className="mt-1 text-sm text-[#47635A]">
                  {searchQuery || meetingFilter !== 'all'
                    ? 'ফিল্টার বা খোঁজার লেখা বদলে আবার চেষ্টা করুন।'
                    : canManage
                      ? 'ক্লাবের আলোচনার জন্য প্রথম সভা নির্ধারণ করুন এবং কার্যবিবরণী সংরক্ষণ করুন।'
                      : 'নতুন কোনো সভা ঘোষণা হলে এখানে দেখা যাবে।'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  {canManage && !searchQuery && meetingFilter === 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMeetingPreset(null);
                        setMeetingSheetOpen(true);
                      }}
                      className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>নতুন সভা নির্ধারণ করুন</span>
                    </button>
                  )}
                  <Link
                    to="/meetings/demo"
                    className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#059669]/25 bg-[#ECFDF5] px-5 text-sm font-bold text-[#065F46] hover:bg-emerald-100"
                  >
                    <FileText className="h-4 w-4" />
                    <span>নমুনা কার্যবিবরণী এডিটর দেখুন</span>
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="list-card flex flex-col justify-between gap-2.5 rounded-[20px] border border-emerald-200 bg-emerald-50/40 p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#10231C]">কার্যবিবরণী (Minutes) প্রিভিউ</p>
                      <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                        নমুনা
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#47635A]">
                      উপস্থিতি, আলোচনা, সিদ্ধান্ত → অটো টাস্ক ও প্রিন্ট/PDF এডিটর পরীক্ষা করুন
                    </p>
                  </div>
                  <Link
                    to="/meetings/demo"
                    className="tap-scale inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
                  >
                    কার্যবিবরণী এডিটর খুলুন →
                  </Link>
                </div>
                {(canManage
                  ? [
                      {
                        label: 'মাসিক কার্যনির্বাহী সভা',
                        desc: 'চাঁদা আদায়, খরচ অনুমোদন ও চলমান কাজের অগ্রগতি পর্যালোচনা',
                        preset: {
                          title: 'মাসিক কার্যনির্বাহী কমিটির সভা',
                          place: 'ক্লাব কার্যালয়',
                          agenda: '১. বিগত সভার কার্যবিবরণী পাঠ ও অনুমোদন\n২. মাসিক তহবিল ও চাঁদা পর্যালোচনা\n৩. আসন্ন সামাজিক ও ক্রীড়া কর্মসূচি',
                          audience: AudienceScope.COMMITTEE,
                        },
                      },
                      {
                        label: 'সাধারণ সভা (সব সদস্য)',
                        desc: 'সদস্যদের মতামত, নতুন উদ্যোগ ও দায়িত্ব বণ্টনের আলোচনা',
                        preset: {
                          title: 'সকল সদস্যের সাধারণ সভা',
                          place: 'ক্লাব প্রাঙ্গণ',
                          agenda: '১. ক্লাবের সাম্প্রতিক কার্যক্রম উপস্থাপন\n২. সদস্যদের পরামর্শ গ্রহণ\n৩. নতুন সিদ্ধান্ত ও দায়িত্ব বণ্টন',
                          audience: AudienceScope.ALL,
                        },
                      },
                      {
                        label: 'অনুষ্ঠান / টুর্নামেন্ট প্রস্তুতি',
                        desc: 'বাজেট, স্বেচ্ছাসেবী দল ও মাঠ/স্থান ব্যবস্থাপনা চূড়ান্তকরণ',
                        preset: {
                          title: 'আসন্ন অনুষ্ঠান ও ক্রীড়া প্রস্তুতি সভা',
                          place: 'ক্লাব কার্যালয়',
                          agenda: '১. বাজেট ও স্পন্সরশিপ পরিকল্পনা\n২. স্বেচ্ছাসেবী দায়িত্ব বণ্টন\n৩. তারিখ ও অতিথি তালিকা চূড়ান্তকরণ',
                          audience: AudienceScope.ALL,
                        },
                      },
                    ]
                  : []
                ).map((tpl) => (
                  <div key={tpl.label} className="list-card flex flex-col justify-between gap-2.5 rounded-[20px] p-4">
                    <div>
                      <p className="text-sm font-bold text-[#10231C]">{tpl.label}</p>
                      <p className="mt-1 text-xs text-[#47635A]">{tpl.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMeetingPreset(tpl.preset);
                        setMeetingSheetOpen(true);
                      }}
                      className="tap-scale min-h-[38px] rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                    >
                      এই সভা তৈরি করুন →
                    </button>
                  </div>
                ))}
                {!canManage && (
                  <>
                    <Link to="/notices/decisions" className="list-card rounded-[20px] p-4 hover:bg-white sm:col-span-2">
                      <p className="text-sm font-bold text-[#10231C]">বাকি সিদ্ধান্ত ও দায়িত্ব</p>
                      <p className="mt-1 text-xs text-[#47635A]">সভার গৃহীত সব সিদ্ধান্ত ও দায়িত্বপ্রাপ্ত তালিকা দেখুন →</p>
                    </Link>
                    <Link to="/vault" className="list-card rounded-[20px] p-4 hover:bg-white">
                      <p className="text-sm font-bold text-[#10231C]">নথি ও আর্কাইভ</p>
                      <p className="mt-1 text-xs text-[#47635A]">সভার পুরোনো নথি ও গঠনতন্ত্র দেখুন →</p>
                    </Link>
                  </>
                )}
              </div>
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
                    className="glass-surface card-hover tap-scale flex h-full flex-col overflow-hidden rounded-[22px] hover:bg-white/85"
                  >
                    {/* Solid header strip */}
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

                      {(hasMinutes || meetingDecisions.length > 0) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {hasMinutes && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                              <FileText className="h-3 w-3" />
                              <span>
                                কার্যবিবরণী ({meeting.minutesStatus === 'finalized' ? 'চূড়ান্ত' : 'খসড়া'})
                              </span>
                            </span>
                          )}
                          {meetingDecisions.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-800">
                              <ClipboardList className="h-3 w-3" />
                              <span>সিদ্ধান্ত: {toBanglaDigits(meetingDecisions.length)}টি</span>
                            </span>
                          )}
                        </div>
                      )}

                      {meeting.cancelReason && phase === 'cancelled' && (
                        <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                          বাতিলের কারণ: {meeting.cancelReason}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#10231C]/8 pt-2.5 text-xs font-semibold text-[#47635A]">
                        <span className="inline-flex items-center gap-1 text-emerald-700 tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>আসব: {toBanglaDigits(yesCount)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-rose-700 tabular-nums">
                          <Users className="h-3.5 w-3.5" />
                          <span>আসতে পারব না: {toBanglaDigits(noCount)}</span>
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
