import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Droplets, HandHeart, Trees, X } from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { toBanglaDigits } from '../lib/format';
import {
  AidCaseStatus,
  SocialActivityType,
  type AidCaseRecord,
  type AidTemplatePreset,
  type SocialBloodGroup,
} from '../types/social';
import {
  AidCaseFormSheet,
  BloodNeedFormSheet,
  DonorFormSheet,
  HelpDonateSheet,
  SocialActivityFormSheet,
} from '../components/SocialFormSheets';
import { SocialAidTab } from '../components/social/SocialAidTab';
import {
  SocialActivitiesTab,
  type ActivityTemplatePreset,
} from '../components/social/SocialActivitiesTab';
import { SocialBloodTab } from '../components/social/SocialBloodTab';
import { SkeletonCards } from '../components/SkeletonCards';
import { Toast, type ToastMessage } from '../components/Toast';

export type SocialTab = 'donors' | 'aid' | 'activities';

const ONBOARDING_STORAGE_KEY = 'cm_social_onboarding_dismissed';

export function SocialHomePage({ tab }: { tab: SocialTab }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    activeDonors,
    activeBloodNeeds,
    aidCases,
    activities,
    loading,
  } = useSocial();

  const [donorSheetOpen, setDonorSheetOpen] = useState(false);
  const [bloodNeedSheetOpen, setBloodNeedSheetOpen] = useState(false);
  const [aidSheetOpen, setAidSheetOpen] = useState(false);
  const [selectedAidTemplate, setSelectedAidTemplate] = useState<AidTemplatePreset | null>(null);
  const [donateAidCase, setDonateAidCase] = useState<AidCaseRecord | null>(null);
  const [activitySheetOpen, setActivitySheetOpen] = useState(false);
  const [selectedActivityTemplate, setSelectedActivityTemplate] = useState<
    { title: string; type: SocialActivityType; details?: string } | null
  >(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const dismissOnboarding = () => {
    setOnboardingDismissed(true);
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  // URL-synced filters
  const selectedGroup = (searchParams.get('group') || '') as '' | SocialBloodGroup;
  const selectedUpazila = searchParams.get('upazila') || '';
  const searchQuery = searchParams.get('q') || '';
  const readyOnly = searchParams.get('ready') === '1';
  const aidStatusFilter = (searchParams.get('status') || AidCaseStatus.OPEN) as
    | 'all'
    | AidCaseStatus;
  const aidTypeFilter = searchParams.get('type') || '';
  const activityTypeFilter = searchParams.get('type') || '';

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const resetBloodFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('group');
    next.delete('upazila');
    next.delete('q');
    next.delete('ready');
    setSearchParams(next, { replace: true });
  };

  const isClubSocialEmpty =
    !loading &&
    activeDonors.length === 0 &&
    activeBloodNeeds.length === 0 &&
    aidCases.length === 0 &&
    activities.length === 0;

  const showOnboardingOnce = tab === 'donors' && isClubSocialEmpty && !onboardingDismissed;

  const openActivityModal = (tpl?: ActivityTemplatePreset) => {
    setSelectedActivityTemplate(
      tpl ? { title: tpl.title, type: tpl.type, details: tpl.details } : null,
    );
    setActivitySheetOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Slim Section Tab Switcher (per-tab headers live inside each tab) */}
      <nav
        aria-label="সামাজিক কাজের বিভাগ"
        className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#10231C]/10 bg-white p-1.5 shadow-sm"
      >
        <Link
          to="/social"
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-center text-[13px] font-bold transition tabular-nums ${
            tab === 'donors'
              ? 'bg-[#065F46] text-white shadow-sm'
              : 'text-[#47635A] hover:bg-[#F8FAF9]'
          }`}
        >
          <Droplets className="h-4 w-4 shrink-0" />
          <span className="truncate">রক্তদাতা ({toBanglaDigits(activeDonors.length)})</span>
        </Link>

        <Link
          to="/social/aid"
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-center text-[13px] font-bold transition tabular-nums ${
            tab === 'aid'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'text-[#47635A] hover:bg-[#F8FAF9]'
          }`}
        >
          <HandHeart className="h-4 w-4 shrink-0" />
          <span className="truncate">সাহায্য ({toBanglaDigits(aidCases.length)})</span>
        </Link>

        <Link
          to="/social/activities"
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-center text-[13px] font-bold transition tabular-nums ${
            tab === 'activities'
              ? 'bg-teal-700 text-white shadow-sm'
              : 'text-[#47635A] hover:bg-[#F8FAF9]'
          }`}
        >
          <Trees className="h-4 w-4 shrink-0" />
          <span className="truncate">কার্যক্রম ({toBanglaDigits(activities.length)})</span>
        </Link>
      </nav>

      {/* Dismissible First-Time Onboarding Guide — shown ONLY once on Donors tab for empty clubs */}
      {showOnboardingOnce && (
        <section className="rounded-[22px] border border-emerald-200 bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/50 p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#10231C]">
                আপনার ক্লাবের সামাজিক কাজ এখান থেকেই শুরু করুন
              </h2>
              <p className="mt-0.5 text-[12px] text-[#47635A]">
                তিনটি আলাদা বিভাগে রক্তদাতা নেটওয়ার্ক, মানবিক সাহায্য কেস ও সামাজিক কার্যক্রম পরিচালনা করুন।
              </p>
            </div>
            <button
              type="button"
              onClick={dismissOnboarding}
              aria-label="পরিচিতি কার্ড বন্ধ করুন"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#10231C]/10 bg-white text-[#5B7068] hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200/80 bg-white p-3">
              <Droplets className="h-4 w-4 text-[#059669]" />
              <p className="mt-1 text-[13px] font-bold text-[#10231C]">১. রক্তদাতা নেটওয়ার্ক</p>
              <p className="mt-0.5 text-[11px] text-[#5B7068]">
                গ্রুপ ও উপজেলা অনুযায়ী দাতার তালিকা ও জরুরি সমন্বয়।
              </p>
            </div>
            <Link
              to="/social/aid"
              className="rounded-2xl border border-amber-200/80 bg-white p-3 transition hover:border-amber-300"
            >
              <HandHeart className="h-4 w-4 text-amber-600" />
              <p className="mt-1 text-[13px] font-bold text-[#10231C]">২. মানবিক সাহায্য কেস</p>
              <p className="mt-0.5 text-[11px] text-[#5B7068]">
                টেমপ্লেট থেকে কেস তৈরি ও তহবিল সংগ্রহ পরিচালনা।
              </p>
            </Link>
            <Link
              to="/social/activities"
              className="rounded-2xl border border-teal-200/80 bg-white p-3 transition hover:border-teal-300"
            >
              <Trees className="h-4 w-4 text-teal-700" />
              <p className="mt-1 text-[13px] font-bold text-[#10231C]">৩. সামাজিক কার্যক্রম</p>
              <p className="mt-0.5 text-[11px] text-[#5B7068]">
                বৃক্ষরোপণ, শীতবস্ত্র বিতরণ ও স্বেচ্ছাসেবক দল।
              </p>
            </Link>
          </div>
        </section>
      )}

      {/* Active Tab Content */}
      {loading ? (
        <SkeletonCards count={4} />
      ) : tab === 'donors' ? (
        <SocialBloodTab
          selectedGroup={selectedGroup}
          selectedUpazila={selectedUpazila}
          searchQuery={searchQuery}
          readyOnly={readyOnly}
          onUpdateParam={updateParam}
          onResetFilters={resetBloodFilters}
          onOpenNewDonor={() => setDonorSheetOpen(true)}
          onOpenBloodNeed={() => setBloodNeedSheetOpen(true)}
          onToast={showToast}
        />
      ) : tab === 'aid' ? (
        <SocialAidTab
          statusFilter={aidStatusFilter}
          typeFilter={aidTypeFilter}
          onUpdateParam={updateParam}
          onOpenNewAidCase={(tpl) => {
            setSelectedAidTemplate(tpl || null);
            setAidSheetOpen(true);
          }}
          onOpenHelpDonate={(aidCase) => setDonateAidCase(aidCase)}
        />
      ) : (
        <SocialActivitiesTab
          typeFilter={activityTypeFilter}
          onUpdateParam={updateParam}
          onOpenNewActivity={openActivityModal}
          onToast={showToast}
        />
      )}

      {/* Modals */}
      <DonorFormSheet
        open={donorSheetOpen}
        onClose={() => setDonorSheetOpen(false)}
        onSaved={(msg) => showToast('success', msg)}
      />
      <BloodNeedFormSheet
        open={bloodNeedSheetOpen}
        onClose={() => setBloodNeedSheetOpen(false)}
        onSaved={(msg) => showToast('success', msg)}
      />
      <AidCaseFormSheet
        open={aidSheetOpen}
        onClose={() => {
          setAidSheetOpen(false);
          setSelectedAidTemplate(null);
        }}
        initialTemplate={selectedAidTemplate}
        onSaved={(msg, saved) => {
          showToast('success', msg);
          if (saved) navigate(`/social/aid/${saved.id}`);
        }}
      />
      <HelpDonateSheet
        open={Boolean(donateAidCase)}
        onClose={() => setDonateAidCase(null)}
        aidCase={donateAidCase}
        onCopied={(msg) => showToast('success', msg)}
      />
      <SocialActivityFormSheet
        open={activitySheetOpen}
        onClose={() => {
          setActivitySheetOpen(false);
          setSelectedActivityTemplate(null);
        }}
        initialTemplate={selectedActivityTemplate}
        onSaved={(msg, saved) => {
          showToast('success', msg);
          if (saved) navigate(`/social/activities/${saved.id}`);
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
