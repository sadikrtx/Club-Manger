import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ArrowUpDown,
  Award,
  BarChart3,
  CalendarHeart,
  CalendarRange,
  Check,
  Coins,
  Copy,
  Download,
  Flag,
  Globe2,
  HandHelping,
  HeartHandshake,
  ImagePlus,
  Landmark,
  Loader2,
  Lock,
  Medal,
  MessageCircle,
  Newspaper,
  Package,
  Printer,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  ThumbsUp,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { BanglaDateInput } from './BanglaDateInput';
import { BottomSheet } from './BottomSheet';
import { ModerationReportSheet } from './ModerationReportSheet';
import { ReportChartCard, ReportFullViewerModal } from './ReportChartCard';
import { printUniversalReport } from './ReportPrintPortal';
import { SearchHighlightText } from './SearchHighlightText';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { db } from '../lib/firebase';
import type { AccessAction } from '../lib/accessControl';
import {
  buildUniversalReport,
  normalizeMonthlyReportToUniversal,
  resolveUnifiedPeriod,
  type ClubReportDataset,
} from '../lib/allReports';
import {
  addPostComment,
  archiveClubPost,
  archivePostComment,
  buildPostShareUrl,
  buildWhatsAppShareUrl,
  publishClubPost,
  shareReportToClubChat,
  syncAutoActivityPosts,
  togglePostLike,
} from '../lib/clubFeed';
import { deriveClubMonogram } from '../lib/clubBranding';
import { compressImageToDataUrl } from '../lib/clubTheme';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { downloadReportPdf, downloadReportPng } from '../lib/reportChartCanvas';
import { ROLE_META, isClubRole } from '../lib/roles';
import { getRoleSearchTerms, matchesAllWords } from '../lib/search';
import { copyTextSafe } from '../lib/share';
import {
  POST_SOURCE_META,
  REPORT_CATALOG,
  REPORT_CATALOG_MAP,
  canPostToClubFeed,
  canPublishReportType,
  type ClubPost,
  type ClubPostComment,
  type ClubPostVisibility,
  type MonthlyReportData,
  type ReportPeriodMode,
  type ReportTypeCatalogMeta,
  type ReportTypeKey,
  type UniversalReportPayload,
} from '../types/feed';

const REPORT_ICONS: Record<ReportTypeCatalogMeta['iconName'], LucideIcon> = {
  wallet: Wallet,
  'calendar-range': CalendarRange,
  coins: Coins,
  'arrow-up-down': ArrowUpDown,
  'heart-handshake': HeartHandshake,
  'calendar-heart': CalendarHeart,
  trophy: Trophy,
  'helping-hand': HandHelping,
  package: Package,
  'user-check': UserCheck,
  users: Users,
  award: Award,
  medal: Medal,
  landmark: Landmark,
  'shield-check': ShieldCheck,
};

const PERIOD_PRESETS: Array<{ key: ReportPeriodMode; label: string }> = [
  { key: 'this_month', label: 'এই মাস' },
  { key: 'last_month', label: 'গত মাস' },
  { key: 'this_week', label: 'এই সপ্তাহ' },
  { key: 'last_week', label: 'গত সপ্তাহ' },
  { key: 'this_year', label: 'এই বছর' },
  { key: 'custom', label: 'নিজের তারিখ' },
];

interface ClubFeedViewProps {
  clubId?: string;
  clubNameBn?: string;
  clubSlug?: string;
  clubLogoUrl?: string;
  userRole?: string;
  isSuperAdmin?: boolean;
  initialScope?: 'own' | 'public';
  compact?: boolean;
  buildMonthlyReport?: (month: string) => MonthlyReportData;
  loadReportDataset?: () => Promise<ClubReportDataset>;
  accessCan?: (moduleKey: string, action: AccessAction) => boolean;
  hasExplicitGrant?: (moduleKey: string, action: AccessAction) => boolean;
  onReportChatShared?: (msg: string) => void;
  canCreatePost?: boolean;
  canManagePosts?: boolean;
}

