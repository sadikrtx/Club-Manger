import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  HandCoins,
  HeartHandshake,
  Plus,
  Shield,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { formatCompactMoneyBn, formatPercentBn, toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { getTodayIso } from '../lib/members';
import { ClubRole, MemberStatus } from '../types/club';
import {
  MoneyEntryStatus,
  MoneyEntryType,
  PAYMENT_METHODS,
  getPaymentMethodLabel,
  type PaymentMethod,
} from '../types/finance';
import { OWNER_CLUB_ID } from '../types/platform';

interface SponsorItem {
  name: string;
  logoDataUrl: string;
  website: string;
}

interface FundraisingCampaign {
  id: string;
  clubId: string;
  title: string;
  description: string;
  targetAmount: number;
  fundId: string;
  deadline: string;
  status: 'active' | 'completed' | 'closed';
  showOnPublicPage: boolean;
  sponsors: SponsorItem[];
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

interface FundraisingDonation {
  id: string;
  clubId: string;
  campaignId: string;
  campaignTitle: string;
  donorName: string;
  donorType: 'member' | 'outside' | 'sponsor';
  memberId: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  anonymous: boolean;
  fundId: string;
  moneyEntryId: string;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

const CAMPAIGN_TEMPLATES = [
  {
    label: 'ঈদ উপহার',
    title: 'ঈদ উপহার বিতরণ ২০২৬',
    target: '30000',
    description: 'সুবিধাবঞ্চিত পরিবারের জন্য ঈদ খাদ্য ও উপহার সামগ্রী সংগ্রহ।',
  },
  {
    label: 'বন্যা ত্রাণ',
    title: 'জরুরি বন্যা ত্রাণ তহবিল',
    target: '50000',
    description: 'বন্যার্ত মানুষের জন্য শুকনো খাবার, বিশুদ্ধ পানি ও জরুরি ওষুধ সংগ্রহ।',
  },
  {
    label: 'শীতবস্ত্র বিতরণ',
    title: 'শীতবস্ত্র বিতরণ ২০২৬',
    target: '40000',
    description: 'অসহায় ও শীতার্ত মানুষের মাঝে কম্বল ও গরম কাপড় বিতরণ কর্মসূচি।',
  },
] as const;

interface FundraisingPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function FundraisingPage({ onToast }: FundraisingPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { funds } = useFinance();
  const { members } = useMembers();

  const role = effectiveRole;
  const canManage = role === ClubRole.PRESIDENT || role === ClubRole.CASHIER;
  const isCommittee =
    canManage ||
    role === ClubRole.GENERAL_SECRETARY ||
    role === ClubRole.SPORTS_SECRETARY ||
    role === ClubRole.SOCIAL_WELFARE_SECRETARY;

  const [campaigns, setCampaigns] = useState<FundraisingCampaign[]>([]);
  const [donations, setDonations] = useState<FundraisingDonation[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('');

  // Create campaign modal
  const [campaignSheetOpen, setCampaignSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [fundId, setFundId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [showOnPublicPage, setShowOnPublicPage] = useState(true);
  const [sponsors, setSponsors] = useState<SponsorItem[]>([]);
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorLogo, setSponsorLogo] = useState('');
  const [campaignBusy, setCampaignBusy] = useState(false);

  // Add donation modal
  const [donateCampaign, setDonateCampaign] = useState<FundraisingCampaign | null>(null);
  const [donorType, setDonorType] = useState<'member' | 'outside' | 'sponsor'>('member');
  const [memberId, setMemberId] = useState('');
  const [donorName, setDonorName] = useState('');
  const [amount, setAmount] = useState('');
  const [donateDate, setDonateDate] = useState(getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [anonymous, setAnonymous] = useState(false);
  const [note, setNote] = useState('');
  const [donateBusy, setDonateBusy] = useState(false);

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) => a.name.localeCompare(b.name, 'bn')),
    [members],
  );

  useEffect(() => {
    if (!fundId && funds.length > 0) {
      setFundId(funds[0].id);
    }
  }, [funds, fundId]);

  useEffect(() => {
    const aidCaseId = searchParams.get('fromAidCase');
    if (!aidCaseId || !canManage) return;
    const preTitle = searchParams.get('title') || '';
    const preTarget = searchParams.get('target') || '';
    const preFundId = searchParams.get('fundId') || '';
    const preDeadline = searchParams.get('deadline') || '';
    if (preTitle) setTitle(preTitle);
    if (preTarget) setTargetAmount(preTarget);
    if (preFundId) setFundId(preFundId);
    if (preDeadline) setDeadline(preDeadline);
    setDescription(`সাহায্য কেসের সাথে যুক্ত তহবিল সংগ্রহ। [কেস:${aidCaseId}]`);
    setCampaignSheetOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete('fromAidCase');
    next.delete('title');
    next.delete('target');
    next.delete('fundId');
    next.delete('deadline');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, canManage]);

  useEffect(() => {
    const qCamp = query(
      collection(db, 'fundraisingCampaigns'),
      where('clubId', '==', effectiveClubId),
    );
    const unsubCamp = onSnapshot(
      qCamp,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FundraisingCampaign)
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
          );
        setCampaigns(list);
      },
      () => {},
    );

    const qDon = query(
      collection(db, 'fundraisingDonations'),
      where('clubId', '==', effectiveClubId),
    );
    const unsubDon = onSnapshot(
      qDon,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FundraisingDonation)
          .sort((a, b) => b.date.localeCompare(a.date));
        setDonations(list);
      },
      () => {},
    );

    return () => {
      unsubCamp();
      unsubDon();
    };
  }, [effectiveClubId]);

  const raisedByCampaign = useMemo(() => {
    const map: Record<string, { total: number; count: number }> = {};
    for (const d of donations) {
      if (!map[d.campaignId]) map[d.campaignId] = { total: 0, count: 0 };
      map[d.campaignId].total += d.amount;
      map[d.campaignId].count += 1;
    }
    return map;
  }, [donations]);

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) || campaigns[0] || null,
    [campaigns, selectedCampaignId],
  );

  const selectedDonations = useMemo(
    () =>
      selectedCampaign
        ? donations.filter((d) => d.campaignId === selectedCampaign.id)
        : [],
    [donations, selectedCampaign],
  );

  const totalCollectedAll = useMemo(
    () => donations.reduce((sum, d) => sum + d.amount, 0),
    [donations],
  );

  const handlePickSponsorLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 40000, 160);
      setSponsorLogo(dataUrl);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      e.target.value = '';
    }
  };

  const handleAddSponsor = () => {
    if (!sponsorName.trim()) {
      onToast('error', 'স্পন্সরের নাম লিখুন।');
      return;
    }
    if (sponsors.length >= 20) {
      onToast('error', 'সর্বোচ্চ ২০ জন স্পন্সর যুক্ত করা যাবে।');
      return;
    }
    setSponsors((prev) => [
      ...prev,
      {
        name: sponsorName.trim().slice(0, 80),
        logoDataUrl: sponsorLogo,
        website: '',
      },
    ]);
    setSponsorName('');
    setSponsorLogo('');
  };

  const handleCreateCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !canManage) return;
    const targetNum = Number(targetAmount);
    if (!title.trim()) {
      onToast('error', 'ক্যাম্পেইনের শিরোনাম লিখুন।');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum <= 0) {
      onToast('error', 'লক্ষ্যমাত্রা ০-এর বেশি হতে হবে।');
      return;
    }
    const targetFundId = fundId || funds[0]?.id || 'general';
    setCampaignBusy(true);
    try {
      const ref = doc(collection(db, 'fundraisingCampaigns'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        clubId: effectiveClubId,
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 2000),
        targetAmount: Math.round(targetNum),
        fundId: targetFundId,
        deadline: deadline || '',
        status: 'active',
        showOnPublicPage,
        sponsors,
        createdBy: firebaseUser.uid,
        createdByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      void logClubAudit({
        action: 'fundraising_campaign_created',
        category: 'finance',
        targetId: ref.id,
        targetName: title.trim(),
        summary: `তহবিল সংগ্রহ ক্যাম্পেইন তৈরি: ${title.trim()} (লক্ষ্য ${formatMoney(Math.round(targetNum))})`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
      });
      setTitle('');
      setDescription('');
      setTargetAmount('');
      setDeadline('');
      setSponsors([]);
      setCampaignSheetOpen(false);
      setSelectedCampaignId(ref.id);
      onToast('success', 'তহবিল সংগ্রহ ক্যাম্পেইন তৈরি হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setCampaignBusy(false);
    }
  };

  const handleRecordDonation = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !canManage || !donateCampaign) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast('error', 'সঠিক পরিমাণ টাকা লিখুন।');
      return;
    }

    const chosenMember =
      donorType === 'member'
        ? activeMembers.find((m) => m.id === memberId) || null
        : null;
    const resolvedName =
      donorType === 'member'
        ? chosenMember?.name || donorName.trim()
        : donorName.trim();

    if (!resolvedName) {
      onToast('error', 'দাতার নাম বা সদস্য নির্বাচন করুন।');
      return;
    }

    setDonateBusy(true);
    try {
      const batch = writeBatch(db);
      const donRef = doc(collection(db, 'fundraisingDonations'));
      const entryRef =
        effectiveClubId === OWNER_CLUB_ID
          ? doc(collection(db, 'moneyEntries'))
          : doc(collection(db, 'clubs', effectiveClubId, 'entries'));

      const displayPerson = anonymous ? 'গোপন দাতা' : resolvedName;
      const entryNote = `তহবিল সংগ্রহ: ${donateCampaign.title}${
        note.trim() ? ` — ${note.trim()}` : ''
      }`;

      if (effectiveClubId === OWNER_CLUB_ID) {
        batch.set(entryRef, {
          id: entryRef.id,
          type: MoneyEntryType.DONATION,
          amount: Math.round(amt),
          date: donateDate,
          fundId: donateCampaign.fundId,
          toFundId: '',
          category: 'অনুদান',
          personName: displayPerson.slice(0, 120),
          memberId: chosenMember?.id || '',
          chandaMonth: '',
          paymentMethod,
          note: entryNote.slice(0, 500),
          hasReceipt: false,
          status: MoneyEntryStatus.ACTIVE,
          voidReason: '',
          voidedBy: '',
          requestId: '',
          isPresidentDirectExpense: false,
          eventId: '',
          eventName: '',
          matchId: '',
          matchName: '',
          donorAnonymous: anonymous,
          createdBy: firebaseUser.uid,
          createdByName: (profile.name || 'কমিটি').slice(0, 100),
          updatedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(entryRef, {
          id: entryRef.id,
          clubId: effectiveClubId,
          type: 'income',
          amount: Math.round(amt),
          date: donateDate,
          fundId: donateCampaign.fundId,
          category: 'তহবিল সংগ্রহ',
          personName: displayPerson.slice(0, 120),
          paymentMethod,
          note: entryNote.slice(0, 500),
          createdBy: firebaseUser.uid,
          createdByName: (profile.name || 'কমিটি').slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(donRef, {
        id: donRef.id,
        clubId: effectiveClubId,
        campaignId: donateCampaign.id,
        campaignTitle: donateCampaign.title.slice(0, 160),
        donorName: resolvedName.slice(0, 120),
        donorType,
        memberId: chosenMember?.id || '',
        amount: Math.round(amt),
        date: donateDate,
        paymentMethod,
        anonymous,
        fundId: donateCampaign.fundId,
        moneyEntryId: entryRef.id,
        note: note.trim().slice(0, 400),
        createdBy: firebaseUser.uid,
        createdByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      void logClubAudit({
        action: 'fundraising_donation_recorded',
        category: 'finance',
        targetId: donRef.id,
        targetName: donateCampaign.title,
        summary: `তহবিল সংগ্রহ অনুদান ${formatMoney(Math.round(amt))} (${displayPerson}) — ${donateCampaign.title}`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
      });
      setAmount('');
      setDonorName('');
      setMemberId('');
      setNote('');
      setAnonymous(false);
      setDonateCampaign(null);
      onToast('success', 'অনুদান ও তহবিল এন্ট্রি একসাথে সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setDonateBusy(false);
    }
  };

  const toggleStatus = async (camp: FundraisingCampaign) => {
    if (!canManage) return;
    const next = camp.status === 'active' ? 'completed' : 'active';
    try {
      await updateDoc(doc(db, 'fundraisingCampaigns', camp.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      onToast('success', next === 'completed' ? 'ক্যাম্পেইন সম্পন্ন হিসেবে চিহ্নিত হয়েছে।' : 'ক্যাম্পেইন পুনরায় চালু হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Header & Summary */}
      <section className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/social/aid"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#065F46] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>সামাজিক কাজ → সাহায্য কেস</span>
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#10231C]">তহবিল সংগ্রহ ও দাতা</h1>
              <p className="text-xs text-[#47635A]">
                লক্ষ্যভিত্তিক অনুদান সংগ্রহ, স্পন্সর স্বীকৃতি ও তহবিলের সাথে সরাসরি সমন্বয়।
              </p>
            </div>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setCampaignSheetOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন ক্যাম্পেইন</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-[#10231C]/8 bg-white/85 p-3 text-center">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট ক্যাম্পেইন</p>
            <p className="text-lg font-bold tabular-nums text-[#10231C]">{toBanglaDigits(campaigns.length)}</p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-[#ECFDF5] p-3 text-center">
            <p className="text-[11px] font-semibold text-[#065F46]">মোট সংগৃহীত</p>
            <p className="text-lg font-bold tabular-nums text-[#065F46]">
              {formatCompactMoneyBn(totalCollectedAll)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#10231C]/8 bg-white/85 p-3 text-center">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট দাতা</p>
            <p className="text-lg font-bold tabular-nums text-[#10231C]">{toBanglaDigits(donations.length)}</p>
          </div>
        </div>
      </section>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Target}
          title="এখনো কোনো তহবিল সংগ্রহ ক্যাম্পেইন নেই"
          description={
            canManage
              ? 'ক্লাবের ইভেন্ট, মসজিদ/বিদ্যালয় বা সমাজকল্যাণ উদ্যোগের জন্য নিচের টেমপ্লেট বেছে নিয়ে দ্রুত শুরু করুন।'
              : 'কমিটি নতুন ক্যাম্পেইন চালু করলে এখানে লক্ষ্যমাত্রা ও দাতাদের তালিকা দেখা যাবে।'
          }
          ctaLabel={canManage ? 'প্রথম ক্যাম্পেইন তৈরি করুন' : undefined}
          onCtaClick={canManage ? () => setCampaignSheetOpen(true) : undefined}
          templates={
            canManage
              ? CAMPAIGN_TEMPLATES.map((tpl, idx) => ({
                  id: `campaign-tpl-${idx}`,
                  label: tpl.label,
                  onClick: () => {
                    setTitle(tpl.title);
                    setTargetAmount(tpl.target);
                    setDescription(tpl.description);
                    setCampaignSheetOpen(true);
                  },
                }))
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Campaigns list */}
          <div className="space-y-3 lg:col-span-6">
            {campaigns.map((camp) => {
              const stat = raisedByCampaign[camp.id] || { total: 0, count: 0 };
              const pct =
                camp.targetAmount > 0
                  ? Math.min(100, Math.round((stat.total / camp.targetAmount) * 100))
                  : 0;
              const isSelected = selectedCampaign?.id === camp.id;
              const fundName =
                funds.find((f) => f.id === camp.fundId)?.name || 'সাধারণ তহবিল';

              return (
                <article
                  key={camp.id}
                  onClick={() => setSelectedCampaignId(camp.id)}
                  className={`list-card cursor-pointer rounded-[22px] p-5 space-y-3 transition-all ${
                    isSelected ? 'ring-2 ring-[#059669]' : 'hover:bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${
                            camp.status === 'active'
                              ? 'bg-[#ECFDF5] text-[#065F46]'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {camp.status === 'active' ? 'চলমান' : 'সম্পন্ন'}
                        </span>
                        <span className="rounded-full bg-[#F3F6F5] px-2.5 py-0.5 text-[#47635A]">
                          {fundName}
                        </span>
                        {camp.showOnPublicPage && (
                          <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[#059669]">
                            পাবলিক পেজে দৃশ্যমান
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 text-base font-bold text-[#10231C]">{camp.title}</h2>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-[#059669]">
                      {formatPercentBn(pct)}
                    </span>
                  </div>

                  {camp.description && (
                    <p className="text-xs leading-relaxed text-[#47635A] line-clamp-2">
                      {camp.description}
                    </p>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-bold tabular-nums text-[#10231C]">
                        সংগ্রহ: {formatMoney(stat.total)} ({toBanglaDigits(stat.count)} জন)
                      </span>
                      <span className="tabular-nums text-[#47635A]">
                        লক্ষ্য: {formatMoney(camp.targetAmount)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#10231C]/8">
                      <div
                        className="h-full rounded-full bg-[#059669] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {camp.sponsors && camp.sponsors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] font-semibold text-[#47635A]">স্পন্সর:</span>
                      {camp.sponsors.map((sp, i) => (
                        <span
                          key={`${sp.name}_${i}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#10231C]/10 bg-white px-2.5 py-1 text-xs font-semibold text-[#10231C]"
                        >
                          {sp.logoDataUrl && (
                            <img
                              src={sp.logoDataUrl}
                              alt={sp.name}
                              className="h-4 w-4 rounded object-cover"
                            />
                          )}
                          <span>{sp.name}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#47635A] tabular-nums">
                      {camp.deadline ? `শেষ তারিখ: ${formatDateBnEn(camp.deadline)}` : 'সময়সীমা উন্মুক্ত'}
                    </span>
                    {canManage && (
                      <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void toggleStatus(camp)}
                          className="min-h-[38px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#47635A] hover:bg-[#F3F6F5]"
                        >
                          {camp.status === 'active' ? 'সম্পন্ন করুন' : 'আবার খুলুন'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDonateCampaign(camp)}
                          className="tap-scale inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
                        >
                          <HandCoins className="h-3.5 w-3.5" />
                          <span>অনুদান যোগ</span>
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Selected Campaign Donors List */}
          <div className="lg:col-span-6">
            {selectedCampaign && (
              <section className="list-card rounded-[24px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10231C]/8 pb-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#065F46]">নির্বাচিত ক্যাম্পেইনের দাতা</p>
                    <h3 className="truncate text-base font-bold text-[#10231C]">
                      {selectedCampaign.title}
                    </h3>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setDonateCampaign(selectedCampaign)}
                      className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
                    >
                      <Plus className="h-4 w-4" />
                      <span>অনুদান যুক্ত করুন</span>
                    </button>
                  )}
                </div>

                {selectedDonations.length === 0 ? (
                  <p className="rounded-2xl bg-[#F3F6F5] px-4 py-6 text-center text-sm text-[#47635A]">
                    এই ক্যাম্পেইনে এখনো কোনো অনুদান যুক্ত হয়নি।
                  </p>
                ) : (
                  <div className="divide-y divide-[#10231C]/8">
                    {selectedDonations.map((don) => {
                      const hideIdentity = don.anonymous && !isCommittee;
                      return (
                        <div key={don.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-bold text-[#10231C]">
                                {hideIdentity
                                  ? 'নাম প্রকাশে অনিচ্ছুক দাতা'
                                  : don.anonymous
                                    ? `${don.donorName} (গোপন)`
                                    : don.donorName}
                              </p>
                              {don.anonymous && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                  <Shield className="h-3 w-3" />
                                  গোপন
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                              {formatDateBnEn(don.date)} · {getPaymentMethodLabel(don.paymentMethod)}
                              {don.note ? ` · ${don.note}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-bold tabular-nums text-[#059669]">
                            {formatMoney(don.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}

      {/* New Campaign Sheet */}
      <BottomSheet
        open={campaignSheetOpen}
        onClose={() => !campaignBusy && setCampaignSheetOpen(false)}
        title="নতুন তহবিল সংগ্রহ ক্যাম্পেইন"
        subtitle="প্রতিটি অনুদান নির্বাচিত তহবিলের আসল হিসাবের সাথে যুক্ত হবে"
      >
        <form onSubmit={handleCreateCampaign} className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#47635A]">দ্রুত টেমপ্লেট:</span>
            {CAMPAIGN_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setTitle(tpl.title);
                  setTargetAmount(tpl.target);
                  setDescription(tpl.description);
                }}
                className="rounded-full border border-[#059669]/25 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#065F46] hover:bg-emerald-100"
              >
                {tpl.label}
              </button>
            ))}
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">শিরোনাম *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: শীতবস্ত্র বিতরণ ২০২৬"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">লক্ষ্যমাত্রা (৳) *</label>
              <input
                type="number"
                required
                min={1}
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="৫০০০০"
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">যে তহবিলে জমা হবে</label>
              <select
                value={fundId}
                onChange={(e) => setFundId(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">শেষ তারিখ (ঐচ্ছিক)</label>
            <BanglaDateInput
              value={deadline}
              onChange={setDeadline}
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">উদ্দেশ্য ও বিবরণ</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="এই তহবিল কী কাজে ব্যয় হবে…"
              className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          {/* Sponsors input */}
          <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-[#F3F6F5]/70 p-3.5">
            <p className="text-xs font-bold text-[#10231C]">স্পন্সর লোগো ও নাম (ঐচ্ছিক)</p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={sponsorName}
                onChange={(e) => setSponsorName(e.target.value)}
                placeholder="স্পন্সরের নাম"
                className="min-h-[42px] flex-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs"
              />
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-semibold text-[#065F46]">
                <Upload className="h-3.5 w-3.5" />
                <span>{sponsorLogo ? 'লোগো যুক্ত' : 'লোগো'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePickSponsorLogo(e)}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={handleAddSponsor}
                className="min-h-[42px] rounded-xl bg-[#059669] px-3 text-xs font-bold text-white"
              >
                যোগ
              </button>
            </div>
            {sponsors.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {sponsors.map((sp, idx) => (
                  <span
                    key={`${sp.name}_${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-2.5 py-1 text-xs font-semibold"
                  >
                    {sp.logoDataUrl && (
                      <img src={sp.logoDataUrl} alt={sp.name} className="h-4 w-4 rounded object-cover" />
                    )}
                    <span>{sp.name}</span>
                    <button
                      type="button"
                      onClick={() => setSponsors((p) => p.filter((_, i) => i !== idx))}
                      aria-label="সরান"
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[#10231C]">
            <input
              type="checkbox"
              checked={showOnPublicPage}
              onChange={(e) => setShowOnPublicPage(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
            <span>পাবলিক ক্লাব পেজে স্পন্সর ও উদ্যোগ প্রদর্শন করুন</span>
          </label>

          <button
            type="submit"
            disabled={campaignBusy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {campaignBusy ? 'তৈরি হচ্ছে…' : 'ক্যাম্পেইন চালু করুন'}
          </button>
        </form>
      </BottomSheet>

      {/* Record Donation Sheet */}
      <BottomSheet
        open={Boolean(donateCampaign)}
        onClose={() => !donateBusy && setDonateCampaign(null)}
        title="অনুদান নথিভুক্ত করুন"
        subtitle={donateCampaign?.title}
      >
        <form onSubmit={handleRecordDonation} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'member', label: 'সদস্য' },
                { key: 'outside', label: 'বাইরের দাতা' },
                { key: 'sponsor', label: 'স্পন্সর' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDonorType(opt.key)}
                className={`min-h-[42px] rounded-xl border text-xs font-bold ${
                  donorType === opt.key
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/12 bg-white text-[#47635A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {donorType === 'member' ? (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">সদস্য নির্বাচন *</label>
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                required
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                <option value="">নির্বাচন করুন</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberNumber})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">দাতা / প্রতিষ্ঠানের নাম *</label>
              <input
                type="text"
                required
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="দাতার পূর্ণ নাম লিখুন"
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">পরিমাণ (৳) *</label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">মাধ্যম</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {getPaymentMethodLabel(pm)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">তারিখ</label>
            <BanglaDateInput
              value={donateDate}
              onChange={setDonateDate}
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] px-3.5 py-2.5 text-xs font-semibold text-[#10231C]">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
            <span>গোপন দাতা (অন্যান্য সদস্য ও পাবলিক তালিকায় নাম দেখা যাবে না)</span>
          </label>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">মন্তব্য (ঐচ্ছিক)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#065F46]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>সংরক্ষণ করলে স্বয়ংক্রিয়ভাবে তহবিলের হিসেবে রসিদ/এন্ট্রি যুক্ত হবে।</span>
          </div>

          <button
            type="submit"
            disabled={donateBusy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {donateBusy ? 'সংরক্ষণ হচ্ছে…' : 'অনুদান সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
