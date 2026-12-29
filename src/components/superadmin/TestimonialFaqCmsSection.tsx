import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  GripVertical,
  HelpCircle,
  MessageSquareQuote,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
  XCircle,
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
  writeBatch,
} from 'firebase/firestore';
import { useEffect } from 'react';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import type { ClubRecord } from '../../types/platform';
import type { PlatformCmsItem, ReviewModerationStatus } from '../../types/features2';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminCard,
  AdminConfirmModal,
  AdminEmptyState,
  AdminToggleSwitch,
} from './AdminUI';

interface Props {
  adminUid: string;
  clubs?: ClubRecord[];
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const FAQ_AUDIENCE_OPTIONS = [
  { value: 'all', label: 'সবাই (ল্যান্ডিং ও হেল্প)' },
  { value: 'committee', label: 'শুধু কমিটি ও মডারেটর' },
  { value: 'member', label: 'শুধু সাধারণ সদস্য' },
] as const;

const FAQ_AUDIENCE_LABEL: Record<string, string> = {
  all: 'সবাই',
  committee: 'কমিটি',
  member: 'সদস্য',
};

const REVIEW_STATUS_META: Record<
  ReviewModerationStatus,
  { label: string; badgeCls: string }
> = {
  pending: {
    label: 'অপেক্ষমাণ',
    badgeCls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  },
  approved: {
    label: 'অনুমোদিত',
    badgeCls: 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  rejected: {
    label: 'বাতিল',
    badgeCls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
};

export function TestimonialFaqCmsSection({ adminUid, clubs = [], onLogAudit, onToast }: Props) {
  const [subTab, setSubTab] = useState<'reviews' | 'faq'>('reviews');
  const [items, setItems] = useState<PlatformCmsItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Review state
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewModerationStatus>('all');
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [revAuthor, setRevAuthor] = useState('');
  const [revClubId, setRevClubId] = useState('');
  const [revSubtitle, setRevSubtitle] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revBody, setRevBody] = useState('');

  // FAQ state
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [faqCategory, setFaqCategory] = useState<'all' | 'committee' | 'member'>('all');
  const [dragFaqId, setDragFaqId] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<PlatformCmsItem | null>(null);

  useEffect(() => {
    return onSnapshot(
      query(collection(db, 'platformCmsItems'), limit(120)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PlatformCmsItem);
        list.sort((a, b) => (a.order || 0) - (b.order || 0));
        setItems(list);
      },
      () => setItems([]),
    );
  }, []);

  const reviews = useMemo(
    () =>
      items
        .filter((i) => i.kind === 'testimonial')
        .map((r) => ({
          ...r,
          moderationStatus: r.moderationStatus || ('pending' as ReviewModerationStatus),
          rating: Math.max(1, Math.min(5, Number(r.rating || 5))),
        })),
    [items],
  );

  const faqs = useMemo(
    () =>
      items
        .filter((i) => i.kind === 'faq')
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [items],
  );

  const reviewStats = useMemo(() => {
    const approved = reviews.filter((r) => r.moderationStatus === 'approved');
    const total = approved.length;
    const sum = approved.reduce((s, r) => s + (r.rating || 5), 0);
    const avg = total > 0 ? sum / total : 0;
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    approved.forEach((r) => {
      const k = Math.max(1, Math.min(5, Math.round(r.rating || 5)));
      counts[k] = (counts[k] || 0) + 1;
    });
    return {
      totalAll: reviews.length,
      pendingCount: reviews.filter((r) => r.moderationStatus === 'pending').length,
      approvedCount: total,
      rejectedCount: reviews.filter((r) => r.moderationStatus === 'rejected').length,
      avg,
      counts,
    };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (reviewFilter === 'all') return reviews;
    return reviews.filter((r) => r.moderationStatus === reviewFilter);
  }, [reviews, reviewFilter]);

  // Review actions
  const handleAddReview = async () => {
    if (!revAuthor.trim() || !revBody.trim()) {
      onToast('error', 'রিভিউদাতার নাম ও মতামত লিখুন।');
      return;
    }
    const chosenClub = clubs.find((c) => c.id === revClubId);
    const finalSubtitle = revSubtitle.trim() || chosenClub?.nameBn || '';
    setSaving(true);
    try {
      const ref = doc(collection(db, 'platformCmsItems'));
      await setDoc(ref, {
        id: ref.id,
        kind: 'testimonial',
        title: revAuthor.trim().slice(0, 200),
        subtitle: finalSubtitle.slice(0, 160),
        body: revBody.trim().slice(0, 1500),
        rating: revRating,
        moderationStatus: 'pending',
        featured: false,
        active: false,
        clubId: chosenClub?.id || '',
        order: reviews.length + 1,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit('ক্লাব রিভিউ যোগ (অপেক্ষমাণ)', ref.id, revAuthor.trim(), finalSubtitle || 'রিভিউ কিউ');
      setRevAuthor('');
      setRevClubId('');
      setRevSubtitle('');
      setRevRating(5);
      setRevBody('');
      setReviewFormOpen(false);
      onToast('success', 'রিভিউ অপেক্ষমাণ তালিকায় যুক্ত হয়েছে। অনুমোদন করলে ল্যান্ডিংয়ে দেখাবে।');
    } catch {
      onToast('error', 'রিভিউ সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleModerateReview = async (
    item: PlatformCmsItem,
    nextStatus: ReviewModerationStatus,
  ) => {
    setBusyId(item.id);
    try {
      const nextActive = nextStatus === 'approved';
      await updateDoc(doc(db, 'platformCmsItems', item.id), {
        moderationStatus: nextStatus,
        active: nextActive,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        nextStatus === 'approved' ? 'রিভিউ অনুমোদন' : 'রিভিউ বাতিল',
        item.id,
        item.title,
        nextStatus === 'approved' ? 'ল্যান্ডিংয়ে প্রকাশিত' : 'প্রকাশ বাতিল',
      );
      onToast(
        'success',
        nextStatus === 'approved'
          ? 'রিভিউ অনুমোদিত হয়েছে ও ল্যান্ডিংয়ে দেখাবে।'
          : 'রিভিউ বাতিল করা হয়েছে।',
      );
    } catch {
      onToast('error', 'রিভিউ আপডেট করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeaturedReview = async (item: PlatformCmsItem) => {
    const nextFeatured = !item.featured;
    setBusyId(item.id);
    try {
      await updateDoc(doc(db, 'platformCmsItems', item.id), {
        featured: nextFeatured,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        nextFeatured ? 'রিভিউ ফিচার্ড' : 'রিভিউ ফিচার্ড সরানো',
        item.id,
        item.title,
        nextFeatured ? 'শীর্ষ তালিকায় প্রদর্শিত' : 'সাধারণ ক্রমে ফেরত',
      );
      onToast('success', nextFeatured ? 'রিভিউটি ফিচার্ড করা হয়েছে।' : 'ফিচার্ড তালিকা থেকে সরানো হয়েছে।');
    } catch {
      onToast('error', 'ফিচার্ড পরিবর্তন করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  // FAQ actions
  const resetFaqForm = () => {
    setEditingFaqId(null);
    setFaqQ('');
    setFaqA('');
    setFaqCategory('all');
  };

  const handleSaveFaq = async () => {
    if (!faqQ.trim() || !faqA.trim()) {
      onToast('error', 'প্রশ্ন ও উত্তর উভয়ই লিখুন।');
      return;
    }
    setSaving(true);
    try {
      if (editingFaqId) {
        await updateDoc(doc(db, 'platformCmsItems', editingFaqId), {
          title: faqQ.trim().slice(0, 200),
          body: faqA.trim().slice(0, 1500),
          category: faqCategory,
          subtitle: FAQ_AUDIENCE_LABEL[faqCategory] || 'সবাই',
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        });
        await onLogAudit('FAQ হালনাগাদ', editingFaqId, faqQ.trim(), 'ল্যান্ডিং ও হেল্প সিঙ্ক');
        onToast('success', 'প্রশ্নোত্তর হালনাগাদ হয়েছে।');
      } else {
        const ref = doc(collection(db, 'platformCmsItems'));
        await setDoc(ref, {
          id: ref.id,
          kind: 'faq',
          title: faqQ.trim().slice(0, 200),
          body: faqA.trim().slice(0, 1500),
          category: faqCategory,
          subtitle: FAQ_AUDIENCE_LABEL[faqCategory] || 'সবাই',
          order: faqs.length + 1,
          active: true,
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        });
        await onLogAudit('নতুন FAQ যোগ', ref.id, faqQ.trim(), 'ল্যান্ডিং ও হেল্প সিঙ্ক');
        onToast('success', 'নতুন প্রশ্নোত্তর যুক্ত হয়েছে।');
      }
      resetFaqForm();
    } catch {
      onToast('error', 'FAQ সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFaqPublish = async (faq: PlatformCmsItem, nextActive: boolean) => {
    setBusyId(faq.id);
    try {
      await updateDoc(doc(db, 'platformCmsItems', faq.id), {
        active: nextActive,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        nextActive ? 'FAQ প্রকাশ' : 'FAQ লুকানো',
        faq.id,
        faq.title,
        nextActive ? 'ল্যান্ডিং ও হেল্পে দৃশ্যমান' : 'সাময়িক লুকানো',
      );
      onToast('success', nextActive ? 'প্রশ্নোত্তর প্রকাশিত হয়েছে।' : 'প্রশ্নোত্তর লুকানো হয়েছে।');
    } catch {
      onToast('error', 'অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const persistFaqOrder = async (reordered: PlatformCmsItem[]) => {
    const batch = writeBatch(db);
    reordered.forEach((item, index) => {
      batch.update(doc(db, 'platformCmsItems', item.id), {
        order: index + 1,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    await onLogAudit('FAQ ক্রম পরিবর্তন', 'faq_order', 'প্রশ্নোত্তর তালিকা', `${toBanglaDigits(reordered.length)}টি আইটেম`);
  };

  const handleReorderMove = async (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= faqs.length) return;
    const next = [...faqs];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setItems((prev) => {
      const others = prev.filter((p) => p.kind !== 'faq');
      return [...others, ...next.map((f, i) => ({ ...f, order: i + 1 }))];
    });
    try {
      await persistFaqOrder(next);
      onToast('success', 'প্রশ্নোত্তরের ক্রম সংরক্ষিত হয়েছে।');
    } catch {
      onToast('error', 'ক্রম সংরক্ষণ করা যায়নি।');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteDoc(doc(db, 'platformCmsItems', deleteTarget.id));
      await onLogAudit(
        deleteTarget.kind === 'faq' ? 'FAQ মুছুন' : 'রিভিউ মুছুন',
        deleteTarget.id,
        deleteTarget.title,
        'স্থায়ীভাবে অপসারণ',
      );
      if (editingFaqId === deleteTarget.id) resetFaqForm();
      setDeleteTarget(null);
      onToast('success', 'মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'মুছে ফেলা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Segmented Sub-Tab Switcher */}
      <div className={`${ADMIN_CARD_CLS} flex flex-wrap items-center justify-between gap-2 p-2`}>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSubTab('reviews')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
              subTab === 'reviews'
                ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <MessageSquareQuote className="h-4 w-4" />
            <span>রিভিউ মডারেশন ({toBanglaDigits(reviews.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('faq')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
              subTab === 'faq'
                ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
            <span>সচরাচর জিজ্ঞাসা ({toBanglaDigits(faqs.length)})</span>
          </button>
        </div>

        {subTab === 'reviews' && (
          <button
            type="button"
            onClick={() => setReviewFormOpen((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#059669]/30 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
          >
            {reviewFormOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{reviewFormOpen ? 'বন্ধ করুন' : 'নতুন রিভিউ যোগ'}</span>
          </button>
        )}
      </div>

      {/* REVIEWS MODERATION TAB */}
      {subTab === 'reviews' && (
        <div className="space-y-4">
          {/* Rating Summary + Filter Bar */}
          <AdminCard className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-12">
            <div className="flex items-center gap-4 lg:col-span-5">
              <div className="flex h-20 w-24 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                <span className="text-2xl font-bold tabular-nums">
                  {reviewStats.approvedCount > 0
                    ? toBanglaDigits(reviewStats.avg.toFixed(1))
                    : '—'}
                </span>
                <div className="mt-1 flex items-center gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-3 w-3 ${
                        i < Math.round(reviewStats.avg)
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-emerald-900/20 dark:text-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#10231C] dark:text-white">
                  অনুমোদিত গড় রেটিং
                </p>
                <p className="text-[#47635A] tabular-nums dark:text-slate-400">
                  অনুমোদিত: {toBanglaDigits(reviewStats.approvedCount)} · অপেক্ষমাণ:{' '}
                  {toBanglaDigits(reviewStats.pendingCount)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 lg:col-span-7">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviewStats.counts[star] || 0;
                const pct =
                  reviewStats.approvedCount > 0
                    ? Math.round((count / reviewStats.approvedCount) * 100)
                    : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-[11px] tabular-nums">
                    <span className="w-8 font-bold text-[#10231C] dark:text-slate-200">
                      {toBanglaDigits(star)}★
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#F1F5F3] dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-semibold text-[#47635A] dark:text-slate-400">
                      {toBanglaDigits(count)}
                    </span>
                  </div>
                );
              })}
            </div>
          </AdminCard>

          {/* Optional Add Verified Club Review */}
          {reviewFormOpen && (
            <AdminCard className="space-y-3 p-4 sm:p-5">
              <span className="text-sm font-bold text-[#10231C] dark:text-white">
                ক্লাব রিভিউ যোগ করুন
              </span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                    দাতার নাম *
                  </label>
                  <input
                    type="text"
                    value={revAuthor}
                    onChange={(e) => setRevAuthor(e.target.value)}
                    placeholder="নাম ও পদবি"
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                    ক্লাব নির্বাচন
                  </label>
                  <select
                    value={revClubId}
                    onChange={(e) => setRevClubId(e.target.value)}
                    className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
                  >
                    <option value="">ক্লাব বেছে নিন</option>
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nameBn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                    পরিচয় / ক্লাবের নাম
                  </label>
                  <input
                    type="text"
                    value={revSubtitle}
                    onChange={(e) => setRevSubtitle(e.target.value)}
                    placeholder="ক্লাব ও পদবি"
                    className={`${ADMIN_INPUT_CLS} !text-xs`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                    তারকা রেটিং
                  </label>
                  <div className="flex min-h-[42px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 dark:border-white/12 dark:bg-[#0D1C29]">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRevRating(n)}
                        aria-label={`${toBanglaDigits(n)} তারকা`}
                        className="p-0.5"
                      >
                        <Star
                          className={`h-4.5 w-4.5 ${
                            n <= revRating
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-slate-300 dark:text-white/20'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                  মতামতের লেখা *
                </label>
                <textarea
                  rows={2}
                  value={revBody}
                  onChange={(e) => setRevBody(e.target.value)}
                  className={`${ADMIN_INPUT_CLS} !min-h-[76px] p-3 !text-xs`}
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewFormOpen(false)}
                  className="min-h-[38px] rounded-xl border border-slate-200 px-4 text-xs font-bold text-[#47635A] dark:border-white/15 dark:text-slate-300"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAddReview()}
                  className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে…' : 'অপেক্ষমাণ হিসেবে যোগ করুন'}
                </button>
              </div>
            </AdminCard>
          )}

          {/* Queue Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `সব (${toBanglaDigits(reviewStats.totalAll)})`],
                ['pending', `অপেক্ষমাণ (${toBanglaDigits(reviewStats.pendingCount)})`],
                ['approved', `অনুমোদিত (${toBanglaDigits(reviewStats.approvedCount)})`],
                ['rejected', `বাতিল (${toBanglaDigits(reviewStats.rejectedCount)})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setReviewFilter(id)}
                className={`min-h-[34px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                  reviewFilter === id
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#47635A] hover:text-[#10231C] dark:border-white/12 dark:bg-[#0B1722] dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Review Moderation List */}
          {filteredReviews.length === 0 ? (
            <AdminEmptyState
              icon={MessageSquareQuote}
              title="কোনো ক্লাব রিভিউ নেই"
            />
          ) : (
            <div className="space-y-3">
              {filteredReviews.map((rev) => {
                const stMeta = REVIEW_STATUS_META[rev.moderationStatus || 'pending'];
                const busy = busyId === rev.id;
                return (
                  <AdminCard key={rev.id} className="space-y-3 p-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#10231C] dark:text-white">
                            {rev.title}
                          </span>
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${stMeta.badgeCls}`}>
                            {stMeta.label}
                          </span>
                          {rev.featured && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-300">
                              <Sparkles className="h-3 w-3" /> ফিচার্ড
                            </span>
                          )}
                        </div>
                        {rev.subtitle && (
                          <p className="text-[11px] font-semibold text-[#059669] dark:text-emerald-400">
                            {rev.subtitle}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5" aria-label={`${toBanglaDigits(rev.rating || 5)} তারকা`}>
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`h-3.5 w-3.5 ${
                              idx < (rev.rating || 5)
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-200 dark:text-white/15'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <p className="leading-relaxed text-[#10231C] dark:text-slate-200">
                      “{rev.body}”
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2.5 dark:border-white/8">
                      <div className="flex flex-wrap items-center gap-2">
                        {rev.moderationStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleModerateReview(rev, 'approved')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#059669] px-3 text-[11px] font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> অনুমোদন করুন
                          </button>
                        )}
                        {rev.moderationStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleModerateReview(rev, 'rejected')}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                          >
                            <XCircle className="h-3.5 w-3.5" /> বাতিল করুন
                          </button>
                        )}
                        {rev.moderationStatus === 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleFeaturedReview(rev)}
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-3 text-[11px] font-bold disabled:opacity-50 ${
                              rev.featured
                                ? 'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-200'
                                : 'border-[#10231C]/12 bg-white text-[#10231C] hover:bg-slate-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-slate-200'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{rev.featured ? 'ফিচার্ড সরান' : 'ফিচার্ড করুন'}</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleteTarget(rev)}
                        aria-label="মুছে ফেলুন"
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> মুছুন
                      </button>
                    </div>
                  </AdminCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FAQ EDITOR TAB */}
      {subTab === 'faq' && (
        <div className="space-y-4">
          {/* Add / Edit FAQ Form */}
          <AdminCard className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#10231C] dark:text-white">
                {editingFaqId ? 'প্রশ্নোত্তর সম্পাদনা' : 'নতুন প্রশ্নোত্তর যোগ'}
              </span>
              {editingFaqId && (
                <button
                  type="button"
                  onClick={resetFaqForm}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-[#47635A] dark:border-white/12 dark:text-slate-300"
                >
                  <X className="h-3.5 w-3.5" /> বাতিল
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                  প্রশ্ন *
                </label>
                <input
                  type="text"
                  value={faqQ}
                  onChange={(e) => setFaqQ(e.target.value)}
                  placeholder="প্রশ্ন লিখুন"
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                  দর্শক / বিভাগ
                </label>
                <select
                  value={faqCategory}
                  onChange={(e) => setFaqCategory(e.target.value as 'all' | 'committee' | 'member')}
                  className={`${ADMIN_INPUT_CLS} !text-xs font-semibold`}
                >
                  {FAQ_AUDIENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                উত্তর *
              </label>
              <textarea
                rows={3}
                value={faqA}
                onChange={(e) => setFaqA(e.target.value)}
                placeholder="বিস্তারিত উত্তর লিখুন"
                className={`${ADMIN_INPUT_CLS} !min-h-[82px] p-3 !text-xs`}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveFaq()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] px-5 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
              >
                {editingFaqId ? <Edit3 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>
                  {saving ? 'সংরক্ষণ হচ্ছে…' : editingFaqId ? 'আপডেট করুন' : 'প্রশ্নোত্তর যোগ করুন'}
                </span>
              </button>
            </div>
          </AdminCard>

          {/* Drag-and-drop Reorderable FAQ List */}
          {faqs.length === 0 ? (
            <AdminEmptyState
              icon={HelpCircle}
              title="এখনো কোনো প্রশ্নোত্তর যোগ করা হয়নি"
            />
          ) : (
            <div className="space-y-2">
              {faqs.map((faq, idx) => {
                const busy = busyId === faq.id;
                const audience = faq.category || 'all';
                return (
                  <div
                    key={faq.id}
                    draggable
                    onDragStart={() => setDragFaqId(faq.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragFaqId || dragFaqId === faq.id) return;
                      const from = faqs.findIndex((f) => f.id === dragFaqId);
                      const to = idx;
                      setDragFaqId(null);
                      if (from >= 0) void handleReorderMove(from, to);
                    }}
                    className={`${ADMIN_CARD_CLS} flex flex-col gap-3 p-4 text-xs transition-all sm:flex-row sm:items-start sm:justify-between ${
                      dragFaqId === faq.id ? 'opacity-60 ring-2 ring-[#059669]' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        title="টেনে ক্রম বদলান"
                        className="mt-0.5 flex h-7 w-6 shrink-0 cursor-grab items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 active:cursor-grabbing dark:text-slate-400 dark:hover:bg-white/10"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#ECFDF5] px-1.5 text-[10px] font-bold tabular-nums text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                            {toBanglaDigits(idx + 1)}
                          </span>
                          <span className="text-sm font-bold text-[#10231C] dark:text-white">
                            {faq.title}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#47635A] dark:bg-white/10 dark:text-slate-300">
                            {FAQ_AUDIENCE_LABEL[audience] || faq.subtitle || 'সবাই'}
                          </span>
                        </div>
                        <p className="leading-relaxed text-[#47635A] dark:text-slate-300">
                          {faq.body}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                      <div className="flex items-center gap-1 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] px-2 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleReorderMove(idx, idx - 1)}
                          aria-label="উপরে তুলুন"
                          className="flex h-6 w-6 items-center justify-center rounded text-[#47635A] hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-white/10"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === faqs.length - 1}
                          onClick={() => void handleReorderMove(idx, idx + 1)}
                          aria-label="নিচে নামান"
                          className="flex h-6 w-6 items-center justify-center rounded text-[#47635A] hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-white/10"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] px-2.5 py-1 dark:border-white/10 dark:bg-white/[0.04]">
                        <span className="text-[11px] font-semibold text-[#47635A] dark:text-slate-300">
                          {faq.active ? 'প্রকাশিত' : 'লুকানো'}
                        </span>
                        <AdminToggleSwitch
                          checked={Boolean(faq.active)}
                          disabled={busy}
                          onChange={(next) => void handleToggleFaqPublish(faq, next)}
                          ariaLabel={`${faq.title} প্রকাশ`}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingFaqId(faq.id);
                          setFaqQ(faq.title);
                          setFaqA(faq.body);
                          setFaqCategory((faq.category as 'all' | 'committee' | 'member') || 'all');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        aria-label="সম্পাদনা"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#10231C]/12 bg-white text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleteTarget(faq)}
                        aria-label="মুছে ফেলুন"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation */}
      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'faq' ? 'প্রশ্নোত্তর মুছবেন?' : 'রিভিউ মুছবেন?'}
        message={deleteTarget ? `“${deleteTarget.title}” স্থায়ীভাবে মুছে ফেলা হবে।` : ''}
        confirmText="মুছে ফেলুন"
        tone="danger"
        busy={Boolean(busyId)}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