function formatRelativeTimeBn(ts?: { toMillis?: () => number } | null): string {
  const ms = ts?.toMillis?.();
  if (!ms) return 'এইমাত্র';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'এইমাত্র';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toBanglaDigits(diffMin)} মি. আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBanglaDigits(diffHr)} ঘণ্টা আগে`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${toBanglaDigits(diffDay)} দিন আগে`;
  try {
    return new Date(ms).toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function roleLabelBn(role?: string): string {
  if (role && isClubRole(role)) {
    return ROLE_META[role]?.label || 'সদস্য';
  }
  return 'সদস্য';
}

export function ClubFeedView({
  clubId = '',
  clubNameBn = '',
  clubSlug = '',
  clubLogoUrl = '',
  userRole = '',
  isSuperAdmin = false,
  initialScope,
  compact = false,
  buildMonthlyReport,
  loadReportDataset,
  hasExplicitGrant,
  onReportChatShared,
  canCreatePost,
}: ClubFeedViewProps) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const hasOwnClub = Boolean(clubId);
  const [scope, setScope] = useState<'own' | 'public'>(
    initialScope || (hasOwnClub ? 'own' : 'public'),
  );
  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, ClubPostComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);
  const [shareMenuId, setShareMenuId] = useState<string | null>(null);
  const [reportPost, setReportPost] = useState<ClubPost | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);
  const [likeBusyIds, setLikeBusyIds] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Composer state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftText, setDraftText] = useState('');
  const [draftPhoto, setDraftPhoto] = useState('');
  const [draftVisibility, setDraftVisibility] = useState<ClubPostVisibility>('public');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [posting, setPosting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Unified All-Report Composer state
  const allowedReportMetas = useMemo(
    () =>
      REPORT_CATALOG.filter((item) =>
        canPublishReportType(userRole, item.key, hasExplicitGrant, isSuperAdmin),
      ),
    [userRole, hasExplicitGrant, isSuperAdmin],
  );
  const canOpenReportComposer = Boolean(
    hasOwnClub &&
      firebaseUser &&
      (loadReportDataset || buildMonthlyReport) &&
      allowedReportMetas.length > 0,
  );

  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [selectedReportType, setSelectedReportType] = useState<ReportTypeKey>('monthly_fund');
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('this_month');
  const [customFrom, setCustomFrom] = useState(() => getLocalTodayIso().slice(0, 8) + '01');
  const [customTo, setCustomTo] = useState(() => getLocalTodayIso());
  const [reportNote, setReportNote] = useState('');
  const [reportSharePublic, setReportSharePublic] = useState(false);
  const [reportDataset, setReportDataset] = useState<ClubReportDataset | null>(null);
  const [datasetLoading, setDatasetLoading] = useState(false);
  const [reportPublishing, setReportPublishing] = useState(false);
  const [reportChatBusyId, setReportChatBusyId] = useState<string | null>(null);
  const [previewDlBusy, setPreviewDlBusy] = useState<'pdf' | 'png' | null>(null);

  // Full report modal when tapping "বিস্তারিত" on any feed post
  const [viewerModal, setViewerModal] = useState<{
    payload: UniversalReportPayload;
    clubNameBn: string;
    clubLogoUrl: string;
  } | null>(null);

  const canPostHere = Boolean(
    hasOwnClub &&
      firebaseUser &&
      (isSuperAdmin ||
        (typeof canCreatePost === 'boolean' ? canCreatePost : canPostToClubFeed(userRole))),
  );

  const activeReportMeta = REPORT_CATALOG_MAP[selectedReportType] || REPORT_CATALOG[0];

  useEffect(() => {
    if (allowedReportMetas.length > 0) {
      if (!allowedReportMetas.some((m) => m.key === selectedReportType)) {
        const first = allowedReportMetas[0];
        setSelectedReportType(first.key);
        setPeriodMode(first.defaultPeriodMode);
      }
    }
  }, [allowedReportMetas, selectedReportType]);

  // Load real club dataset cleanly whenever composer opens
  useEffect(() => {
    if (!reportSheetOpen || !loadReportDataset) return;
    let active = true;
    setDatasetLoading(true);
    void loadReportDataset()
      .then((ds) => {
        if (active) setReportDataset(ds);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDatasetLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportSheetOpen, loadReportDataset]);

  const resolvedPeriod = useMemo(
    () => resolveUnifiedPeriod(periodMode, customFrom, customTo),
    [periodMode, customFrom, customTo],
  );

  const liveReportPreview = useMemo<UniversalReportPayload | null>(() => {
    if (!reportSheetOpen) return null;
    if (reportDataset) {
      return buildUniversalReport(selectedReportType, reportDataset, resolvedPeriod);
    }
    if (buildMonthlyReport && selectedReportType === 'monthly_fund') {
      return normalizeMonthlyReportToUniversal(buildMonthlyReport(resolvedPeriod.monthKey));
    }
    return null;
  }, [reportSheetOpen, reportDataset, selectedReportType, resolvedPeriod, buildMonthlyReport]);

  const displayName = (profile?.name || firebaseUser?.displayName || 'সদস্য').trim();

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    if (!hasOwnClub && scope === 'own') {
      setScope('public');
    }
  }, [hasOwnClub, scope]);

  useEffect(() => {
    if (isDemo && demoRichData) {
      setPosts(demoRichData.feedPosts.filter((p) => !p.archived));
      setLoading(false);
      return;
    }
    if (!firebaseUser) {
      setPosts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const q =
      scope === 'own' && hasOwnClub
        ? query(collection(db, 'clubPosts'), where('clubId', '==', clubId), limit(60))
        : query(collection(db, 'clubPosts'), where('visibility', '==', 'public'), limit(60));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ClubPost)
          .filter((p) => !p.archived)
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setPosts(list);
        setLoading(false);
      },
      () => {
        setPosts([]);
        setLoading(false);
      },
    );
    return unsub;
  }, [firebaseUser, scope, hasOwnClub, clubId, isDemo, demoRichData]);

  useEffect(() => {
    if (isDemo) {
      setLikedPostIds(new Set(demoRichData?.feedLikedPostIds || []));
      return;
    }
    if (!firebaseUser) {
      setLikedPostIds(new Set());
      return;
    }
    const q = query(collection(db, 'clubPostLikes'), where('uid', '==', firebaseUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const ids = new Set<string>();
        snap.docs.forEach((d) => {
          const data = d.data() as { postId?: string };
          if (data.postId) ids.add(data.postId);
        });
        setLikedPostIds(ids);
      },
      () => {},
    );
    return unsub;
  }, [firebaseUser, isDemo, demoRichData]);

  useEffect(() => {
    if (isDemo) {
      if (demoRichData?.feedCommentsByPost) {
        setCommentsByPost(demoRichData.feedCommentsByPost);
      }
      return;
    }
    if (!firebaseUser || !expandedPostId) return;
    const q = query(
      collection(db, 'clubPostComments'),
      where('postId', '==', expandedPostId),
      limit(60),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ClubPostComment)
          .filter((c) => !c.archived)
          .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
        setCommentsByPost((prev) => ({ ...prev, [expandedPostId]: list }));
      },
      () => {},
    );
    return unsub;
  }, [firebaseUser, expandedPostId, isDemo, demoRichData]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return posts;
    return posts.filter((p) => {
      const sourceMeta = POST_SOURCE_META[p.sourceType] || POST_SOURCE_META.manual;
      return matchesAllWords(
        [
          p.title,
          p.text,
          p.authorName,
          roleLabelBn(p.authorRole),
          getRoleSearchTerms(p.authorRole),
          p.reportPayload?.title,
          p.reportPayload?.periodLabel,
          sourceMeta.label,
          p.clubNameBn,
        ],
        q,
      );
    });
  }, [posts, searchQuery]);

  const visiblePosts = useMemo(
    () => (compact ? filteredPosts.slice(0, 6) : filteredPosts),
    [compact, filteredPosts],
  );

  const handlePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file, 960, 175000);
      setDraftPhoto(compressed);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'ছবি যুক্ত করা যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !canPostHere) return;
    if (!draftText.trim() && !draftPhoto) {
      flash('err', 'পোস্টের লেখা অথবা একটি ছবি দিন।');
      return;
    }
    setPosting(true);
    try {
      await publishClubPost({
        clubId,
        clubNameBn,
        clubSlug,
        clubLogoUrl,
        authorUid: firebaseUser.uid,
        authorName: displayName,
        authorRole: userRole || 'member',
        visibility: draftVisibility,
        sourceType: 'manual',
        title: draftTitle,
        text: draftText,
        photoDataUrl: draftPhoto,
      });
      setDraftTitle('');
      setDraftText('');
      setDraftPhoto('');
      flash('ok', 'পোস্ট প্রকাশিত হয়েছে।');
    } catch {
      flash('err', 'পোস্ট প্রকাশ করা যায়নি।');
    } finally {
      setPosting(false);
    }
  };

  const handleSyncActivities = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !canPostHere || syncing) return;
    setSyncing(true);
    try {
      const count = await syncAutoActivityPosts({
        clubId,
        clubNameBn,
        clubSlug,
        clubLogoUrl,
        authorUid: firebaseUser.uid,
        authorName: displayName,
        authorRole: userRole || 'member',
        defaultVisibility: draftVisibility,
      });
      if (count > 0) {
        flash('ok', `${toBanglaDigits(count)}টি নতুন কার্যক্রম পোস্ট হিসেবে যুক্ত হয়েছে।`);
      } else {
        flash('ok', 'কোনো নতুন কার্যক্রম পাওয়া যায়নি।');
      }
    } catch {
      flash('err', 'কার্যক্রম সিঙ্ক করা যায়নি।');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleLike = async (post: ClubPost) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || likeBusyIds.has(post.id)) return;
    const currentlyLiked = likedPostIds.has(post.id);
    setLikeBusyIds((prev) => new Set(prev).add(post.id));
    try {
      await togglePostLike(post.id, firebaseUser.uid, currentlyLiked);
    } catch {
      flash('err', 'লাইক আপডেট করা যায়নি।');
    } finally {
      setLikeBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(post.id);
        return next;
      });
    }
  };

  const handleAddComment = async (post: ClubPost) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser) return;
    const text = (commentDrafts[post.id] || '').trim();
    if (!text) return;
    setCommentBusyId(post.id);
    try {
      await addPostComment({
        postId: post.id,
        clubId: post.clubId,
        authorUid: firebaseUser.uid,
        authorName: displayName,
        authorRole: userRole || 'member',
        text,
      });
      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
    } catch {
      flash('err', 'মন্তব্য পাঠানো যায়নি।');
    } finally {
      setCommentBusyId(null);
    }
  };

  const handleArchivePost = async (post: ClubPost) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser) return;
    setArchiveBusyId(post.id);
    try {
      await archiveClubPost(post.id, firebaseUser.uid, 'মডারেশন আর্কাইভ');
      setConfirmArchiveId(null);
      flash('ok', 'পোস্টটি আর্কাইভ করা হয়েছে।');
    } catch {
      flash('err', 'পোস্ট আর্কাইভ করা যায়নি।');
    } finally {
      setArchiveBusyId(null);
    }
  };

  const handleArchiveComment = async (comment: ClubPostComment) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser) return;
    try {
      await archivePostComment(comment.id, firebaseUser.uid, 'মডারেশন আর্কাইভ');
      flash('ok', 'মন্তব্য আর্কাইভ হয়েছে।');
    } catch {
      flash('err', 'মন্তব্য আর্কাইভ করা যায়নি।');
    }
  };

  const handleCopyShare = async (post: ClubPost) => {
    const url = buildPostShareUrl(post);
    const ok = await copyTextSafe(url);
    if (ok) {
      setCopiedId(post.id);
      flash('ok', 'পোস্টের লিংক কপি হয়েছে।');
      window.setTimeout(() => setCopiedId((prev) => (prev === post.id ? null : prev)), 2000);
    } else {
      flash('err', 'লিংক কপি করা যায়নি।');
    }
    setShareMenuId(null);
  };

  const handlePublishUniversalReport = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !liveReportPreview) return;
    if (!canPublishReportType(userRole, selectedReportType, hasExplicitGrant, isSuperAdmin)) {
      flash('err', 'এই রিপোর্ট প্রকাশের অনুমতি নেই।');
      return;
    }
    setReportPublishing(true);
    try {
      const targetVisibility: ClubPostVisibility = reportSharePublic ? 'public' : 'club';
      await publishClubPost({
        clubId,
        clubNameBn,
        clubSlug,
        clubLogoUrl,
        authorUid: firebaseUser.uid,
        authorName: displayName,
        authorRole: userRole || 'member',
        visibility: targetVisibility,
        sourceType: 'report',
        sourceId: `${liveReportPreview.reportType}_${liveReportPreview.periodKey}`,
        title: `${liveReportPreview.title} — ${liveReportPreview.periodLabel}`,
        text: reportNote.trim(),
        reportPayload: liveReportPreview,
        reportModule: activeReportMeta.moduleKey,
      });
      setScope(targetVisibility === 'public' ? 'public' : 'own');
      setReportNote('');
      setReportSharePublic(false);
      setReportSheetOpen(false);
      flash(
        'ok',
        targetVisibility === 'public'
          ? 'রিপোর্ট নিজ ক্লাব ও গ্লোবাল ফিডে প্রকাশিত হয়েছে।'
          : 'রিপোর্ট নিজ ক্লাবের প্রাইভেট ফিডে প্রকাশিত হয়েছে।',
      );
    } catch {
      flash('err', 'রিপোর্ট প্রকাশ করা যায়নি।');
    } finally {
      setReportPublishing(false);
    }
  };

  const handleShareReportToChat = async (
    payload: UniversalReportPayload,
    note = '',
    busyKey = 'preview',
  ) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !hasOwnClub || reportChatBusyId) return;
    setReportChatBusyId(busyKey);
    try {
      await shareReportToClubChat({
        clubId,
        clubNameBn,
        clubLogoUrl,
        senderUid: firebaseUser.uid,
        senderName: profile?.name || displayName,
        senderRole: userRole || 'member',
        reportPayload: payload,
        note,
      });
      const okMsg = 'চার্ট ইমেজ কার্ড ক্লাব চ্যাটে পাঠানো হয়েছে।';
      flash('ok', okMsg);
      onReportChatShared?.(okMsg);
      if (busyKey === 'preview') {
        setReportNote('');
        setReportSheetOpen(false);
      }
    } catch {
      flash('err', 'ক্লাব চ্যাটে রিপোর্ট পাঠানো যায়নি।');
    } finally {
      setReportChatBusyId(null);
    }
  };

  const canModeratePost = (post: ClubPost) =>
    Boolean(isSuperAdmin || (post.clubId === clubId && canPostToClubFeed(userRole)));

  const brandMeta = { clubNameBn: clubNameBn || 'ক্লাব ম্যানেজার', clubLogoUrl };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      {/* Scope Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {hasOwnClub ? (
          <div className="inline-flex rounded-2xl border border-[#10231C]/10 bg-[#EEF3F0] p-1 dark:border-emerald-200/12 dark:bg-[#081712]">
            {[
              { id: 'own' as const, label: 'আমার ক্লাব', icon: Lock },
              { id: 'public' as const, label: 'সকল ক্লাব', icon: Globe2 },
            ].map((item) => {
              const active = scope === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScope(item.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-all ${
                    active
                      ? 'bg-white text-[#065F46] shadow-sm dark:bg-[#132E24] dark:text-emerald-200'
                      : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/70'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#10231C] dark:text-white">
            <Globe2 className="h-4 w-4 text-[#059669]" />
            <span>সকল ক্লাব ফিড</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canOpenReportComposer && scope === 'own' && (
            <button
              type="button"
              onClick={() => {
                setReportSharePublic(false);
                setReportSheetOpen(true);
              }}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#065F46] to-[#059669] px-3.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>রিপোর্ট প্রকাশ করুন</span>
            </button>
          )}
          {canPostHere && scope === 'own' && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncActivities()}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50/80 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'সিঙ্ক হচ্ছে…' : 'কার্যক্রম সিঙ্ক'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Feed Search */}
      {!compact && (posts.length > 0 || searchQuery.trim()) && (
        <div className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-3.5 shadow-sm focus-within:border-[#059669] focus-within:ring-2 focus-within:ring-[#059669]/15 dark:border-emerald-200/15 dark:bg-[#0B1F17]">
          <Search className="h-4 w-4 shrink-0 text-[#059669]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="পোস্ট, লেখক বা রিপোর্ট খুঁজুন…"
            aria-label="ফিড খুঁজুন"
            className="w-full min-w-0 bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none dark:text-white dark:placeholder:text-emerald-100/45"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="খোঁজ মুছুন"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#47635A] hover:bg-slate-200 dark:bg-white/10 dark:text-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-[#065F46] dark:border-emerald-500/25 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Composer */}
      {canPostHere && !compact && (
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="rounded-[24px] border border-[#10231C]/10 bg-white p-4 shadow-sm dark:border-emerald-200/12 dark:bg-[#0B1F17]"
        >
          <div className="flex items-start gap-3">
            {clubLogoUrl ? (
              <img
                src={clubLogoUrl}
                alt={clubNameBn}
                className="h-10 w-10 shrink-0 rounded-2xl border border-[#10231C]/10 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#065F46] to-[#059669] text-xs font-bold text-white">
                {deriveClubMonogram('', clubNameBn, 'CL')}
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2.5">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="শিরোনাম (ঐচ্ছিক)"
                className="min-h-[38px] w-full rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] px-3 text-sm font-semibold text-[#10231C] placeholder:text-[#47635A]/55 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-200/12 dark:bg-[#081712] dark:text-white"
              />
              <textarea
                rows={3}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={`${clubNameBn || 'ক্লাব'}-এর খবর বা আপডেট লিখুন…`}
                className="w-full resize-none rounded-2xl border border-[#10231C]/10 bg-[#F7FAF8] px-3 py-2.5 text-sm leading-relaxed text-[#10231C] placeholder:text-[#47635A]/55 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-200/12 dark:bg-[#081712] dark:text-white"
              />
            </div>
          </div>

          {draftPhoto && (
            <div className="relative mt-3 overflow-hidden rounded-2xl border border-[#10231C]/10">
              <img src={draftPhoto} alt="সংযুক্ত ছবি" className="max-h-72 w-full object-cover" />
              <button
                type="button"
                onClick={() => setDraftPhoto('')}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80"
                aria-label="ছবি সরান"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-3 dark:border-emerald-200/10">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handlePhotoPick(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F4F8F6] px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60 dark:bg-white/8 dark:text-emerald-200"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{photoBusy ? 'লোড…' : 'ছবি'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDraftVisibility((v) => (v === 'public' ? 'club' : 'public'))
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F4F8F6] px-3 text-xs font-semibold text-[#47635A] hover:bg-slate-100 dark:bg-white/8 dark:text-emerald-100/80"
              >
                {draftVisibility === 'public' ? (
                  <>
                    <Globe2 className="h-3.5 w-3.5 text-[#059669]" />
                    <span>পাবলিক</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                    <span>শুধু ক্লাব</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={posting || photoBusy || (!draftText.trim() && !draftPhoto)}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-5 text-xs font-bold text-white shadow-sm disabled:opacity-55"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{posting ? 'প্রকাশ হচ্ছে…' : 'পোস্ট করুন'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Feed List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-40 animate-pulse rounded-[24px] border border-[#10231C]/8 bg-white p-4 dark:border-emerald-200/10 dark:bg-[#0B1F17]"
            />
          ))}
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-[24px] border border-[#10231C]/12 bg-white px-5 py-10 text-center dark:border-emerald-200/15 dark:bg-[#0B1F17]">
          <Newspaper className="mx-auto h-9 w-9 text-[#47635A]/45 dark:text-emerald-200/40" />
          <p className="mt-3 text-sm font-bold text-[#10231C] dark:text-white">
            {searchQuery.trim() ? 'কোনো ফলাফল পাওয়া যায়নি' : 'এখনো কোনো পোস্ট নেই'}
          </p>
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="tap-scale mt-3 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-emerald-200/18 dark:bg-white/10 dark:text-emerald-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>খোঁজ মুছুন</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => {
            const sourceMeta = POST_SOURCE_META[post.sourceType] || POST_SOURCE_META.manual;
            const liked = likedPostIds.has(post.id);
            const commentsOpen = expandedPostId === post.id;
            const comments = commentsByPost[post.id] || [];
            const canMod = canModeratePost(post);

            const postReportPayload: UniversalReportPayload | null = post.reportPayload
              ? post.reportPayload
              : post.reportData
                ? normalizeMonthlyReportToUniversal(post.reportData)
                : null;

            const isReportPost = Boolean(postReportPayload);

            return (
              <article
                key={post.id}
                className={`overflow-hidden rounded-[24px] border bg-white shadow-sm dark:bg-[#0B1F17] ${
                  isReportPost
                    ? 'border-[#065F46]/25 ring-1 ring-[#059669]/10 dark:border-emerald-400/25'
                    : 'border-[#10231C]/10 dark:border-emerald-200/12'
                }`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2.5 p-4 pb-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {post.clubLogoUrl ? (
                      <img
                        src={post.clubLogoUrl}
                        alt={post.clubNameBn}
                        className="h-11 w-11 shrink-0 rounded-2xl border border-[#10231C]/10 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#065F46] to-[#059669] text-xs font-bold text-white">
                        {deriveClubMonogram('', post.clubNameBn, 'CL')}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">
                          {post.clubNameBn}
                        </p>
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${sourceMeta.className}`}>
                          {sourceMeta.label}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#47635A] dark:text-emerald-100/70">
                        <span className="font-semibold">
                          <SearchHighlightText text={post.authorName} query={searchQuery} />
                        </span>
                        <span className="rounded bg-emerald-50 px-1.5 py-0.2 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                          {roleLabelBn(post.authorRole)}
                        </span>
                        <span>· {formatRelativeTimeBn(post.createdAt)}</span>
                        {post.visibility === 'club' ? (
                          <Lock className="h-3 w-3 text-amber-600" aria-label="শুধু ক্লাব" />
                        ) : (
                          <Globe2 className="h-3 w-3 text-[#059669]" aria-label="পাবলিক" />
                        )}
                      </div>
                    </div>
                  </div>

                  {canMod && (
                    <div className="relative shrink-0">
                      {confirmArchiveId === post.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={archiveBusyId === post.id}
                            onClick={() => void handleArchivePost(post)}
                            className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            {archiveBusyId === post.id ? '…' : 'আর্কাইভ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveId(null)}
                            className="rounded-lg border border-[#10231C]/15 px-2 py-1 text-[11px] font-semibold text-[#47635A]"
                          >
                            না
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveId(post.id)}
                          title="আর্কাইভ করুন"
                          className="flex h-8 w-8 items-center justify-center rounded-xl text-[#47635A] hover:bg-amber-50 hover:text-amber-700 dark:text-emerald-100/60"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Body */}
                {(post.title || post.text) && (
                  <div className="space-y-1.5 px-4 pb-3">
                    {post.title && !postReportPayload && (
                      <h3 className="text-base font-bold leading-snug text-[#10231C] dark:text-white">
                        <SearchHighlightText text={post.title} query={searchQuery} />
                      </h3>
                    )}
                    {post.text && (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[#253B33] dark:text-emerald-50/90">
                        <SearchHighlightText text={post.text} query={searchQuery} />
                      </p>
                    )}
                  </div>
                )}

                {/* Unified Report Chart Card (all report types + legacy monthly report) */}
                {postReportPayload && (
                  <div className="px-4 pb-3">
                    <ReportChartCard
                      payload={postReportPayload}
                      brand={{ clubNameBn: post.clubNameBn, clubLogoUrl: post.clubLogoUrl }}
                      visibility={post.visibility}
                      onOpenDetail={(p) =>
                        setViewerModal({
                          payload: p,
                          clubNameBn: post.clubNameBn,
                          clubLogoUrl: post.clubLogoUrl,
                        })
                      }
                    />
                  </div>
                )}

                {/* Photo */}
                {post.photoDataUrl && (
                  <div className="border-y border-[#10231C]/6 bg-slate-50 dark:border-emerald-200/10 dark:bg-black/20">
                    <img
                      src={post.photoDataUrl}
                      alt={post.title || post.clubNameBn}
                      loading="lazy"
                      decoding="async"
                      className="max-h-[420px] w-full object-cover"
                    />
                  </div>
                )}

                {/* Counts */}
                {(post.likeCount > 0 || post.commentCount > 0) && (
                  <div className="flex items-center justify-between px-4 py-2 text-xs text-[#47635A] dark:text-emerald-100/70">
                    <span>
                      {post.likeCount > 0 ? `${toBanglaDigits(post.likeCount)} পছন্দ` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPostId((prev) => (prev === post.id ? null : post.id))
                      }
                      className="hover:underline"
                    >
                      {post.commentCount > 0
                        ? `${toBanglaDigits(post.commentCount)} মন্তব্য`
                        : ''}
                    </button>
                  </div>
                )}

                {/* Actions */}
                <div className="grid grid-cols-3 border-t border-[#10231C]/8 px-2 py-1 dark:border-emerald-200/10">
                  <button
                    type="button"
                    disabled={likeBusyIds.has(post.id)}
                    onClick={() => void handleToggleLike(post)}
                    className={`tap-scale flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                      liked
                        ? 'text-[#059669] bg-emerald-50/70 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'text-[#47635A] hover:bg-[#F4F8F6] dark:text-emerald-100/75 dark:hover:bg-white/6'
                    }`}
                  >
                    <ThumbsUp className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
                    <span>পছন্দ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPostId((prev) => (prev === post.id ? null : post.id))
                    }
                    className={`tap-scale flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                      commentsOpen
                        ? 'bg-[#F4F8F6] text-[#10231C] dark:bg-white/10 dark:text-white'
                        : 'text-[#47635A] hover:bg-[#F4F8F6] dark:text-emerald-100/75 dark:hover:bg-white/6'
                    }`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>মন্তব্য</span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setShareMenuId((prev) => (prev === post.id ? null : post.id))
                      }
                      className="tap-scale flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-[#47635A] hover:bg-[#F4F8F6] dark:text-emerald-100/75 dark:hover:bg-white/6"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>শেয়ার</span>
                    </button>

                    {shareMenuId === post.id && (
                      <>
                        <div
                          className="fixed inset-0 z-20"
                          onClick={() => setShareMenuId(null)}
                          aria-hidden="true"
                        />
                        <div className="absolute bottom-full right-0 z-30 mb-1.5 w-52 rounded-2xl border border-[#10231C]/12 bg-white p-1.5 shadow-xl dark:border-emerald-200/15 dark:bg-[#0D241B]">
                          {postReportPayload && post.clubId === clubId && (
                            <button
                              type="button"
                              disabled={reportChatBusyId === post.id}
                              onClick={() => {
                                setShareMenuId(null);
                                void handleShareReportToChat(
                                  postReportPayload,
                                  post.text || '',
                                  post.id,
                                );
                              }}
                              className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60 dark:text-emerald-200 dark:hover:bg-emerald-500/15"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>
                                {reportChatBusyId === post.id
                                  ? 'কার্ড তৈরি হচ্ছে…'
                                  : 'ক্লাব চ্যাটে পাঠান'}
                              </span>
                            </button>
                          )}

                          {post.visibility === 'public' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCopyShare(post)}
                                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F4F8F6] dark:text-white dark:hover:bg-white/10"
                              >
                                {copiedId === post.id ? (
                                  <Check className="h-3.5 w-3.5 text-[#059669]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5 text-[#47635A]" />
                                )}
                                <span>লিংক কপি</span>
                              </button>
                              <a
                                href={buildWhatsAppShareUrl(post)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setShareMenuId(null)}
                                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                                <span>WhatsApp শেয়ার</span>
                              </a>
                            </>
                          )}

                          {post.visibility === 'club' && !postReportPayload && (
                            <button
                              type="button"
                              onClick={() => void handleCopyShare(post)}
                              className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F4F8F6] dark:text-white dark:hover:bg-white/10"
                            >
                              {copiedId === post.id ? (
                                <Check className="h-3.5 w-3.5 text-[#059669]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5 text-[#47635A]" />
                              )}
                              <span>লিংক কপি</span>
                            </button>
                          )}

                          {post.visibility === 'club' && postReportPayload && (
                            <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-amber-700">
                              <Lock className="h-3 w-3" />
                              <span>শুধু নিজ ক্লাব</span>
                            </div>
                          )}

                          {firebaseUser?.uid && post.authorUid !== firebaseUser.uid && (
                            <button
                              type="button"
                              onClick={() => {
                                setShareMenuId(null);
                                setReportPost(post);
                              }}
                              className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
                            >
                              <Flag className="h-3.5 w-3.5" />
                              <span>রিপোর্ট করুন</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Comments */}
                {commentsOpen && (
                  <div className="space-y-3 border-t border-[#10231C]/8 bg-[#F8FBFA] p-4 dark:border-emerald-200/10 dark:bg-[#081712]/70">
                    {comments.length > 0 && (
                      <div className="space-y-2.5">
                        {comments.map((c) => {
                          const canModComment =
                            isSuperAdmin ||
                            c.authorUid === firebaseUser?.uid ||
                            (post.clubId === clubId && canPostToClubFeed(userRole));
                          return (
                            <div
                              key={c.id}
                              className="flex items-start justify-between gap-2 rounded-2xl border border-[#10231C]/8 bg-white px-3.5 py-2.5 dark:border-emerald-200/10 dark:bg-[#0B1F17]"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="font-bold text-[#10231C] dark:text-white">
                                    {c.authorName}
                                  </span>
                                  <span className="rounded bg-emerald-50 px-1.5 text-[10px] font-semibold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                                    {roleLabelBn(c.authorRole)}
                                  </span>
                                  <span className="text-[#47635A] dark:text-emerald-100/60">
                                    · {formatRelativeTimeBn(c.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-[#253B33] dark:text-emerald-50/90">
                                  {c.text}
                                </p>
                              </div>
                              {canModComment && (
                                <button
                                  type="button"
                                  onClick={() => void handleArchiveComment(c)}
                                  title="আর্কাইভ"
                                  className="shrink-0 rounded-lg p-1 text-[#47635A]/60 hover:bg-amber-50 hover:text-amber-700"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddComment(post);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={commentDrafts[post.id] || ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="মন্তব্য লিখুন…"
                        className="min-h-[40px] flex-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs text-[#10231C] placeholder:text-[#47635A]/55 focus:border-[#059669] focus:outline-none dark:border-emerald-200/15 dark:bg-[#0B1F17] dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={
                          commentBusyId === post.id ||
                          !(commentDrafts[post.id] || '').trim()
                        }
                        className="tap-scale inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Unified All-Report Picker & Live Preview Sheet */}
      <BottomSheet
        open={reportSheetOpen}
        onClose={() => setReportSheetOpen(false)}
        title="রিপোর্ট প্রকাশ করুন"
      >
        <div className="space-y-4">
          {/* 1. Report Type Selector */}
          <div>
            <p className="mb-2 text-xs font-bold text-[#10231C]">রিপোর্টের ধরন</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {allowedReportMetas.map((item) => {
                const Icon = REPORT_ICONS[item.iconName] || BarChart3;
                const active = selectedReportType === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSelectedReportType(item.key);
                      setPeriodMode(item.defaultPeriodMode);
                      setReportSharePublic(false);
                    }}
                    className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition ${
                      active
                        ? 'border-[#065F46] bg-[#065F46] text-white shadow-sm'
                        : 'border-[#10231C]/12 bg-white text-[#10231C] hover:border-[#059669]/40'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="line-clamp-2 leading-tight">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Period Selector */}
          {activeReportMeta.supportsPeriod && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#10231C]">সময়কাল</p>
              <div className="flex flex-wrap gap-1.5">
                {PERIOD_PRESETS.map((p) => {
                  const active = periodMode === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setPeriodMode(p.key)}
                      className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold transition ${
                        active
                          ? 'border-[#059669] bg-emerald-50 text-[#065F46]'
                          : 'border-[#10231C]/10 bg-white text-[#47635A]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {periodMode === 'custom' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#47635A]">
                      শুরু
                    </label>
                    <BanglaDateInput
                      value={customFrom}
                      onChange={setCustomFrom}
                      className="min-h-[40px] w-full rounded-xl border border-[#10231C]/15 bg-white px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#47635A]">
                      শেষ
                    </label>
                    <BanglaDateInput
                      value={customTo}
                      onChange={setCustomTo}
                      className="min-h-[40px] w-full rounded-xl border border-[#10231C]/15 bg-white px-2.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. Live Preview */}
          {datasetLoading && !liveReportPreview ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#10231C]/10 bg-white py-10 text-xs font-semibold text-[#47635A]">
              <Loader2 className="h-4 w-4 animate-spin text-[#059669]" />
              <span>হিসাব তৈরি হচ্ছে…</span>
            </div>
          ) : liveReportPreview ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#10231C]">প্রিভিউ</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={previewDlBusy !== null}
                    onClick={() => {
                      setPreviewDlBusy('pdf');
                      void downloadReportPdf(liveReportPreview, brandMeta).finally(() =>
                        setPreviewDlBusy(null),
                      );
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#065F46]/20 bg-white px-2.5 text-[11px] font-bold text-[#065F46]"
                  >
                    <Download className="h-3 w-3" />
                    <span>{previewDlBusy === 'pdf' ? '…' : 'PDF'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={previewDlBusy !== null}
                    onClick={() => {
                      setPreviewDlBusy('png');
                      void downloadReportPng(liveReportPreview, brandMeta).finally(() =>
                        setPreviewDlBusy(null),
                      );
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#065F46]/20 bg-white px-2.5 text-[11px] font-bold text-[#065F46]"
                  >
                    <Download className="h-3 w-3" />
                    <span>{previewDlBusy === 'png' ? '…' : 'PNG'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printUniversalReport(liveReportPreview, brandMeta)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#10231C]/15 bg-white px-2.5 text-[11px] font-bold text-[#10231C]"
                  >
                    <Printer className="h-3 w-3" />
                    <span>প্রিন্ট</span>
                  </button>
                </div>
              </div>
              <ReportChartCard
                payload={liveReportPreview}
                brand={brandMeta}
                visibility={reportSharePublic ? 'public' : 'club'}
                hideActions
              />
            </div>
          ) : null}

          {/* 4. Optional Caption & Visibility */}
          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A]">
                মন্তব্য (ঐচ্ছিক)
              </label>
              <textarea
                rows={2}
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="রিপোর্টের সাথে ক্যাপশন লিখুন…"
                className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#10231C]/10 bg-[#F8FBFA] px-3 py-2.5 text-xs font-bold text-[#10231C]">
              <span className="flex items-center gap-2">
                {reportSharePublic ? (
                  <Globe2 className="h-4 w-4 text-[#059669]" />
                ) : (
                  <Lock className="h-4 w-4 text-amber-600" />
                )}
                <span>গ্লোবাল ফিডেও শেয়ার করুন</span>
              </span>
              <input
                type="checkbox"
                checked={reportSharePublic}
                onChange={(e) => setReportSharePublic(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
            </label>
          </div>

          {/* 5. Submit Buttons */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={reportPublishing || !liveReportPreview}
              onClick={() => void handlePublishUniversalReport()}
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#065F46] to-[#059669] px-4 text-xs font-bold text-white shadow-sm disabled:opacity-55"
            >
              {reportSharePublic ? <Globe2 className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              <span>{reportPublishing ? 'প্রকাশ হচ্ছে…' : 'ফিডে প্রকাশ করুন'}</span>
            </button>
            <button
              type="button"
              disabled={reportChatBusyId === 'preview' || !liveReportPreview}
              onClick={() =>
                liveReportPreview &&
                void handleShareReportToChat(liveReportPreview, reportNote, 'preview')
              }
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#059669]/30 bg-emerald-50 px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-100 disabled:opacity-55"
            >
              <MessageCircle className="h-4 w-4" />
              <span>
                {reportChatBusyId === 'preview' ? 'কার্ড তৈরি হচ্ছে…' : 'ক্লাব চ্যাটে পাঠান'}
              </span>
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Full Report Modal */}
      <ReportFullViewerModal
        open={Boolean(viewerModal)}
        onClose={() => setViewerModal(null)}
        payload={viewerModal?.payload || null}
        brand={{
          clubNameBn: viewerModal?.clubNameBn || clubNameBn,
          clubLogoUrl: viewerModal?.clubLogoUrl || clubLogoUrl,
        }}
      />

      <ModerationReportSheet
        open={Boolean(reportPost)}
        onClose={() => setReportPost(null)}
        clubId={reportPost?.clubId || clubId || 'unknown'}
        clubNameBn={reportPost?.clubNameBn || clubNameBn || 'ক্লাব'}
        targetType="notice"
        targetTitle={reportPost?.title || (reportPost?.text || 'ক্লাব পোস্ট').slice(0, 80)}
        evidence={(reportPost?.text || '').slice(0, 260)}
        reportedByUid={firebaseUser?.uid || ''}
        reportedByName={profile?.name || firebaseUser?.displayName || 'সদস্য'}
        isDemo={isDemo}
        onToast={(type, text) => {
          setFeedback({ type: type === 'success' ? 'ok' : 'err', text });
          window.setTimeout(() => setFeedback(null), 3500);
        }}
      />
    </div>
  );
}
