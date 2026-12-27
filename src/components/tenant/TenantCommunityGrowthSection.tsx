import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  GraduationCap,
  HandCoins,
  HandHelping,
  Plus,
  Trophy,
  UserPlus,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getCurrentMonth } from '../../lib/finance';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { ClubRole } from '../../types/club';
import type { TenantEntry, TenantFund } from '../../types/platform';
import type { TenantSectionSharedProps, TenantSportMatch } from './tenantTypes';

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
}

interface FundraisingDonation {
  id: string;
  clubId: string;
  campaignId: string;
  campaignTitle: string;
  donorName: string;
  donorType: 'member' | 'outside' | 'sponsor';
  amount: number;
  date: string;
  paymentMethod: 'Cash' | 'bKash' | 'Nagad' | 'Bank';
  anonymous: boolean;
  note: string;
}

interface SponsorRecord {
  id: string;
  clubId: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  tier: 'title' | 'gold' | 'silver' | 'partner';
  committedAmount: number;
  paidAmount: number;
  status: 'lead' | 'negotiating' | 'confirmed' | 'paid' | 'closed';
  note: string;
}

interface AlumniRecord {
  id: string;
  clubId: string;
  name: string;
  batchYear: string;
  memberNumber: string;
  profession: string;
  city: string;
  allowContact: boolean;
  contactPhone: string;
  email: string;
  bio: string;
}

interface VolunteerSignup {
  uid: string;
  name: string;
  mobile?: string;
}

interface VolunteerSlot {
  id: string;
  clubId: string;
  eventId: string;
  eventName: string;
  date: string;
  roleTitle: string;
  shiftTime: string;
  capacity: number;
  signups: VolunteerSignup[];
  note: string;
}

interface ReliefDrive {
  id: string;
  clubId: string;
  driveTitle: string;
  area: string;
  itemSummary: string;
  familyCount: number;
  totalBudget: number;
  status: 'planning' | 'distributing' | 'completed';
  distributedDate: string;
  note: string;
}

interface TrainingCourse {
  id: string;
  clubId: string;
  title: string;
  trainer: string;
  category: string;
  date: string;
  time: string;
  venue: string;
  capacity: number;
  participants: Array<{ uid: string; name: string }>;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  note: string;
}

interface MonthlyHonor {
  id: string;
  clubId: string;
  month: string;
  category: 'best_member' | 'best_player' | 'top_contributor';
  memberId: string;
  memberName: string;
  memberNumber: string;
  reason: string;
}

interface Props extends TenantSectionSharedProps {
  mode:
    | 'fundraising'
    | 'sponsors'
    | 'alumni'
    | 'volunteers'
    | 'relief'
    | 'training'
    | 'achievements';
  funds: TenantFund[];
  entries: TenantEntry[];
  matches: TenantSportMatch[];
}

