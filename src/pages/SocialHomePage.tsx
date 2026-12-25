import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Droplets,
  HandHeart,
  HeartHandshake,
  Plus,
  Siren,
  Trees,
} from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { toBanglaDigits } from '../lib/format';
import {
  AidCaseStatus,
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
import { SocialActivitiesTab } from '../components/social/SocialActivitiesTab';
import { SocialBloodTab } from '../components/social/SocialBloodTab';
import { SkeletonCards } from '../components/SkeletonCards';
import { Toast, type ToastMessage } from '../components/Toast';

export type SocialTab = 'donors' | 'aid' | 'activities';

export function SocialHomePage({ tab }: { tab: SocialTab }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    activeDonors,
    activeBloodNeeds,
    aidCases,
    activities,
    loading,
    canEditSocial,
  } = useSocial();

  const [donorSheetOpen, setDonorSheetOpen] = useState(false);
  const [bloodNeedSheetOpen, setBloodNeedSheetOpen] = useState(false);
  const [aidSheetOpen, setAidSheetOpen] = useState(false);
  const [selectedAidTemplate, setSelectedAidTemplate] = useState<AidTemplatePreset | null>(null);
  const [donateAidCase, setDonateAidCase] = useState<AidCaseRecord | null>(null);
  const [activitySheetOpen, setActivitySheetOpen] = useState(false);
  const [activityPrefillTitle, setActivityPrefillTitle] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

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

  return (
    <div className="space-y-4">
      {/* Slim Shell Header + One Primary CTA per Tab */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#10231C]/8 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white ${
              tab === 'aid'
                ? 'bg-amber-600'
                : tab === 'activities'
                  ? 'bg-teal-700'
                  : 'bg-[#065F46]'
            }`}
          >
            <HeartHandshake className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-[#10231C] sm:text-xl">
              সামাজিক কাজ
            </h1>
            <p className="truncate text-[12px] text-[#5B7068]">
              {tab === 'donors'
                ? 'রক্তদাতা ডিরেক্টরি ও জরুরি সমন্বয়'
                : tab === 'aid'
                  ? 'মানবিক সহায়তা, তহবিল সংগ্রহ ও ত্রাণ প্রবাহ'
                  : 'সামাজিক কর্মসূচি ও স্বেচ্ছাসেবী অংশগ্রহণ'}
            </p>
          </div>
        </div>

        {canEditSocial && (
          <div className="flex items-center gap-2">
            {tab === 'donors' && (
              <>
                <button
                  type="button"
                  onClick={() => setBloodNeedSheetOpen(true)}
                  className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[13px] font-bold text-rose-800 hover:bg-rose-100"
                >
                  <Siren className="h-4 w-4" />
                  <span>জরুরি রক্ত</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDonorSheetOpen(true)}
                  className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-[13px] font-bold text-white shadow-sm hover:bg-[#047857]"
                >
                  <Plus className="h-4 w-4" />
                  <span>নতুন রক্তদাতা</span>
                </button>
              </>
            )}

            {tab === 'aid' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAidTemplate(null);
                  setAidSheetOpen(true);
                }}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-[13px] font-bold text-white shadow-sm hover:bg-amber-700"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন সাহায্য কেস</span>
              </button>
            )}

            {tab === 'activities' && (
              <button
                type="button"
                onClick={() => {
                  setActivityPrefillTitle('');
                  setActivitySheetOpen(true);
                }}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-[13px] font-bold text-white shadow-sm hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                <span>নতুন কার্যক্রম</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Tab Bar with Bangla Counts & Non-Red Section Accents */}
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

      {/* Onboarding Card for Empty Club */}
      {isClubSocialEmpty && (
        <section className="rounded-[22px] border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-amber-50/50 p-4 shadow-sm">
          <h2 className="text-[15px] font-bold text-[#10231C]">
            আপনার ক্লাবের সামাজিক কাজ এখান থেকেই শুরু করুন
          </h2>
          <p className="mt-1 text-[13px] text-[#47635A]">
            ক্লাবের রক্তদাতা ডিরেক্টরি, গোপনীয় মানবিক সাহায্য ও সামাজিক কর্মসূচি — সবই একসাথে স্বচ্ছভাবে সাজানো।
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200/80 bg-white p-3">
              <Droplets className="h-5 w-5 text-[#059669]" />
              <p className="mt-1.5 text-[13px] font-bold text-[#10231C]">১. রক্তদাতা নেটওয়ার্ক</p>
              <p className="mt-0.5 text-[11px] text-[#5B7068]">
                সদস্য ও বাইরের দাতার গ্রুপ, এলাকা ও প্রস্তুতি হিসাব।
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200/80 bg-white p-3">
              <HandHeart className="h-5 w-5 text-amber-600" />
              <p className="mt-1.5 text-[13px] font-bold text-[#10231C]">২. মানবিক সাহায্য কেস</p>
              <p className="mt-0.5 text-[11px] text-[#5B7068]">
                গোপনীয়তা রক্ষা করে সাহায্য ও তহবিল সংগ্রহ পরিচালনা।
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200/80 bg-white p-3">
              <Trees className="h-5 w-5 text-teal-700" />
              <p className="mt-1.5 text-[13px] font-bold text-[#10231C]">৩. সামাজিক কার্যক্রম</p>
              <p className="mt-0.5 text-[11px] text-[#5B7068]">
                বৃক্ষরোপণ, শীতবস্ত্র বিতরণ ও স্বেচ্ছাসেবক সমন্বয়।
              </p>
            </div>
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
          onOpenNewActivity={(title) => {
            setActivityPrefillTitle(title || '');
            setActivitySheetOpen(true);
          }}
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
          setActivityPrefillTitle('');
        }}
        initialTitle={activityPrefillTitle}
        onSaved={(msg, saved) => {
          showToast('success', msg);
          if (saved) navigate(`/social/activities/${saved.id}`);
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
