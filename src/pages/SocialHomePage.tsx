import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Droplets, HandHeart, Trees } from 'lucide-react';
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

export function SocialHomePage({ tab }: { tab: SocialTab }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    activeDonors,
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

  const openActivityModal = (tpl?: ActivityTemplatePreset) => {
    setSelectedActivityTemplate(
      tpl ? { title: tpl.title, type: tpl.type, details: tpl.details } : null,
    );
    setActivitySheetOpen(true);
  };

  return (
    <div className="space-y-4">
      <nav
        aria-label="সামাজিক কাজের বিভাগ"
        className="grid grid-cols-3 gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1"
      >
        <Link
          to="/social"
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-center text-[13px] font-bold transition tabular-nums ${
            tab === 'donors'
              ? 'bg-white text-[#065F46] shadow-xs'
              : 'text-[#47635A] hover:text-[#10231C]'
          }`}
        >
          <Droplets className="h-4 w-4 shrink-0" />
          <span className="truncate">রক্তদাতা ({toBanglaDigits(activeDonors.length)})</span>
        </Link>

        <Link
          to="/social/aid"
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-center text-[13px] font-bold transition tabular-nums ${
            tab === 'aid'
              ? 'bg-white text-[#065F46] shadow-xs'
              : 'text-[#47635A] hover:text-[#10231C]'
          }`}
        >
          <HandHeart className="h-4 w-4 shrink-0" />
          <span className="truncate">সাহায্য ({toBanglaDigits(aidCases.length)})</span>
        </Link>

        <Link
          to="/social/activities"
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-center text-[13px] font-bold transition tabular-nums ${
            tab === 'activities'
              ? 'bg-white text-[#065F46] shadow-xs'
              : 'text-[#47635A] hover:text-[#10231C]'
          }`}
        >
          <Trees className="h-4 w-4 shrink-0" />
          <span className="truncate">কার্যক্রম ({toBanglaDigits(activities.length)})</span>
        </Link>
      </nav>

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
