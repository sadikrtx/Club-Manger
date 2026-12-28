import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  BarChart3,
  Check,
  Copy,
  Globe2,
  ImagePlus,
  Lock,
  MessageCircle,
  Newspaper,
  RefreshCw,
  Send,
  Share2,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { BottomSheet } from './BottomSheet';
import { MonthlyReportChartCard } from './MonthlyReportChartCard';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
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
import { getCurrentMonth } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { ROLE_META, isClubRole } from '../lib/roles';
import { copyTextSafe } from '../lib/share';
import {
  POST_SOURCE_META,
  canPostToClubFeed,
  canPublishMonthlyReport,
  type ClubPost,
  type ClubPostComment,
  type ClubPostVisibility,
  type MonthlyReportData,
} from '../types/feed';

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
  onReportChatShared,
  canCreatePost,
}: ClubFeedViewProps) {
  const { firebaseUser, profile } = useAuth();
  const hasOwnClub = Boolean(clubId);
  const [scope, setScope] = useState<'own' | 'public'>(
    initialScope || (hasOwnClub ? 'own' : 'public'),
  );
  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, ClubPostComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);
  const [shareMenuId, setShareMenuId] = useState<string | null>(null);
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

  // Monthly report sheet state
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportMonth, setReportMonth] = useState(() => getCurrentMonth());
  const [reportNote, setReportNote] = useState('');
  const [reportPublishing, setReportPublishing] = useState(false);
  const [reportChatBusyId, setReportChatBusyId] = useState<string | null>(null);

  const canPostHere = Boolean(
    hasOwnClub &&
      firebaseUser &&
      (isSuperAdmin ||
        (typeof canCreatePost === 'boolean' ? canCreatePost : canPostToClubFeed(userRole))),
  );
  const canPublishReport = Boolean(
    hasOwnClub &&
      firebaseUser &&
      buildMonthlyReport &&
      (isSuperAdmin || canPublishMonthlyReport(userRole)),
  );
  const liveReportPreview = useMemo(
    () => (buildMonthlyReport && reportSheetOpen ? buildMonthlyReport(reportMonth) : null),
    [buildMonthlyReport, reportMonth, reportSheetOpen],
  );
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

  // Listen to posts for selected scope (client-side sort avoids composite index failures)
  useEffect(() => {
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
  }, [firebaseUser, scope, hasOwnClub, clubId]);

  // Listen to current user's likes
  useEffect(() => {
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
  }, [firebaseUser]);

  // Listen to comments for the currently expanded post
  useEffect(() => {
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
  }, [firebaseUser, expandedPostId]);

  const visiblePosts = useMemo(
    () => (compact ? posts.slice(0, 6) : posts),
    [compact, posts],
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

  const handlePublishMonthlyReport = async () => {
    if (!firebaseUser || !canPublishReport || !liveReportPreview) return;
    setReportPublishing(true);
    try {
      await publishClubPost({
        clubId,
        clubNameBn,
        clubSlug,
        clubLogoUrl,
        authorUid: firebaseUser.uid,
        authorName: displayName,
        authorRole: userRole || 'member',
        visibility: 'club',
        sourceType: 'monthly_report',
        sourceId: liveReportPreview.month,
        title: `মাসিক আর্থিক রিপোর্ট — ${liveReportPreview.monthLabel}`,
        text: reportNote.trim(),
        reportData: liveReportPreview,
      });
      setScope('own');
      setReportNote('');
      setReportSheetOpen(false);
      flash('ok', 'মাসিক রিপোর্ট নিজ ক্লাবের প্রাইভেট ফিডে প্রকাশিত হয়েছে।');
    } catch {
      flash('err', 'মাসিক রিপোর্ট প্রকাশ করা যায়নি।');
    } finally {
      setReportPublishing(false);
    }
  };

  const handleShareReportToChat = async (
    reportData: MonthlyReportData,
    note = '',
    busyKey = 'preview',
  ) => {
    if (!firebaseUser || !hasOwnClub || reportChatBusyId) return;
    setReportChatBusyId(busyKey);
    try {
      await shareReportToClubChat({
        clubId,
        senderUid: firebaseUser.uid,
        senderName: displayName,
        senderRole: userRole || 'member',
        reportData,
        note,
      });
      const okMsg = 'মাসিক রিপোর্ট কার্ড ক্লাব চ্যাটে পাঠানো হয়েছে।';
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

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      {/* Scope Toggle Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {hasOwnClub ? (
          <div className="inline-flex rounded-2xl border border-[#10231C]/10 bg-[#EEF3F0] p-1 dark:border-emerald-200/12 dark:bg-[#081712]">
            {[
              { id: 'own' as const, label: 'আমার ক্লাব', sub: 'প্রাইভেট', icon: Lock },
              { id: 'public' as const, label: 'সকল ক্লাব', sub: 'গ্লোবাল', icon: Globe2 },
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
                  <span
                    className={`hidden text-[10px] font-semibold sm:inline ${
                      active ? 'text-[#059669] dark:text-emerald-300' : 'opacity-70'
                    }`}
                  >
                    ({item.sub})
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#10231C] dark:text-white">
            <Globe2 className="h-4 w-4 text-[#059669]" />
            <span>সকল ক্লাব ফিড (গ্লোবাল)</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {canPublishReport && scope === 'own' && (
            <button
              type="button"
              onClick={() => setReportSheetOpen(true)}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#065F46] to-[#059669] px-3.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>মাসিক রিপোর্ট প্রকাশ</span>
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

      {/* Composer (Only Permitted Roles) */}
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
                placeholder={`${clubNameBn || 'ক্লাব'}-এর নতুন খবর বা আপডেট লিখুন…`}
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
        <div className="rounded-[24px] border border-dashed border-[#10231C]/15 bg-white px-5 py-12 text-center dark:border-emerald-200/15 dark:bg-[#0B1F17]">
          <Newspaper className="mx-auto h-10 w-10 text-[#47635A]/45 dark:text-emerald-200/40" />
          <p className="mt-3 text-sm font-bold text-[#10231C] dark:text-white">
            এখনো কোনো পোস্ট নেই
          </p>
          <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/65">
            {canPostHere && scope === 'own'
              ? 'উপর থেকে নতুন আপডেট পোস্ট করুন অথবা কার্যক্রম সিঙ্ক করুন।'
              : 'ক্লাবগুলোর নতুন কার্যক্রম ও আপডেট এখানে দেখা যাবে।'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => {
            const sourceMeta = POST_SOURCE_META[post.sourceType] || POST_SOURCE_META.manual;
            const liked = likedPostIds.has(post.id);
            const commentsOpen = expandedPostId === post.id;
            const comments = commentsByPost[post.id] || [];
            const canMod = canModeratePost(post);

            return (
              <article
                key={post.id}
                className="overflow-hidden rounded-[24px] border border-[#10231C]/10 bg-white shadow-sm dark:border-emerald-200/12 dark:bg-[#0B1F17]"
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
                        <span className="font-semibold">{post.authorName}</span>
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
                <div className="space-y-2 px-4 pb-3">
                  {post.title && (
                    <h3 className="text-base font-bold leading-snug text-[#10231C] dark:text-white">
                      {post.title}
                    </h3>
                  )}
                  {post.text && (
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#253B33] dark:text-emerald-50/90">
                      {post.text}
                    </p>
                  )}
                </div>

                {/* Monthly Report Chart Card */}
                {post.reportData && (
                  <div className="px-4 pb-3">
                    <MonthlyReportChartCard
                      data={post.reportData}
                      clubName={post.clubNameBn}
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
                        <div className="absolute bottom-full right-0 z-30 mb-1.5 w-48 rounded-2xl border border-[#10231C]/12 bg-white p-1.5 shadow-xl dark:border-emerald-200/15 dark:bg-[#0D241B]">
                          {post.reportData &&
                            post.clubId === clubId &&
                            (isSuperAdmin ||
                              canPublishMonthlyReport(userRole) ||
                              userRole === 'general_secretary') && (
                              <button
                                type="button"
                                disabled={reportChatBusyId === post.id}
                                onClick={() => {
                                  setShareMenuId(null);
                                  void handleShareReportToChat(
                                    post.reportData!,
                                    post.text || '',
                                    post.id,
                                  );
                                }}
                                className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 disabled:opacity-60 dark:text-emerald-200 dark:hover:bg-emerald-500/15"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>
                                  {reportChatBusyId === post.id
                                    ? 'পাঠানো হচ্ছে…'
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
                          {post.visibility === 'club' && !post.reportData && (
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
                          {post.visibility === 'club' && post.reportData && (
                            <p className="px-3 py-1.5 text-[10px] text-[#47635A] dark:text-emerald-200/70">
                              প্রাইভেট রিপোর্ট — শুধু নিজ ক্লাবের সদস্যরা দেখতে পাবেন।
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Expandable Comments */}
                {commentsOpen && (
                  <div className="space-y-3 border-t border-[#10231C]/8 bg-[#F8FBFA] p-4 dark:border-emerald-200/10 dark:bg-[#081712]/70">
                    {comments.length === 0 ? (
                      <p className="text-center text-xs text-[#47635A] dark:text-emerald-100/60">
                        প্রথম মন্তব্যটি আপনি লিখুন।
                      </p>
                    ) : (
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
                        placeholder="একটি মন্তব্য লিখুন…"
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

      {/* Monthly Report Publishing Sheet */}
      <BottomSheet
        open={reportSheetOpen}
        onClose={() => setReportSheetOpen(false)}
        title="মাসিক আর্থিক রিপোর্ট প্রকাশ"
        subtitle="শুধু নিজ ক্লাবের প্রাইভেট ফিড ও চ্যাটে প্রকাশিত হবে"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="report-month-input" className="text-xs font-bold text-[#10231C]">
              মাস নির্বাচন করুন
            </label>
            <input
              id="report-month-input"
              type="month"
              value={reportMonth}
              onChange={(e) => {
                if (e.target.value) setReportMonth(e.target.value);
              }}
              className="min-h-[42px] rounded-xl border border-[#065F46]/20 bg-white px-3 text-sm font-semibold text-[#10231C]"
            />
          </div>

          {liveReportPreview && (
            <MonthlyReportChartCard
              data={liveReportPreview}
              clubName={clubNameBn}
            />
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-[#47635A]">
              সংক্ষিপ্ত মন্তব্য (ঐচ্ছিক)
            </label>
            <textarea
              rows={2}
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="যেমন: এই মাসের সকল আয়-ব্যয় ও চাঁদার হিসাব চূড়ান্ত হয়েছে।"
              className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={reportPublishing || !liveReportPreview}
              onClick={() => void handlePublishMonthlyReport()}
              className="tap-scale inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#065F46] to-[#059669] px-4 text-xs font-bold text-white shadow-sm disabled:opacity-55"
            >
              <Lock className="h-4 w-4" />
              <span>{reportPublishing ? 'প্রকাশ হচ্ছে…' : 'নিজ ফিডে প্রকাশ করুন'}</span>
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
                {reportChatBusyId === 'preview' ? 'পাঠানো হচ্ছে…' : 'ক্লাব চ্যাটে পাঠান'}
              </span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
