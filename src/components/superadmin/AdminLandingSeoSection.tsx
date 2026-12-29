import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  Lock,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { BanglaDateInput } from '../BanglaDateInput';
import { BrandMark } from '../BrandMark';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { compressOgImageToDataUrl } from '../../lib/image';
import {
  type AnnouncementBarColor,
  DEFAULT_ANNOUNCEMENT_BAR,
  DEFAULT_LANDING_SECTIONS,
  DEFAULT_PLATFORM_SETTINGS,
  type LandingSectionKey,
  type LandingVersionSnapshot,
  type PlatformSettings,
} from '../../types/platform';
import defaultHeroBanner from '../../assets/images/landing_hero_banner_1798298561847.webp';
import { LandingLivePreviewPane } from './LandingLivePreviewPane';
import {
  ADMIN_CARD_CLS,
  ADMIN_INPUT_CLS,
  AdminCard,
  AdminConfirmModal,
  AdminToggleSwitch,
} from './AdminUI';

interface Props {
  platformSettings: PlatformSettings;
  platformLogoUrl: string | null;
  platformHeroBannerUrl: string | null;
  platformOgImageUrl: string | null;
  adminUid: string;
  adminName: string;
  onOpenPlatformSettings: () => void;
  onWriteAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onInvalidateSeo: () => Promise<{ invalidatedAt?: string } | void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

type EditorTab = 'sections' | 'announcement' | 'seo' | 'versions';

const SECTION_LABELS: Array<{ key: LandingSectionKey; label: string; gatedBySell?: boolean }> = [
  { key: 'hero', label: 'হিরো সেকশন' },
  { key: 'features', label: 'ফিচার ও মডিউল' },
  { key: 'howItWorks', label: 'কীভাবে চলে ও ক্লাবের ধরন' },
  { key: 'demoCta', label: 'ডেমো ব্যানার ও চূড়ান্ত CTA' },
  { key: 'pricing', label: 'প্যাকেজ ও মূল্য তালিকা', gatedBySell: true },
  { key: 'testimonials', label: 'ক্লাব রিভিউ সেকশন' },
  { key: 'faq', label: 'সাধারণ প্রশ্নোত্তর (FAQ)' },
  { key: 'footer', label: 'ফুটার ও যোগাযোগ' },
];

const ANNOUNCEMENT_COLORS: Array<{ id: AnnouncementBarColor; label: string; swatch: string }> = [
  { id: 'emerald', label: 'সবুজ', swatch: 'bg-[#059669]' },
  { id: 'amber', label: 'সোনালি', swatch: 'bg-amber-500' },
  { id: 'sky', label: 'নীল', swatch: 'bg-sky-600' },
  { id: 'rose', label: 'লালচে', swatch: 'bg-rose-600' },
];

function extractDomainLabel(rawUrl: string): string {
  const clean = rawUrl.trim();
  if (!clean) return 'clubmanager-bd.web.app';
  try {
    return new URL(clean.startsWith('http') ? clean : `https://${clean}`).hostname;
  } catch {
    return 'clubmanager-bd.web.app';
  }
}

function normalizeDraft(src: PlatformSettings): PlatformSettings {
  return {
    ...DEFAULT_PLATFORM_SETTINGS,
    ...src,
    landingSections: {
      ...DEFAULT_LANDING_SECTIONS,
      ...(src.landingSections || {}),
    },
    announcementBar: {
      ...DEFAULT_ANNOUNCEMENT_BAR,
      ...(src.announcementBar || {}),
    },
  };
}

function buildEditableSubset(s: PlatformSettings): Partial<PlatformSettings> {
  return {
    landingEnabled: s.landingEnabled,
    landingOffTitle: s.landingOffTitle,
    landingOffMessage: s.landingOffMessage,
    landingHeroEyebrow: s.landingHeroEyebrow,
    landingHeroCtaLabel: s.landingHeroCtaLabel,
    landingMemberFreeNote: s.landingMemberFreeNote,
    landingAboutTitle: s.landingAboutTitle,
    landingAboutBody: s.landingAboutBody,
    landingUpdateNote: s.landingUpdateNote,
    heroTitle: s.heroTitle,
    heroSubtitle: s.heroSubtitle,
    landingSections: { ...DEFAULT_LANDING_SECTIONS, ...(s.landingSections || {}) },
    announcementBar: { ...DEFAULT_ANNOUNCEMENT_BAR, ...(s.announcementBar || {}) },
    seoTitle: s.seoTitle,
    seoDescription: s.seoDescription,
    seoKeywords: s.seoKeywords,
    canonicalUrl: s.canonicalUrl,
    ogTitle: s.ogTitle || '',
    ogDescription: s.ogDescription || '',
  };
}

export function AdminLandingSeoSection({
  platformSettings,
  platformLogoUrl,
  platformHeroBannerUrl,
  platformOgImageUrl,
  adminUid,
  adminName,
  onOpenPlatformSettings,
  onWriteAudit,
  onInvalidateSeo,
  onToast,
}: Props) {
  const [editorTab, setEditorTab] = useState<EditorTab>('sections');
  const [draft, setDraft] = useState<PlatformSettings>(() => normalizeDraft(platformSettings));
  const [highlighted, setHighlighted] = useState<LandingSectionKey | 'announcement' | null>(null);
  const [landingUnlock, setLandingUnlock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seoRefreshing, setSeoRefreshing] = useState(false);
  const [versions, setVersions] = useState<LandingVersionSnapshot[]>([]);
  const [rollbackTarget, setRollbackTarget] = useState<LandingVersionSnapshot | null>(null);
  const ogInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);