export function TenantCommunityGrowthSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  members,
  funds,
  entries,
  matches,
  showNotice,
}: Props) {
  const isPresident = userRole === ClubRole.PRESIDENT;
  const isGS = userRole === ClubRole.GENERAL_SECRETARY;
  const isCashier = userRole === ClubRole.CASHIER;
  const isSocial = userRole === ClubRole.SOCIAL_WELFARE_SECRETARY;
  const canManageCommittee = isPresident || isGS;
  const canManageFundraising = isPresident || isCashier || isGS || isSocial;
  const canManageSponsors = isPresident || isCashier;
  const canManageWelfare = isPresident || isGS || isSocial;

  // Collections
  const [campaigns, setCampaigns] = useState<FundraisingCampaign[]>([]);
  const [donations, setDonations] = useState<FundraisingDonation[]>([]);
  const [sponsors, setSponsors] = useState<SponsorRecord[]>([]);
  const [alumni, setAlumni] = useState<AlumniRecord[]>([]);
  const [slots, setSlots] = useState<VolunteerSlot[]>([]);
  const [reliefs, setReliefs] = useState<ReliefDrive[]>([]);
  const [courses, setCourses] = useState<TrainingCourse[]>([]);
  const [honors, setHonors] = useState<MonthlyHonor[]>([]);

  // Form states — Fundraising
  const [campTitle, setCampTitle] = useState('');
  const [campTarget, setCampTarget] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campDeadline, setCampDeadline] = useState('');
  const [campBusy, setCampBusy] = useState(false);

  const [donCampId, setDonCampId] = useState('');
  const [donName, setDonName] = useState('');
  const [donAmount, setDonAmount] = useState('');
  const [donMethod, setDonMethod] = useState<'Cash' | 'bKash' | 'Nagad' | 'Bank'>('Cash');
  const [donBusy, setDonBusy] = useState(false);

  // Sponsors
  const [spName, setSpName] = useState('');
  const [spContact, setSpContact] = useState('');
  const [spPhone, setSpPhone] = useState('');
  const [spTier, setSpTier] = useState<'title' | 'gold' | 'silver' | 'partner'>('gold');
  const [spCommit, setSpCommit] = useState('');
  const [spPaid, setSpPaid] = useState('');
  const [spStatus, setSpStatus] = useState<'lead' | 'negotiating' | 'confirmed' | 'paid' | 'closed'>('confirmed');
  const [spBusy, setSpBusy] = useState(false);

  // Alumni
  const [alName, setAlName] = useState('');
  const [alBatch, setAlBatch] = useState('');
  const [alProf, setAlProf] = useState('');
  const [alCity, setAlCity] = useState('');
  const [alPhone, setAlPhone] = useState('');
  const [alBusy, setAlBusy] = useState(false);

  // Volunteers
  const [volEventName, setVolEventName] = useState('');
  const [volRoleTitle, setVolRoleTitle] = useState('');
  const [volDate, setVolDate] = useState(getTodayIso());
  const [volShift, setVolShift] = useState('');
  const [volCap, setVolCap] = useState('10');
  const [volBusy, setVolBusy] = useState(false);

  // Relief
  const [rlTitle, setRlTitle] = useState('');
  const [rlArea, setRlArea] = useState('');
  const [rlItem, setRlItem] = useState('');
  const [rlFamily, setRlFamily] = useState('10');
  const [rlBudget, setRlBudget] = useState('');
  const [rlDate, setRlDate] = useState(getTodayIso());
  const [rlBusy, setRlBusy] = useState(false);

  // Training
  const [trTitle, setTrTitle] = useState('');
  const [trTrainer, setTrTrainer] = useState('');
  const [trCat, setTrCat] = useState('দক্ষতা উন্নয়ন');
  const [trDate, setTrDate] = useState(getTodayIso());
  const [trVenue, setTrVenue] = useState('');
  const [trCap, setTrCap] = useState('30');
  const [trBusy, setTrBusy] = useState(false);

  // Honors
  const [hnMemberId, setHnMemberId] = useState('');
  const [hnCategory, setHnCategory] = useState<'best_member' | 'best_player' | 'top_contributor'>('best_member');
  const [hnMonth, setHnMonth] = useState(getCurrentMonth());
  const [hnReason, setHnReason] = useState('');
  const [hnBusy, setHnBusy] = useState(false);

  useEffect(() => {
    if (!club.id) return;
    if (mode === 'fundraising') {
      const u1 = onSnapshot(
        query(collection(db, 'fundraisingCampaigns'), where('clubId', '==', club.id), limit(40)),
        (s) => {
          const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FundraisingCampaign, 'id'>) }));
          setCampaigns(list);
          if (!donCampId && list[0]) setDonCampId(list[0].id);
        },
        () => setCampaigns([]),
      );
      const u2 = onSnapshot(
        query(collection(db, 'fundraisingDonations'), where('clubId', '==', club.id), limit(120)),
        (s) => setDonations(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FundraisingDonation, 'id'>) }))),
        () => setDonations([]),
      );
      return () => {
        u1();
        u2();
      };
    }
    if (mode === 'sponsors') {
      return onSnapshot(
        query(collection(db, 'sponsorRecords'), where('clubId', '==', club.id), limit(80)),
        (s) => setSponsors(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SponsorRecord, 'id'>) }))),
        () => setSponsors([]),
      );
    }
    if (mode === 'alumni') {
      return onSnapshot(
        query(collection(db, 'clubAlumni'), where('clubId', '==', club.id), limit(120)),
        (s) => setAlumni(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlumniRecord, 'id'>) }))),
        () => setAlumni([]),
      );
    }
    if (mode === 'volunteers') {
      return onSnapshot(
        query(collection(db, 'volunteerSlots'), where('clubId', '==', club.id), limit(60)),
        (s) => setSlots(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VolunteerSlot, 'id'>) }))),
        () => setSlots([]),
      );
    }
    if (mode === 'relief') {
      return onSnapshot(
        query(collection(db, 'reliefDistributions'), where('clubId', '==', club.id), limit(60)),
        (s) => setReliefs(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReliefDrive, 'id'>) }))),
        () => setReliefs([]),
      );
    }
    if (mode === 'training') {
      return onSnapshot(
        query(collection(db, 'trainingCourses'), where('clubId', '==', club.id), limit(60)),
        (s) => setCourses(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TrainingCourse, 'id'>) }))),
        () => setCourses([]),
      );
    }
    if (mode === 'achievements') {
      return onSnapshot(
        query(collection(db, 'clubMonthlyHonors'), where('clubId', '==', club.id), limit(80)),
        (s) => setHonors(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonthlyHonor, 'id'>) }))),
        () => setHonors([]),
      );
    }
    return undefined;
  }, [club.id, mode, donCampId]);

  const handleAddCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageFundraising || isReadOnly || !campTitle.trim()) return;
    const target = Number(campTarget);
    if (!Number.isFinite(target) || target <= 0) {
      showNotice('error', 'সঠিক লক্ষ্যমাত্রা (৳) লিখুন।');
      return;
    }
    setCampBusy(true);
    try {
      const ref = doc(collection(db, 'fundraisingCampaigns'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: campTitle.trim().slice(0, 160),
        description: campDesc.trim().slice(0, 2000),
        targetAmount: target,
        fundId: funds[0]?.id || 'main',
        deadline: campDeadline || '',
        status: 'active',
        showOnPublicPage: true,
        sponsors: [],
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCampTitle('');
      setCampTarget('');
      setCampDesc('');
      setCampDeadline('');
      showNotice('success', 'তহবিল সংগ্রহ ক্যাম্পেইন চালু হয়েছে।');
    } catch {
      showNotice('error', 'ক্যাম্পেইন তৈরি করা যায়নি।');
    } finally {
      setCampBusy(false);
    }
  };

  const handleAddDonation = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageFundraising || isReadOnly || !donName.trim()) return;
    const campaign = campaigns.find((c) => c.id === donCampId) || campaigns[0];
    if (!campaign) {
      showNotice('error', 'প্রথমে একটি ক্যাম্পেইন চালু করুন।');
      return;
    }
    const amt = Number(donAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showNotice('error', 'সঠিক অনুদানের পরিমাণ লিখুন।');
      return;
    }
    setDonBusy(true);
    try {
      const ref = doc(collection(db, 'fundraisingDonations'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        campaignId: campaign.id,
        campaignTitle: campaign.title.slice(0, 160),
        donorName: donName.trim().slice(0, 120),
        donorType: 'outside',
        memberId: '',
        amount: amt,
        date: getTodayIso(),
        paymentMethod: donMethod,
        anonymous: false,
        fundId: campaign.fundId || funds[0]?.id || 'main',
        moneyEntryId: 'none',
        note: '',
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
      });
      setDonName('');
      setDonAmount('');
      showNotice('success', 'অনুদান লিপিবদ্ধ হয়েছে।');
    } catch {
      showNotice('error', 'অনুদান সংরক্ষণ করা যায়নি।');
    } finally {
      setDonBusy(false);
    }
  };

  const handleAddSponsor = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageSponsors || isReadOnly || !spName.trim()) return;
    setSpBusy(true);
    try {
      const ref = doc(collection(db, 'sponsorRecords'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: spName.trim().slice(0, 140),
        contactName: spContact.trim().slice(0, 100),
        phone: spPhone.trim().slice(0, 30),
        email: '',
        tier: spTier,
        committedAmount: Math.max(0, Number(spCommit) || 0),
        paidAmount: Math.max(0, Number(spPaid) || 0),
        status: spStatus,
        linkedFundEntryId: '',
        note: '',
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSpName('');
      setSpContact('');
      setSpPhone('');
      setSpCommit('');
      setSpPaid('');
      showNotice('success', 'স্পন্সর রেকর্ড যুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'স্পন্সর সংরক্ষণ করা যায়নি।');
    } finally {
      setSpBusy(false);
    }
  };

  const handleAddAlumni = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageCommittee || isReadOnly || !alName.trim() || !alBatch.trim()) return;
    setAlBusy(true);
    try {
      const ref = doc(collection(db, 'clubAlumni'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: alName.trim().slice(0, 120),
        batchYear: alBatch.trim().slice(0, 20),
        memberNumber: '',
        profession: alProf.trim().slice(0, 120),
        city: alCity.trim().slice(0, 120),
        allowContact: Boolean(alPhone.trim()),
        contactPhone: alPhone.trim().slice(0, 30),
        email: '',
        bio: '',
        linkedMemberId: '',
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAlName('');
      setAlBatch('');
      setAlProf('');
      setAlCity('');
      setAlPhone('');
      showNotice('success', 'প্রাক্তন সদস্য যুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setAlBusy(false);
    }
  };

  const handleAddVolunteerSlot = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageWelfare || isReadOnly || !volEventName.trim() || !volRoleTitle.trim()) return;
    setVolBusy(true);
    try {
      const ref = doc(collection(db, 'volunteerSlots'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        eventId: '',
        eventName: volEventName.trim().slice(0, 160),
        date: volDate || getTodayIso(),
        roleTitle: volRoleTitle.trim().slice(0, 120),
        shiftTime: volShift.trim().slice(0, 80) || 'সকাল–বিকাল',
        capacity: Math.max(1, Math.min(100, Math.round(Number(volCap) || 10))),
        signups: [],
        note: '',
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setVolEventName('');
      setVolRoleTitle('');
      setVolShift('');
      showNotice('success', 'স্বেচ্ছাসেবক স্লট তৈরি হয়েছে।');
    } catch {
      showNotice('error', 'স্লট তৈরি করা যায়নি।');
    } finally {
      setVolBusy(false);
    }
  };

  const handleToggleVolunteerSignup = async (slot: VolunteerSlot) => {
    if (isReadOnly) return;
    const current = slot.signups || [];
    const exists = current.some((s) => s.uid === uid);
    if (!exists && current.length >= slot.capacity) {
      showNotice('error', 'এই কাজের আসন পূর্ণ হয়ে গেছে।');
      return;
    }
    const next = exists
      ? current.filter((s) => s.uid !== uid)
      : [...current, { uid, name: userName.slice(0, 80) }];
    try {
      await updateDoc(doc(db, 'volunteerSlots', slot.id), {
        signups: next,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', exists ? 'নাম প্রত্যাহার হয়েছে।' : 'স্বেচ্ছাসেবক হিসেবে যুক্ত হয়েছেন!');
    } catch {
      showNotice('error', 'আপডেট করা যায়নি।');
    }
  };

  const handleAddRelief = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageWelfare || isReadOnly || !rlTitle.trim() || !rlArea.trim() || !rlItem.trim()) return;
    setRlBusy(true);
    try {
      const ref = doc(collection(db, 'reliefDistributions'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        driveTitle: rlTitle.trim().slice(0, 160),
        area: rlArea.trim().slice(0, 160),
        itemSummary: rlItem.trim().slice(0, 200),
        familyCount: Math.max(0, Math.round(Number(rlFamily) || 0)),
        totalBudget: Math.max(0, Number(rlBudget) || 0),
        fundId: funds[0]?.id || '',
        beneficiaries: [],
        status: 'planning',
        distributedDate: rlDate || getTodayIso(),
        note: '',
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRlTitle('');
      setRlArea('');
      setRlItem('');
      setRlBudget('');
      showNotice('success', 'ত্রাণ কার্যক্রম নথিভুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'সংরক্ষণ করা যায়নি।');
    } finally {
      setRlBusy(false);
    }
  };

  const handleAddCourse = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageWelfare || isReadOnly || !trTitle.trim()) return;
    setTrBusy(true);
    try {
      const ref = doc(collection(db, 'trainingCourses'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: trTitle.trim().slice(0, 160),
        trainer: trTrainer.trim().slice(0, 100),
        category: trCat.trim().slice(0, 80),
        date: trDate || getTodayIso(),
        time: 'বিকাল ৪:০০',
        venue: trVenue.trim().slice(0, 180) || 'ক্লাব প্রাঙ্গণ',
        capacity: Math.max(1, Math.min(500, Math.round(Number(trCap) || 30))),
        participants: [],
        status: 'upcoming',
        note: '',
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTrTitle('');
      setTrTrainer('');
      setTrVenue('');
      showNotice('success', 'প্রশিক্ষণ ও কোর্স যুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'কোর্স সংরক্ষণ করা যায়নি।');
    } finally {
      setTrBusy(false);
    }
  };

  const handleToggleCourseEnroll = async (c: TrainingCourse) => {
    if (isReadOnly) return;
    const current = c.participants || [];
    const enrolled = current.some((p) => p.uid === uid);
    if (!enrolled && current.length >= c.capacity) {
      showNotice('error', 'কোর্সের আসন পূর্ণ হয়ে গেছে।');
      return;
    }
    const next = enrolled
      ? current.filter((p) => p.uid !== uid)
      : [...current, { uid, name: userName.slice(0, 80) }];
    try {
      await updateDoc(doc(db, 'trainingCourses', c.id), {
        participants: next,
        updatedAt: serverTimestamp(),
      });
      showNotice('success', enrolled ? 'নিবন্ধন বাতিল হয়েছে।' : 'কোর্সে নিবন্ধন সম্পন্ন হয়েছে!');
    } catch {
      showNotice('error', 'নিবন্ধন আপডেট করা যায়নি।');
    }
  };

  const handleAwardHonor = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageCommittee || isReadOnly || !hnMemberId) return;
    const member = members.find((m) => m.id === hnMemberId);
    if (!member) return;
    setHnBusy(true);
    try {
      const ref = doc(collection(db, 'clubMonthlyHonors'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        month: hnMonth || getCurrentMonth(),
        category: hnCategory,
        memberId: member.id,
        memberName: member.name.slice(0, 120),
        memberNumber: (member.memberNumber || '').slice(0, 30),
        reason: hnReason.trim().slice(0, 300),
        awardedBy: uid,
        awardedByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
      });
      setHnReason('');
      showNotice('success', `${member.name}-কে সম্মাননা প্রদান করা হয়েছে।`);
    } catch {
      showNotice('error', 'সম্মাননা সংরক্ষণ করা যায়নি।');
    } finally {
      setHnBusy(false);
    }
  };

  const realLeaderboard = useMemo(() => {
    const chandaMap = new Map<string, number>();
    for (const en of entries) {
      if (en.type === 'income' && en.memberId) {
        chandaMap.set(en.memberId, (chandaMap.get(en.memberId) || 0) + Number(en.amount || 0));
      }
    }
    const motmCount = new Map<string, number>();
    for (const mt of matches) {
      if (mt.manOfMatch) {
        const key = mt.manOfMatch.trim().toLowerCase();
        motmCount.set(key, (motmCount.get(key) || 0) + 1);
      }
    }
    return members
      .filter((m) => m.status === 'active')
      .map((m) => {
        const paid = chandaMap.get(m.id) || 0;
        const motm = motmCount.get(m.name.trim().toLowerCase()) || 0;
        const honorCnt = honors.filter((h) => h.memberId === m.id).length;
        const score = Math.round(paid / 100) + motm * 10 + honorCnt * 15;
        return { member: m, paid, motm, honorCnt, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }, [members, entries, matches, honors]);

  if (mode === 'fundraising') {
    const totalRaised = donations.reduce((s, d) => s + Number(d.amount || 0), 0);
    return (
      <div className="space-y-4">
        <section className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <HandCoins className="h-5 w-5 text-[#059669]" />
              <span>তহবিল সংগ্রহ ও দাতা ব্যবস্থাপনা</span>
            </h2>
            <p className="text-xs text-[#47635A]">বিশেষ উদ্যোগে অনুদান সংগ্রহ ও স্বচ্ছ হিসাব</p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট সংগৃহীত</p>
            <p className="text-xl font-extrabold text-[#065F46]">৳{toBanglaDigits(totalRaised)}</p>
          </div>
        </section>

        {canManageFundraising && !isReadOnly && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form onSubmit={handleAddCampaign} className="glass-surface space-y-3 rounded-[22px] p-5">
              <h3 className="text-sm font-bold text-[#10231C]">নতুন ক্যাম্পেইন শুরু করুন</h3>
              <input
                type="text"
                value={campTitle}
                onChange={(e) => setCampTitle(e.target.value)}
                placeholder="ক্যাম্পেইনের শিরোনাম *"
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  value={campTarget}
                  onChange={(e) => setCampTarget(e.target.value)}
                  placeholder="লক্ষ্য (৳) *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="date"
                  value={campDeadline}
                  onChange={(e) => setCampDeadline(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={campDesc}
                onChange={(e) => setCampDesc(e.target.value)}
                placeholder="উদ্দেশ্য ও বিবরণ…"
                className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
              />
              <button
                type="submit"
                disabled={campBusy}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>ক্যাম্পেইন চালু করুন</span>
              </button>
            </form>

            <form onSubmit={handleAddDonation} className="glass-surface space-y-3 rounded-[22px] p-5">
              <h3 className="text-sm font-bold text-[#10231C]">নতুন অনুদান এন্ট্রি</h3>
              <select
                value={donCampId}
                onChange={(e) => setDonCampId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="">ক্যাম্পেইন নির্বাচন করুন</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  value={donName}
                  onChange={(e) => setDonName(e.target.value)}
                  placeholder="দাতার নাম *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="number"
                  value={donAmount}
                  onChange={(e) => setDonAmount(e.target.value)}
                  placeholder="পরিমাণ (৳) *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <select
                  value={donMethod}
                  onChange={(e) => setDonMethod(e.target.value as 'Cash' | 'bKash' | 'Nagad' | 'Bank')}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                >
                  <option value="Cash">নগদ</option>
                  <option value="bKash">বিকাশ</option>
                  <option value="Nagad">নগদ (অ্যাপ)</option>
                  <option value="Bank">ব্যাংক</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={donBusy || campaigns.length === 0}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>অনুদান সংরক্ষণ করুন</span>
              </button>
            </form>
          </div>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {campaigns.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <HandCoins className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো ফান্ডরেইজিং ক্যাম্পেইন চালু নেই</p>
            </div>
          ) : (
            campaigns.map((c) => {
              const raised = donations
                .filter((d) => d.campaignId === c.id)
                .reduce((s, d) => s + Number(d.amount || 0), 0);
              const pct = c.targetAmount > 0 ? Math.min(100, Math.round((raised / c.targetAmount) * 100)) : 0;
              return (
                <article key={c.id} className="list-card space-y-2 rounded-[20px] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-[#10231C]">{c.title}</h4>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-[#065F46]">
                      {toBanglaDigits(pct)}%
                    </span>
                  </div>
                  {c.description && <p className="text-xs text-[#47635A]">{c.description}</p>}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                    <div className="h-full bg-[#059669]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="flex items-center justify-between text-xs tabular-nums text-[#47635A]">
                    <span>সংগ্রহ: <strong>৳{toBanglaDigits(raised)}</strong></span>
                    <span>লক্ষ্য: ৳{toBanglaDigits(c.targetAmount)}</span>
                  </p>
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  if (mode === 'sponsors') {
    const tierLabel: Record<SponsorRecord['tier'], string> = {
      title: 'টাইটেল স্পন্সর',
      gold: 'গোল্ড',
      silver: 'সিলভার',
      partner: 'পার্টনার',
    };
    const statusLabel: Record<SponsorRecord['status'], string> = {
      lead: 'প্রস্তাবিত',
      negotiating: 'আলোচনা চলছে',
      confirmed: 'নিশ্চিত',
      paid: 'পরিশোধিত',
      closed: 'সম্পন্ন',
    };
    return (
      <div className="space-y-4">
        {canManageSponsors && !isReadOnly && (
          <form onSubmit={handleAddSponsor} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <Briefcase className="h-5 w-5 text-[#059669]" />
              <span>স্পন্সর CRM ও চুক্তি যুক্ত করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={spName}
                onChange={(e) => setSpName(e.target.value)}
                placeholder="প্রতিষ্ঠান বা স্পন্সরের নাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={spContact}
                onChange={(e) => setSpContact(e.target.value)}
                placeholder="যোগাযোগকারী ব্যক্তি"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="tel"
                value={spPhone}
                onChange={(e) => setSpPhone(e.target.value)}
                placeholder="ফোন নম্বর"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <select
                value={spTier}
                onChange={(e) => setSpTier(e.target.value as SponsorRecord['tier'])}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="title">টাইটেল স্পন্সর</option>
                <option value="gold">গোল্ড স্পন্সর</option>
                <option value="silver">সিলভার স্পন্সর</option>
                <option value="partner">কমিউনিটি পার্টনার</option>
              </select>
              <input
                type="number"
                value={spCommit}
                onChange={(e) => setSpCommit(e.target.value)}
                placeholder="প্রতিশ্রুত (৳)"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="number"
                value={spPaid}
                onChange={(e) => setSpPaid(e.target.value)}
                placeholder="আদায় (৳)"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={spStatus}
                onChange={(e) => setSpStatus(e.target.value as SponsorRecord['status'])}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="lead">প্রস্তাবিত</option>
                <option value="negotiating">আলোচনা চলছে</option>
                <option value="confirmed">নিশ্চিত</option>
                <option value="paid">পরিশোধিত</option>
              </select>
              <button
                type="submit"
                disabled={spBusy || !spName.trim()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>স্পন্সর যুক্ত করুন</span>
              </button>
            </div>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {sponsors.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <Briefcase className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">এখনো কোনো স্পন্সর যুক্ত হয়নি</p>
            </div>
          ) : (
            sponsors.map((s) => (
              <article key={s.id} className="list-card space-y-2 rounded-[20px] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">{s.name}</p>
                    <p className="text-xs text-[#47635A]">
                      {tierLabel[s.tier]} · {statusLabel[s.status]}
                    </p>
                  </div>
                </div>
                {(s.contactName || s.phone) && (
                  <p className="text-xs text-[#47635A]">
                    {s.contactName} {s.phone ? `· ${s.phone}` : ''}
                  </p>
                )}
                <p className="text-xs font-semibold tabular-nums text-[#065F46]">
                  প্রতিশ্রুত: ৳{toBanglaDigits(s.committedAmount)} · আদায়: ৳{toBanglaDigits(s.paidAmount)}
                </p>
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  if (mode === 'alumni') {
    return (
      <div className="space-y-4">
        {canManageCommittee && !isReadOnly && (
          <form onSubmit={handleAddAlumni} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <GraduationCap className="h-5 w-5 text-[#059669]" />
              <span>প্রাক্তন সদস্য (অ্যালামনাই) যোগ করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <input
                type="text"
                value={alName}
                onChange={(e) => setAlName(e.target.value)}
                placeholder="নাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={alBatch}
                onChange={(e) => setAlBatch(e.target.value)}
                placeholder="ব্যাচ / সাল *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={alProf}
                onChange={(e) => setAlProf(e.target.value)}
                placeholder="পেশা / বর্তমান অবস্থান"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={alCity}
                onChange={(e) => setAlCity(e.target.value)}
                placeholder="শহর"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="tel"
                value={alPhone}
                onChange={(e) => setAlPhone(e.target.value)}
                placeholder="মোবাইল (ঐচ্ছিক)"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={alBusy || !alName.trim() || !alBatch.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              <span>অ্যালামনাই যুক্ত করুন</span>
            </button>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {alumni.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <GraduationCap className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">প্রাক্তন সদস্য ডিরেক্টরি এখনো খালি</p>
            </div>
          ) : (
            alumni.map((a) => (
              <article key={a.id} className="list-card space-y-1 rounded-[20px] p-4">
                <p className="text-sm font-bold text-[#10231C]">{a.name}</p>
                <p className="text-xs font-semibold text-[#059669]">ব্যাচ: {a.batchYear}</p>
                {a.profession && <p className="text-xs text-[#47635A]">{a.profession}{a.city ? ` · ${a.city}` : ''}</p>}
                {a.allowContact && a.contactPhone && (
                  <p className="text-xs tabular-nums text-[#47635A]">{a.contactPhone}</p>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  if (mode === 'volunteers') {
    return (
      <div className="space-y-4">
        {canManageWelfare && !isReadOnly && (
          <form onSubmit={handleAddVolunteerSlot} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <HandHelping className="h-5 w-5 text-[#059669]" />
              <span>নতুন স্বেচ্ছাসেবক কাজের স্লট তৈরি করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <input
                type="text"
                value={volEventName}
                onChange={(e) => setVolEventName(e.target.value)}
                placeholder="উদ্যোগ / অনুষ্ঠানের নাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={volRoleTitle}
                onChange={(e) => setVolRoleTitle(e.target.value)}
                placeholder="দায়িত্বের ধরন *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="date"
                value={volDate}
                onChange={(e) => setVolDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={volShift}
                onChange={(e) => setVolShift(e.target.value)}
                placeholder="সময় / শিফট"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="number"
                value={volCap}
                onChange={(e) => setVolCap(e.target.value)}
                placeholder="জনবল সংখ্যা"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={volBusy || !volEventName.trim() || !volRoleTitle.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>স্লট প্রকাশ করুন</span>
            </button>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {slots.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <HandHelping className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো স্বেচ্ছাসেবক কাজের স্লট নেই</p>
            </div>
          ) : (
            slots.map((s) => {
              const joined = (s.signups || []).some((u) => u.uid === uid);
              const count = (s.signups || []).length;
              return (
                <article key={s.id} className="list-card flex flex-col justify-between gap-3 rounded-[20px] p-4">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">{s.roleTitle}</p>
                    <p className="text-xs text-[#47635A]">
                      {s.eventName} · {s.date} · {s.shiftTime}
                    </p>
                    <p className="mt-1 text-xs font-semibold tabular-nums text-[#065F46]">
                      যুক্ত হয়েছেন: {toBanglaDigits(count)} / {toBanglaDigits(s.capacity)} জন
                    </p>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => void handleToggleVolunteerSignup(s)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap ${
                        joined
                          ? 'border border-[#059669] bg-emerald-50 text-[#065F46]'
                          : 'bg-[#059669] text-white'
                      }`}
                    >
                      {joined ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      <span>{joined ? 'যুক্ত আছেন (বাতিল করুন)' : 'স্বেচ্ছাসেবক হিসেবে যোগ দিন'}</span>
                    </button>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  if (mode === 'relief') {
    return (
      <div className="space-y-4">
        {canManageWelfare && !isReadOnly && (
          <form onSubmit={handleAddRelief} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <HandHelping className="h-5 w-5 text-[#059669]" />
              <span>নতুন ত্রাণ বিতরণ কার্যক্রম</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={rlTitle}
                onChange={(e) => setRlTitle(e.target.value)}
                placeholder="কার্যক্রমের নাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={rlArea}
                onChange={(e) => setRlArea(e.target.value)}
                placeholder="বিতরণ এলাকা *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={rlItem}
                onChange={(e) => setRlItem(e.target.value)}
                placeholder="সামগ্রী (চাল, কম্বল ইত্যাদি) *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="number"
                value={rlFamily}
                onChange={(e) => setRlFamily(e.target.value)}
                placeholder="উপকারভোগী পরিবার"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="number"
                value={rlBudget}
                onChange={(e) => setRlBudget(e.target.value)}
                placeholder="বাজেট (৳)"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="date"
                value={rlDate}
                onChange={(e) => setRlDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={rlBusy || !rlTitle.trim() || !rlArea.trim() || !rlItem.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>ত্রাণ রেকর্ড যোগ করুন</span>
            </button>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {reliefs.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <HandHelping className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো ত্রাণ সমন্বয় রেকর্ড নেই</p>
            </div>
          ) : (
            reliefs.map((r) => (
              <article key={r.id} className="list-card space-y-2 rounded-[20px] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">{r.driveTitle}</p>
                    <p className="text-xs text-[#47635A]">{r.area} · {r.distributedDate}</p>
                  </div>
                  <span className="text-xs font-bold text-[#065F46]">
                    {r.status === 'completed' ? 'সম্পন্ন' : r.status === 'distributing' ? 'বিতরণ চলছে' : 'পরিকল্পনা'}
                  </span>
                </div>
                <p className="text-xs text-[#10231C]">{r.itemSummary}</p>
                <p className="text-xs tabular-nums text-[#47635A]">
                  পরিবার: {toBanglaDigits(r.familyCount)} · বাজেট: ৳{toBanglaDigits(r.totalBudget)}
                </p>
                {canManageWelfare && !isReadOnly && r.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() =>
                      void updateDoc(doc(db, 'reliefDistributions', r.id), {
                        status: 'completed',
                        updatedAt: serverTimestamp(),
                      })
                    }
                    className="min-h-[38px] rounded-xl bg-emerald-50 px-3 text-xs font-bold text-[#065F46]"
                  >
                    বিতরণ সম্পন্ন হিসেবে চিহ্নিত করুন
                  </button>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  if (mode === 'training') {
    return (
      <div className="space-y-4">
        {canManageWelfare && !isReadOnly && (
          <form onSubmit={handleAddCourse} className="glass-surface space-y-3 rounded-[22px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <BookOpen className="h-5 w-5 text-[#059669]" />
              <span>নতুন প্রশিক্ষণ ও কর্মশালা যোগ করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <input
                type="text"
                value={trTitle}
                onChange={(e) => setTrTitle(e.target.value)}
                placeholder="কর্মশালার শিরোনাম *"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <input
                type="text"
                value={trTrainer}
                onChange={(e) => setTrTrainer(e.target.value)}
                placeholder="প্রশিক্ষক / বক্তা"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="date"
                value={trDate}
                onChange={(e) => setTrDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={trVenue}
                onChange={(e) => setTrVenue(e.target.value)}
                placeholder="স্থান"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={trCat}
                onChange={(e) => setTrCat(e.target.value)}
                placeholder="বিষয় / ক্যাটাগরি"
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="number"
                value={trCap}
                onChange={(e) => setTrCap(e.target.value)}
                placeholder="সর্বোচ্চ আসন"
                className="min-h-[44px] w-32 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <button
                type="submit"
                disabled={trBusy || !trTitle.trim()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>কোর্স প্রকাশ করুন</span>
              </button>
            </div>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {courses.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <BookOpen className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো প্রশিক্ষণ বা কর্মশালা এখনো যুক্ত হয়নি</p>
            </div>
          ) : (
            courses.map((c) => {
              const enrolled = (c.participants || []).some((p) => p.uid === uid);
              const count = (c.participants || []).length;
              return (
                <article key={c.id} className="list-card flex flex-col justify-between gap-3 rounded-[20px] p-4">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">{c.title}</p>
                    <p className="text-xs text-[#47635A]">
                      {c.category} · {c.date} · {c.venue}
                    </p>
                    {c.trainer && <p className="mt-0.5 text-xs text-[#065F46]">প্রশিক্ষক: {c.trainer}</p>}
                    <p className="mt-1 text-xs tabular-nums text-[#47635A]">
                      অংশগ্রহণকারী: {toBanglaDigits(count)} / {toBanglaDigits(c.capacity)} জন
                    </p>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => void handleToggleCourseEnroll(c)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap ${
                        enrolled
                          ? 'border border-[#059669] bg-emerald-50 text-[#065F46]'
                          : 'bg-[#059669] text-white'
                      }`}
                    >
                      {enrolled ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      <span>{enrolled ? 'নিবন্ধিত (বাতিল করুন)' : 'নিবন্ধন করুন'}</span>
                    </button>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  // ACHIEVEMENTS & LEADERBOARD
  const catLabel: Record<MonthlyHonor['category'], string> = {
    best_member: 'সেরা সদস্য',
    best_player: 'সেরা খেলোয়াড়',
    top_contributor: 'সেরা অবদানকারী',
  };

  return (
    <div className="space-y-4">
      {canManageCommittee && !isReadOnly && (
        <form onSubmit={handleAwardHonor} className="glass-surface space-y-3 rounded-[22px] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <Award className="h-5 w-5 text-[#059669]" />
            <span>মাসিক সম্মাননা প্রদান করুন</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select
              value={hnMemberId}
              onChange={(e) => setHnMemberId(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="">সদস্য নির্বাচন করুন *</option>
              {members.filter((m) => m.status === 'active').map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.memberNumber})</option>
              ))}
            </select>
            <select
              value={hnCategory}
              onChange={(e) => setHnCategory(e.target.value as MonthlyHonor['category'])}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="best_member">মাসের সেরা সদস্য</option>
              <option value="best_player">সেরা খেলোয়াড়</option>
              <option value="top_contributor">সেরা অবদানকারী</option>
            </select>
            <input
              type="month"
              value={hnMonth}
              onChange={(e) => setHnMonth(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={hnReason}
              onChange={(e) => setHnReason(e.target.value)}
              placeholder="সম্মাননার কারণ"
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={hnBusy || !hnMemberId}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
          >
            <Trophy className="h-4 w-4" />
            <span>সম্মাননা ঘোষণা করুন</span>
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="glass-surface space-y-3 rounded-[22px] p-5">
          <h3 className="text-sm font-bold text-[#10231C]">মাসিক সম্মাননা তালিকা</h3>
          {honors.length === 0 ? (
            <p className="text-xs text-[#47635A]">এখনো কোনো সম্মাননা ঘোষণা করা হয়নি।</p>
          ) : (
            <div className="space-y-2">
              {honors.map((h) => (
                <div key={h.id} className="list-card flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#10231C]">{h.memberName}</p>
                    <p className="text-[#47635A]">{catLabel[h.category]} · {h.month}{h.reason ? ` · ${h.reason}` : ''}</p>
                  </div>
                  <Award className="h-5 w-5 shrink-0 text-amber-500" />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass-surface space-y-3 rounded-[22px] p-5">
          <h3 className="text-sm font-bold text-[#10231C]">সক্রিয়তা লিডারবোর্ড (বাস্তব ডেটা)</h3>
          {realLeaderboard.length === 0 ? (
            <p className="text-xs text-[#47635A]">কোনো সক্রিয় সদস্য নেই।</p>
          ) : (
            <div className="space-y-2">
              {realLeaderboard.map((row, idx) => (
                <div key={row.member.id} className="list-card flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 font-bold tabular-nums text-[#065F46]">
                      {toBanglaDigits(idx + 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#10231C]">{row.member.name}</p>
                      <p className="text-[#47635A] tabular-nums">
                        চাঁদা ৳{toBanglaDigits(row.paid)} · সেরা খেলোয়াড় {toBanglaDigits(row.motm)}
                      </p>
                    </div>
                  </div>
                  <span className="font-extrabold tabular-nums text-[#059669]">
                    {toBanglaDigits(row.score)} পয়েন্ট
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