  const savedNormalized = useMemo(() => normalizeDraft(platformSettings), [platformSettings]);

  const isDirty = useMemo(
    () =>
      JSON.stringify(buildEditableSubset(draft)) !==
      JSON.stringify(buildEditableSubset(savedNormalized)),
    [draft, savedNormalized],
  );

  useEffect(() => {
    if (!isDirty) {
      setDraft(normalizeDraft(platformSettings));
    }
  }, [platformSettings, isDirty]);

  const loadVersions = async () => {
    try {
      const snap = await getDoc(doc(db, 'platformSettings', 'landingVersions'));
      if (snap.exists()) {
        const items = (snap.data() as { items?: LandingVersionSnapshot[] }).items;
        if (Array.isArray(items)) setVersions(items);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadVersions();
  }, []);

  const setupChecklist = useMemo(() => {
    const items = [
      {
        id: 'hero',
        label: 'হিরো শিরোনাম ও CTA ঠিক করুন',
        done: Boolean(savedNormalized.heroTitle?.trim() && savedNormalized.landingHeroCtaLabel?.trim()),
        tab: 'sections' as EditorTab,
      },
      {
        id: 'seo-meta',
        label: 'SEO টাইটেল ও Meta Description দিন',
        done: Boolean(savedNormalized.seoTitle?.trim() && savedNormalized.seoDescription?.trim()),
        tab: 'seo' as EditorTab,
      },
      {
        id: 'canonical',
        label: 'Canonical URL নির্ধারণ করুন',
        done: Boolean(savedNormalized.canonicalUrl?.trim()),
        tab: 'seo' as EditorTab,
      },
      {
        id: 'og-brand',
        label: 'অ্যাপ লোগো বা কাস্টম OG ছবি সেট করুন',
        done: Boolean(platformOgImageUrl || platformLogoUrl),
        tab: 'seo' as EditorTab,
      },
    ];
    return items;
  }, [savedNormalized, platformOgImageUrl, platformLogoUrl]);

  const incompleteItems = setupChecklist.filter((i) => !i.done);
  const showChecklist = !savedNormalized.landingChecklistDismissed && incompleteItems.length > 0;

  const dismissChecklist = async () => {
    setDraft((p) => ({ ...p, landingChecklistDismissed: true }));
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { landingChecklistDismissed: true, updatedBy: adminUid, updatedAt: serverTimestamp() },
        { merge: true },
      );
    } catch {
      // non-blocking
    }
  };

  const pushVersionSnapshot = async (summary: string, snapshotData: Partial<PlatformSettings>) => {
    const nextEntry: LandingVersionSnapshot = {
      id: `v_${Date.now()}`,
      savedAt: new Date().toISOString(),
      savedByName: adminName || 'সুপার অ্যাডমিন',
      summary,
      data: snapshotData,
    };
    const nextList = [nextEntry, ...versions].slice(0, 10);
    setVersions(nextList);
    await setDoc(
      doc(db, 'platformSettings', 'landingVersions'),
      { items: nextList, updatedBy: adminUid, updatedAt: serverTimestamp() },
      { merge: true },
    ).catch(() => {});
  };

  const handleSaveAll = async (summaryLabel = 'ল্যান্ডিং ও SEO সংরক্ষণ') => {
    setSaving(true);
    try {
      const subset = buildEditableSubset(draft);
      const cleanSeoTitle =
        draft.seoTitle.trim() ||
        `${draft.appName.trim() || 'Club Manager'} — বাংলাদেশের ক্লাব ব্যবস্থাপনা অ্যাপ`;
      const nowIso = new Date().toISOString();

      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          ...subset,
          seoTitle: cleanSeoTitle,
          landingOffTitle: draft.landingOffTitle.trim() || DEFAULT_PLATFORM_SETTINGS.landingOffTitle,
          landingOffMessage:
            draft.landingOffMessage.trim() || DEFAULT_PLATFORM_SETTINGS.landingOffMessage,
          seoLastGeneratedAt: nowIso,
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      await pushVersionSnapshot(summaryLabel, subset);
      await onWriteAudit('ল্যান্ডিং ও SEO হালনাগাদ', 'landing_seo', cleanSeoTitle, summaryLabel);
      await onInvalidateSeo();
      setLandingUnlock(false);
      onToast('success', 'ল্যান্ডিং পেজ ও SEO পরিবর্তন সংরক্ষিত হয়েছে।');
    } catch {
      onToast('error', 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraft(normalizeDraft(platformSettings));
    setLandingUnlock(false);
    onToast('success', 'অসংরক্ষিত পরিবর্তন বাতিল করা হয়েছে।');
  };

  const handleRollback = async () => {
    if (!rollbackTarget) return;
    setSaving(true);
    try {
      const restored = normalizeDraft({
        ...platformSettings,
        ...rollbackTarget.data,
      });
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        {
          ...buildEditableSubset(restored),
          seoLastGeneratedAt: new Date().toISOString(),
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setDraft(restored);
      await pushVersionSnapshot(
        `পূর্বাবস্থায় ফেরত: ${rollbackTarget.summary}`,
        buildEditableSubset(restored),
      );
      await onWriteAudit(
        'ল্যান্ডিং সংস্করণ রোলব্যাক',
        rollbackTarget.id,
        rollbackTarget.summary,
        `সংস্করণ ফেরত (${new Date(rollbackTarget.savedAt).toLocaleString('bn-BD')})`,
      );
      await onInvalidateSeo();
      setRollbackTarget(null);
      onToast('success', 'নির্বাচিত সংস্করণ সফলভাবে ফিরিয়ে আনা হয়েছে।');
    } catch {
      onToast('error', 'সংস্করণ ফিরিয়ে আনা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleHeroBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressOgImageToDataUrl(file, 360000);
      await setDoc(doc(db, 'platformSettings', 'heroBanner'), {
        dataUrl,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasHeroBanner: true, updatedBy: adminUid, updatedAt: serverTimestamp() },
        { merge: true },
      );
      await onWriteAudit('হিরো ব্যানার আপলোড', 'heroBanner', 'হিরো ব্যানার', 'নতুন ব্যানার');
      onToast('success', 'হিরো ব্যানার আপলোড হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'হিরো ব্যানার আপলোড করা যায়নি।');
    }
  };

  const handleHeroBannerReset = async () => {
    try {
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasHeroBanner: false, updatedBy: adminUid, updatedAt: serverTimestamp() },
        { merge: true },
      );
      await onWriteAudit('হিরো ব্যানার রিসেট', 'heroBanner', 'ডিফল্ট ব্যানার', 'রিসেট');
      onToast('success', 'ডিফল্ট হিরো ব্যানারে ফিরে যাওয়া হয়েছে।');
    } catch {
      onToast('error', 'রিসেট করা যায়নি।');
    }
  };

  const handleOgUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressOgImageToDataUrl(file, 320000);
      await setDoc(doc(db, 'platformSettings', 'ogImage'), {
        dataUrl,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { hasOgImage: true, updatedBy: adminUid, updatedAt: serverTimestamp() },
        { merge: true },
      );
      await onWriteAudit('OG ছবি আপলোড', 'ogImage', 'SEO OG Image', 'সোশ্যাল শেয়ার ছবি');
      await onInvalidateSeo();
      onToast('success', 'OG শেয়ার ছবি আপলোড হয়েছে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'OG ছবি আপলোড করা যায়নি।');
    }
  };

  const handleManualSeoRefresh = async () => {
    setSeoRefreshing(true);
    try {
      const res = await onInvalidateSeo();
      const ts = (res && 'invalidatedAt' in res && res.invalidatedAt) || new Date().toISOString();
      await setDoc(
        doc(db, 'platformSettings', 'public'),
        { seoLastGeneratedAt: ts, updatedBy: adminUid, updatedAt: serverTimestamp() },
        { merge: true },
      );
      onToast('success', 'SEO ক্যাশ ও সাইটম্যাপ রিফ্রেশ হয়েছে।');
    } catch {
      onToast('error', 'রিফ্রেশ করা যায়নি।');
    } finally {
      setSeoRefreshing(false);
    }
  };

  const toggleSectionVisibility = (key: LandingSectionKey, nextVal: boolean) => {
    setHighlighted(key);
    setDraft((prev) => ({
      ...prev,
      landingSections: {
        ...DEFAULT_LANDING_SECTIONS,
        ...(prev.landingSections || {}),
        [key]: nextVal,
      },
    }));
  };

  const sectionsMap = { ...DEFAULT_LANDING_SECTIONS, ...(draft.landingSections || {}) };
  const bar = draft.announcementBar || DEFAULT_ANNOUNCEMENT_BAR;
  const ogPreviewUrl = platformOgImageUrl || platformLogoUrl || '';
  const ogPreviewDomain = extractDomainLabel(draft.canonicalUrl || platformSettings.canonicalUrl || '');
  const ogPreviewTitle =
    draft.ogTitle?.trim() || draft.seoTitle?.trim() || DEFAULT_PLATFORM_SETTINGS.seoTitle;
  const ogPreviewDesc =
    draft.ogDescription?.trim() ||
    draft.seoDescription?.trim() ||
    DEFAULT_PLATFORM_SETTINGS.seoDescription;

  return (
    <div className="space-y-4">
      {/* Top Action & Unsaved Indicator Bar */}
      <div
        className={`${ADMIN_CARD_CLS} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPlatformSettings}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-[#F7FAF8] px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>লোগো ও মূল সুইচ (সেটিংস)</span>
          </button>
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              অসংরক্ষিত পরিবর্তন আছে
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscard}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-bold text-[#47635A] hover:bg-slate-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" /> বাতিল করুন
            </button>
          )}
          <button
            type="button"
            disabled={saving || !isDirty}
            onClick={() => void handleSaveAll()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] px-4 text-xs font-bold text-white shadow-xs hover:from-[#047857] hover:to-[#065F46] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</span>
          </button>
        </div>
      </div>

      {/* Dismissible Setup Checklist (hidden once complete or dismissed) */}
      {showChecklist && (
        <AdminCard className="border-emerald-200/80 bg-[#F4FBF7] p-4 dark:border-emerald-500/25 dark:bg-emerald-950/20">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#064E3B] dark:text-emerald-300">
                ল্যান্ডিং ও SEO সেটআপ ({toBanglaDigits(setupChecklist.length - incompleteItems.length)}/
                {toBanglaDigits(setupChecklist.length)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => void dismissChecklist()}
              aria-label="চেকলিস্ট বন্ধ করুন"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#47635A] hover:bg-emerald-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {setupChecklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setEditorTab(item.tab)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  item.done
                    ? 'border-emerald-200 bg-white text-[#065F46] dark:border-emerald-500/25 dark:bg-[#0B1722] dark:text-emerald-300'
                    : 'border-amber-200 bg-white text-[#10231C] hover:border-[#059669] dark:border-amber-500/25 dark:bg-[#0B1722] dark:text-white'
                }`}
              >
                <span
                  className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ${
                    item.done
                      ? 'bg-[#059669] text-white'
                      : 'border border-amber-400 text-transparent'
                  }`}
                >
                  <Check className="h-3 w-3" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        </AdminCard>
      )}

      {/* Split Editor + Live Preview */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Controls */}
        <div className="space-y-4 xl:col-span-7">
          {/* Sub-navigation */}
          <div className={`${ADMIN_CARD_CLS} flex flex-wrap gap-1 p-1.5`}>
            {(
              [
                ['sections', 'সেকশন ও কনটেন্ট', Sparkles],
                ['announcement', 'ঘোষণা বার', Megaphone],
                ['seo', 'SEO ও OG', Globe],
                ['versions', 'সংস্করণ ইতিহাস', History],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEditorTab(id)}
                className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold transition-colors ${
                  editorTab === id
                    ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                    : 'text-[#47635A] hover:text-[#10231C] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Sub-tab 1: Sections & Content */}
          {editorTab === 'sections' && (
            <div className="space-y-4">
              {/* Read-only Identity Link Card (no duplicate inputs) */}
              <AdminCard className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <BrandMark logoUrl={platformLogoUrl} size="sm" className="!h-10 !w-10 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">
                      {savedNormalized.appName}
                    </p>
                    <p className="truncate text-xs text-[#47635A] dark:text-slate-400">
                      লোগো, Favicon, নাম ও মূল সুইচ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenPlatformSettings}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#059669]/30 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  সেটিংসে পরিবর্তন করুন →
                </button>
              </AdminCard>

              {/* Section Show/Hide Toggles */}
              <AdminCard className="space-y-3 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-[#10231C] dark:text-white">
                  সেকশন প্রদর্শন নিয়ন্ত্রণ
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SECTION_LABELS.filter((s) => !s.gatedBySell || draft.sellModeEnabled).map(
                    (sec) => {
                      const active = sectionsMap[sec.key] !== false;
                      return (
                        <div
                          key={sec.key}
                          onMouseEnter={() => setHighlighted(sec.key)}
                          onMouseLeave={() => setHighlighted(null)}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.03]"
                        >
                          <span className="text-xs font-bold text-[#10231C] dark:text-white">
                            {sec.label}
                          </span>
                          <AdminToggleSwitch
                            checked={active}
                            onChange={(next) => toggleSectionVisibility(sec.key, next)}
                            ariaLabel={sec.label}
                          />
                        </div>
                      );
                    },
                  )}
                </div>
              </AdminCard>

              {/* Hero & Page Copy */}
              <AdminCard className="space-y-3.5 p-4 sm:p-5">
                <h3 className="text-sm font-bold text-[#10231C] dark:text-white">
                  হিরো ও মূল কনটেন্ট
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      হিরো উপ-শিরোনাম
                    </label>
                    <input
                      type="text"
                      value={draft.landingHeroEyebrow}
                      onFocus={() => setHighlighted('hero')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, landingHeroEyebrow: e.target.value }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      CTA বাটনের লেখা
                    </label>
                    <input
                      type="text"
                      value={draft.landingHeroCtaLabel}
                      onFocus={() => setHighlighted('hero')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, landingHeroCtaLabel: e.target.value }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      হিরো শিরোনাম
                    </label>
                    <input
                      type="text"
                      value={draft.heroTitle}
                      onFocus={() => setHighlighted('hero')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) => setDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      হিরো বিবরণ
                    </label>
                    <textarea
                      rows={2}
                      value={draft.heroSubtitle}
                      onFocus={() => setHighlighted('hero')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) => setDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                      className={`${ADMIN_INPUT_CLS} !min-h-[68px] p-3 !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      সদস্যদের ফ্রি প্রতিশ্রুতি
                    </label>
                    <input
                      type="text"
                      value={draft.landingMemberFreeNote}
                      onFocus={() => setHighlighted('hero')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, landingMemberFreeNote: e.target.value }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      পরিচিতি শিরোনাম
                    </label>
                    <input
                      type="text"
                      value={draft.landingAboutTitle}
                      onFocus={() => setHighlighted('features')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, landingAboutTitle: e.target.value }))
                      }
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      পরিচিতি বিবরণ
                    </label>
                    <textarea
                      rows={3}
                      value={draft.landingAboutBody}
                      onFocus={() => setHighlighted('features')}
                      onBlur={() => setHighlighted(null)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, landingAboutBody: e.target.value }))
                      }
                      className={`${ADMIN_INPUT_CLS} !min-h-[82px] p-3 !text-xs`}
                    />
                  </div>
                </div>

                {/* Hero Banner Upload */}
                <div className="space-y-2 border-t border-[#10231C]/10 pt-3 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10231C] dark:text-white">
                      <ImageIcon className="h-3.5 w-3.5 text-[#059669]" /> হিরো ব্যানার ছবি
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        ref={heroInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleHeroBannerUpload}
                      />
                      <button
                        type="button"
                        onClick={() => heroInputRef.current?.click()}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#059669]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <Upload className="h-3.5 w-3.5" /> আপলোড
                      </button>
                      {platformSettings.hasHeroBanner && (
                        <button
                          type="button"
                          onClick={() => void handleHeroBannerReset()}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#47635A] dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200"
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> ডিফল্ট
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-[#F6FAF8] dark:border-white/10">
                    <img
                      src={platformHeroBannerUrl || defaultHeroBanner}
                      alt="হিরো ব্যানার"
                      className="aspect-[16/7] w-full max-w-md object-cover"
                    />
                  </div>
                </div>
              </AdminCard>

              {/* Public Landing ON/OFF Lock Control */}
              <AdminCard className="space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#10231C] dark:text-white">
                    পাবলিক ল্যান্ডিং চালু/বন্ধ
                  </span>
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      draft.landingEnabled
                        ? 'bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    {draft.landingEnabled ? 'চালু' : 'বন্ধ'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  {!landingUnlock ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#47635A] dark:text-slate-300">
                        <Lock className="h-3.5 w-3.5" /> লক করা আছে
                      </span>
                      <button
                        type="button"
                        onClick={() => setLandingUnlock(true)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#059669]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <Unlock className="h-3.5 w-3.5" /> আনলক
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5">
                        <AdminToggleSwitch
                          checked={draft.landingEnabled}
                          onChange={(next) => setDraft((p) => ({ ...p, landingEnabled: next }))}
                          ariaLabel="পাবলিক ল্যান্ডিং চালু"
                        />
                        <span className="text-xs font-bold text-[#10231C] dark:text-white">
                          পাবলিক ল্যান্ডিং পেজ চালু
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLandingUnlock(false)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#47635A] dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200"
                      >
                        <Lock className="h-3.5 w-3.5" /> লক করুন
                      </button>
                    </>
                  )}
                </div>

                {!draft.landingEnabled && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                        বন্ধ অবস্থার শিরোনাম
                      </label>
                      <input
                        type="text"
                        value={draft.landingOffTitle}
                        onChange={(e) => setDraft((p) => ({ ...p, landingOffTitle: e.target.value }))}
                        className={`${ADMIN_INPUT_CLS} !text-xs`}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                        বন্ধ অবস্থার বার্তা
                      </label>
                      <input
                        type="text"
                        value={draft.landingOffMessage}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, landingOffMessage: e.target.value }))
                        }
                        className={`${ADMIN_INPUT_CLS} !text-xs`}
                      />
                    </div>
                  </div>
                )}
              </AdminCard>
            </div>
          )}

          {/* Sub-tab 2: Announcement Bar */}
          {editorTab === 'announcement' && (
            <AdminCard className="space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#10231C] dark:text-white">
                  ল্যান্ডিং ঘোষণা বার
                </span>
                <AdminToggleSwitch
                  checked={Boolean(bar.enabled)}
                  onChange={(next) => {
                    setHighlighted('announcement');
                    setDraft((p) => ({
                      ...p,
                      announcementBar: { ...bar, enabled: next },
                    }));
                  }}
                  ariaLabel="ঘোষণা বার চালু/বন্ধ"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                  ঘোষণার লেখা
                </label>
                <input
                  type="text"
                  value={bar.text}
                  onFocus={() => setHighlighted('announcement')}
                  onBlur={() => setHighlighted(null)}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      announcementBar: { ...bar, text: e.target.value },
                    }))
                  }
                  placeholder="যেমন: নতুন ক্লাব নিবন্ধন এখন সবার জন্য সম্পূর্ণ ফ্রি"
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                  বাটন/লিংক URL (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={bar.linkUrl}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      announcementBar: { ...bar, linkUrl: e.target.value },
                    }))
                  }
                  placeholder="/create-club অথবা https://..."
                  className={`${ADMIN_INPUT_CLS} !text-xs`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                  রঙ
                </label>
                <div className="flex flex-wrap gap-2">
                  {ANNOUNCEMENT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setHighlighted('announcement');
                        setDraft((p) => ({
                          ...p,
                          announcementBar: { ...bar, color: c.id },
                        }));
                      }}
                      className={`inline-flex min-h-[36px] items-center gap-2 rounded-xl border px-3 text-xs font-bold ${
                        bar.color === c.id
                          ? 'border-[#059669] bg-emerald-50 text-[#065F46] dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-[#10231C]/12 bg-white text-[#47635A] dark:border-white/12 dark:bg-[#0B1722] dark:text-slate-300'
                      }`}
                    >
                      <span className={`h-3 w-3 rounded-full ${c.swatch}`} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                    শুরুর তারিখ (ঐচ্ছিক)
                  </label>
                  <BanglaDateInput
                    value={bar.startDate}
                    onChange={(v) =>
                      setDraft((p) => ({
                        ...p,
                        announcementBar: { ...bar, startDate: v },
                      }))
                    }
                    placeholder="দিন-মাস-বছর"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                    শেষের তারিখ (ঐচ্ছিক)
                  </label>
                  <BanglaDateInput
                    value={bar.endDate}
                    onChange={(v) =>
                      setDraft((p) => ({
                        ...p,
                        announcementBar: { ...bar, endDate: v },
                      }))
                    }
                    placeholder="দিন-মাস-বছর"
                  />
                </div>
              </div>
            </AdminCard>
          )}

          {/* Sub-tab 3: SEO & OG */}
          {editorTab === 'seo' && (
            <div className="space-y-4">
              <AdminCard className="space-y-3.5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#10231C] dark:text-white">
                    সার্চ ইঞ্জিন ও মেটাডাটা
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="/sitemap.xml"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-2.5 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                    >
                      sitemap.xml <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href="/robots.txt"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-2.5 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300"
                    >
                      robots.txt <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      disabled={seoRefreshing}
                      onClick={() => void handleManualSeoRefresh()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#059669]/25 bg-emerald-50 px-2.5 text-xs font-bold text-[#065F46] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <RefreshCw className={`h-3 w-3 ${seoRefreshing ? 'animate-spin' : ''}`} />
                      রিফ্রেশ
                    </button>
                  </div>
                </div>

                {savedNormalized.seoLastGeneratedAt && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#065F46] tabular-nums dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    সর্বশেষ হালনাগাদ:{' '}
                    {new Date(savedNormalized.seoLastGeneratedAt).toLocaleString('bn-BD')}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      SEO টাইটেল
                    </label>
                    <input
                      type="text"
                      value={draft.seoTitle}
                      onChange={(e) => setDraft((p) => ({ ...p, seoTitle: e.target.value }))}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      Canonical URL
                    </label>
                    <input
                      type="url"
                      value={draft.canonicalUrl}
                      onChange={(e) => setDraft((p) => ({ ...p, canonicalUrl: e.target.value }))}
                      placeholder="https://clubmanager-bd.web.app"
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      Meta Description
                    </label>
                    <textarea
                      rows={2}
                      value={draft.seoDescription}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, seoDescription: e.target.value }))
                      }
                      className={`${ADMIN_INPUT_CLS} !min-h-[68px] p-3 !text-xs`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      Keywords
                    </label>
                    <input
                      type="text"
                      value={draft.seoKeywords}
                      onChange={(e) => setDraft((p) => ({ ...p, seoKeywords: e.target.value }))}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                </div>
              </AdminCard>

              <AdminCard className="space-y-3.5 p-4 sm:p-5">
                <span className="text-sm font-bold text-[#10231C] dark:text-white">
                  OG সোশ্যাল শেয়ার কার্ড
                </span>
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      OG টাইটেল (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={draft.ogTitle || ''}
                      onChange={(e) => setDraft((p) => ({ ...p, ogTitle: e.target.value }))}
                      placeholder={draft.seoTitle}
                      className={`${ADMIN_INPUT_CLS} !text-xs`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#47635A] dark:text-slate-300">
                      OG বিবরণ (ঐচ্ছিক)
                    </label>
                    <textarea
                      rows={2}
                      value={draft.ogDescription || ''}
                      onChange={(e) => setDraft((p) => ({ ...p, ogDescription: e.target.value }))}
                      placeholder={draft.seoDescription}
                      className={`${ADMIN_INPUT_CLS} !min-h-[64px] p-3 !text-xs`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {ogPreviewUrl ? (
                      <img
                        src={ogPreviewUrl}
                        alt="OG"
                        className="h-10 w-16 rounded-lg border border-emerald-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-[#065F46]">
                        OG
                      </div>
                    )}
                    <div className="min-w-0 text-xs">
                      <p className="truncate font-bold text-[#10231C] dark:text-white">
                        {platformOgImageUrl ? 'কাস্টম OG ছবি' : 'ডিফল্ট (অ্যাপ লোগো)'}
                      </p>
                      <p className="text-[11px] text-[#47635A] dark:text-slate-400">১২০০×৬৩০</p>
                    </div>
                  </div>
                  <input
                    ref={ogInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleOgUpload}
                  />
                  <button
                    type="button"
                    onClick={() => ogInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#065F46] dark:border-white/12 dark:bg-white/[0.06] dark:text-emerald-300"
                  >
                    <Upload className="h-3.5 w-3.5" /> ছবি আপলোড
                  </button>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-white/10 dark:bg-[#0B1722]">
                  {ogPreviewUrl ? (
                    <img
                      src={ogPreviewUrl}
                      alt={ogPreviewTitle}
                      className="aspect-[1200/630] max-h-56 w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[1200/630] max-h-44 w-full flex-col items-center justify-center bg-gradient-to-br from-[#022C22] to-[#059669] px-6 text-center text-white">
                      <BrandMark size="md" />
                      <p className="mt-2 text-sm font-bold">{draft.appName}</p>
                    </div>
                  )}
                  <div className="border-t border-slate-100 p-3 dark:border-white/10">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#47635A] dark:text-slate-400">
                      {ogPreviewDomain}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm font-bold text-[#10231C] dark:text-white">
                      {ogPreviewTitle}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#47635A] dark:text-slate-300/80">
                      {ogPreviewDesc}
                    </p>
                  </div>
                </div>
              </AdminCard>
            </div>
          )}

          {/* Sub-tab 4: Version History */}
          {editorTab === 'versions' && (
            <AdminCard className="space-y-3 p-4 sm:p-5">
              <span className="text-sm font-bold text-[#10231C] dark:text-white">
                সংরক্ষিত সংস্করণ ({toBanglaDigits(versions.length)})
              </span>
              {versions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#10231C]/15 px-4 py-6 text-center text-xs text-[#47635A] dark:border-white/15 dark:text-slate-400">
                  এখনো কোনো সংরক্ষিত সংস্করণ নেই। পরিবর্তন সংরক্ষণ করলে এখানে ইতিহাস থাকবে।
                </p>
              ) : (
                <div className="space-y-2">
                  {versions.map((v, idx) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#10231C]/10 bg-[#F7FAF8] p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#10231C] dark:text-white">
                            {v.summary}
                          </span>
                          {idx === 0 && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                              সর্বশেষ
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                          {v.savedByName} · {new Date(v.savedAt).toLocaleString('bn-BD')}
                        </p>
                      </div>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setRollbackTarget(v)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#059669]/30 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-50 dark:border-emerald-400/30 dark:bg-white/[0.06] dark:text-emerald-300"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> ফিরিয়ে আনুন
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </AdminCard>
          )}
        </div>

        {/* Right: Sticky Live Preview */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-20">
            <LandingLivePreviewPane
              draft={draft}
              logoUrl={platformLogoUrl}
              heroBannerUrl={platformHeroBannerUrl}
              highlightedSection={highlighted}
            />
          </div>
        </div>
      </div>

      {/* Rollback Confirmation Modal */}
      <AdminConfirmModal
        open={Boolean(rollbackTarget)}
        title="পূর্বের সংস্করণে ফিরে যাবেন?"
        message={
          rollbackTarget
            ? `“${rollbackTarget.summary}” (${new Date(rollbackTarget.savedAt).toLocaleString(
                'bn-BD',
              )}) অবস্থার সেটিংস আবার চালু হবে।`
            : ''
        }
        confirmText="ফিরিয়ে আনুন"
        tone="warning"
        busy={saving}
        onConfirm={() => void handleRollback()}
        onCancel={() => setRollbackTarget(null)}
      />
    </div>
  );
}
