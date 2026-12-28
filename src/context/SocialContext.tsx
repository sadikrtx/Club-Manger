import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  AidCaseStatus,
  type AidCasePrivateRecord,
  type AidCaseRecord,
  type AidCaseType,
  type BloodDonationRecord,
  type BloodDonorNoteRecord,
  type BloodDonorRecord,
  type BloodNeedRecord,
  BloodNeedStatus,
  BLOOD_NEED_URGENCY_META,
  buildYearlySocialSummaryCopyText,
  formatNeededTimeDisplay,
  getCurrentYearStr,
  getDonorEligibility,
  getLocalTodayIso,
  isBloodNeedActive,
  parseBloodNeedMeta,
  SOCIAL_LIMITS,
  type SocialActivityPhotoRecord,
  type SocialActivityRecipientRecord,
  type SocialActivityRecord,
  type SocialActivityType,
  type SocialActivityVolunteerRecord,
  type SocialBloodGroup,
  type YearlySocialSummary,
} from '../types/social';
import { db, handleFirestoreError } from '../lib/firebase';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { normalizeEmail } from '../lib/errors';
import { formatDateBnEn } from '../lib/finance';
import { formatMoneyBn, toBanglaDigits } from '../lib/format';
import { useAuth } from './AuthContext';
import { useFinance } from './FinanceContext';
import { useMembers } from './MembersContext';
import { usePlatform } from './PlatformContext';
import { useIdleActivation } from '../hooks/useIdleActivation';
import {
  AccountStatus,
  ClubRole,
  type MemberRecord,
  OperationType,
} from '../types/club';
import {
  ExpenseRequestStatus,
  MoneyEntryStatus,
  MoneyEntryType,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  AudienceScope,
  NoticeCategory,
  NoticeStatus,
} from '../types/noticeMeeting';

export interface LinkedFundraisingCampaign {
  id: string;
  clubId: string;
  title: string;
  description: string;
  targetAmount: number;
  fundId: string;
  deadline: string;
  status: 'active' | 'completed' | 'closed';
  showOnPublicPage: boolean;
  createdAt?: Timestamp | null;
}

export interface LinkedFundraisingDonation {
  id: string;
  clubId: string;
  campaignId: string;
  amount: number;
  date: string;
}

export interface SaveDonorInput {
  id?: string;
  isMember: boolean;
  memberId?: string;
  name: string;
  mobile: string;
  bloodGroup: SocialBloodGroup;
  area: string;
  upazila?: string;
  lastDonationDate: string;
  willingToDonate: boolean;
  note: string;
  archived?: boolean;
}

export interface CreateBloodNeedInput {
  bloodGroup: SocialBloodGroup;
  bags: number;
  hospital: string;
  contactPhone: string;
  neededDate: string;
  neededTime: string;
  details: string;
}

export interface SaveAidCaseInput {
  id?: string;
  isPrivate: boolean;
  publicTitle: string;
  recipientName: string;
  contactPhone: string;
  address: string;
  privateDetails: string;
  type: AidCaseType;
  description: string;
  targetAmount: number;
  fundId: string;
  photoConsent: boolean;
  photoDataUrl: string | null;
  photoChanged: boolean;
  photoRemoved: boolean;
  createLinkedNotice?: boolean;
  urgentNotice?: boolean;
}

export interface SaveSocialActivityInput {
  id?: string;
  name: string;
  type: SocialActivityType;
  date: string;
  place: string;
  details: string;
  budget: number;
  fundId: string;
  beneficiaryCount: number;
  beneficiaryLabel: string;
}

export interface AidCaseMoneySummary {
  collected: number;
  given: number;
  remaining: number;
  targetReached: boolean;
  progressPct: number;
  donations: MoneyEntryRecord[];
  expenses: MoneyEntryRecord[];
  otherIncomes: MoneyEntryRecord[];
  pendingRequests: ExpenseRequestRecord[];
}

export interface SocialActivityMoneySummary {
  income: number;
  expense: number;
  net: number;
  entries: MoneyEntryRecord[];
  pendingRequests: ExpenseRequestRecord[];
}

export interface MemberDonationStats {
  count: number;
  lastDonationDate: string;
  donorId: string | null;
}

export interface SocialContextValue {
  donors: BloodDonorRecord[];
  activeDonors: BloodDonorRecord[];
  donorNoteMap: Record<string, string>;
  donations: BloodDonationRecord[];
  bloodNeeds: BloodNeedRecord[];
  activeBloodNeeds: BloodNeedRecord[];
  aidCases: AidCaseRecord[];
  openAidCases: AidCaseRecord[];
  aidCasePrivateMap: Record<string, AidCasePrivateRecord>;
  aidCasePhotoMap: Record<string, string>;
  activities: SocialActivityRecord[];
  activityVolunteers: SocialActivityVolunteerRecord[];
  activityPhotos: SocialActivityPhotoRecord[];
  activityRecipients: SocialActivityRecipientRecord[];
  fundraisingCampaigns: LinkedFundraisingCampaign[];
  campaignRaisedMap: Record<string, { total: number; count: number }>;
  loading: boolean;
  canEditSocial: boolean;
  isCommittee: boolean;
  hasHomeShortcut: boolean;
  eligibleDonorCount: number;
  yearlySummary: YearlySocialSummary;
  getLinkedCampaignForAidCase: (aidCase: AidCaseRecord) => LinkedFundraisingCampaign | null;
  getDonorStats: (donor: BloodDonorRecord) => { count: number; lastDonationDate: string };
  getMemberDonationStats: (memberId: string) => MemberDonationStats;
  getAidCaseMoneySummary: (caseId: string) => AidCaseMoneySummary;
  getActivityMoneySummary: (activityId: string) => SocialActivityMoneySummary;
  getActivityVolunteers: (activityId: string) => SocialActivityVolunteerRecord[];
  getActivityPhotos: (activityId: string) => SocialActivityPhotoRecord[];
  getActivityRecipients: (activityId: string) => SocialActivityRecipientRecord[];
  saveDonor: (input: SaveDonorInput) => Promise<BloodDonorRecord>;
  toggleDonorWilling: (donor: BloodDonorRecord, willing: boolean) => Promise<void>;
  recordBloodDonation: (
    donor: BloodDonorRecord,
    date: string,
    placeOrFor: string,
  ) => Promise<void>;
  createBloodNeed: (input: CreateBloodNeedInput) => Promise<BloodNeedRecord>;
  fulfillBloodNeed: (need: BloodNeedRecord) => Promise<void>;
  saveAidCase: (input: SaveAidCaseInput) => Promise<AidCaseRecord>;
  closeAidCase: (
    aidCase: AidCaseRecord,
    status: AidCaseStatus.COMPLETED | AidCaseStatus.CLOSED,
    closingAmountGiven: number,
    closingDate: string,
    closingNote: string,
  ) => Promise<void>;
  saveSocialActivity: (input: SaveSocialActivityInput) => Promise<SocialActivityRecord>;
  joinActivityAsVolunteer: (activityId: string) => Promise<void>;
  leaveActivityAsVolunteer: (activityId: string) => Promise<void>;
  addMemberVolunteer: (activityId: string, member: MemberRecord) => Promise<void>;
  removeVolunteer: (volId: string) => Promise<void>;
  addActivityPhoto: (activityId: string, dataUrl: string, caption: string) => Promise<void>;
  deleteActivityPhoto: (photoId: string) => Promise<void>;
  addActivityRecipient: (
    activityId: string,
    name: string,
    itemReceived: string,
  ) => Promise<void>;
  deleteActivityRecipient: (recId: string) => Promise<void>;
  canRecordDonationForDonor: (donor: BloodDonorRecord) => boolean;
  canToggleWillingForDonor: (donor: BloodDonorRecord) => boolean;
}

export const SocialContext = createContext<SocialContextValue | null>(null);

export function SocialProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile, clubProfile } = useAuth();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { members } = useMembers();
  const { entries, expenseRequests } = useFinance();

  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);

  const isCommittee = isApproved && profile?.role !== ClubRole.MEMBER;
  const canEditSocial =
    isApproved &&
    (profile?.role === ClubRole.PRESIDENT ||
      profile?.role === ClubRole.GENERAL_SECRETARY ||
      profile?.role === ClubRole.SOCIAL_WELFARE_SECRETARY);

  const userEmailLower = normalizeEmail(firebaseUser?.email || profile?.email || '');
  const actorName = (profile?.name || 'ব্যবহারকারী').slice(0, 100);

  const [donors, setDonors] = useState<BloodDonorRecord[]>([]);
  const [donorNoteMap, setDonorNoteMap] = useState<Record<string, string>>({});
  const [donations, setDonations] = useState<BloodDonationRecord[]>([]);
  const [bloodNeeds, setBloodNeeds] = useState<BloodNeedRecord[]>([]);
  const [aidCases, setAidCases] = useState<AidCaseRecord[]>([]);
  const [aidCasePrivateMap, setAidCasePrivateMap] = useState<Record<string, AidCasePrivateRecord>>({});
  const [aidCasePhotoMap, setAidCasePhotoMap] = useState<Record<string, string>>({});
  const [activities, setActivities] = useState<SocialActivityRecord[]>([]);
  const [activityVolunteers, setActivityVolunteers] = useState<SocialActivityVolunteerRecord[]>([]);
  const [activityPhotos, setActivityPhotos] = useState<SocialActivityPhotoRecord[]>([]);
  const [activityRecipients, setActivityRecipients] = useState<SocialActivityRecipientRecord[]>([]);
  const [fundraisingCampaigns, setFundraisingCampaigns] = useState<LinkedFundraisingCampaign[]>([]);
  const [fundraisingDonations, setFundraisingDonations] = useState<LinkedFundraisingDonation[]>([]);
  const [loading, setLoading] = useState(true);

  const shouldSubscribeSocialDetails = useIdleActivation(
    isApproved && Boolean(firebaseUser),
    ['/social', '/fundraising', '/relief'],
    false,
    800,
  );

  useEffect(() => {
    if (!isApproved || !firebaseUser) {
      setDonors([]);
      setBloodNeeds([]);
      setAidCases([]);
      setActivities([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let donorsReady = false;

    const unsubDonors = onSnapshot(
      query(collection(db, 'bloodDonors'), limit(500)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BloodDonorRecord)
          .sort((a, b) => a.name.localeCompare(b.name));
        setDonors(list);
        donorsReady = true;
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'bloodDonors');
      },
    );

    const unsubNeeds = onSnapshot(
      query(collection(db, 'bloodNeeds'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BloodNeedRecord)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setBloodNeeds(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bloodNeeds'),
    );

    const unsubCases = onSnapshot(
      query(collection(db, 'aidCases'), limit(300)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as AidCaseRecord)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setAidCases(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'aidCases'),
    );

    const unsubActivities = onSnapshot(
      query(collection(db, 'socialActivities'), limit(300)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SocialActivityRecord)
          .sort((a, b) => {
            if (b.date !== a.date) return b.date.localeCompare(a.date);
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
        setActivities(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'socialActivities'),
    );

    const fallbackTimer = window.setTimeout(() => {
      if (!donorsReady) setLoading(false);
    }, 3000);

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubDonors();
      unsubNeeds();
      unsubCases();
      unsubActivities();
    };
  }, [isApproved, firebaseUser]);

  // Defer detailed social/fundraising/photo/committee listeners until /social navigation or idle
  useEffect(() => {
    if (!shouldSubscribeSocialDetails || !isApproved || !firebaseUser) {
      if (!isApproved || !firebaseUser) {
        setDonorNoteMap({});
        setDonations([]);
        setAidCasePrivateMap({});
        setAidCasePhotoMap({});
        setActivityVolunteers([]);
        setActivityPhotos([]);
        setActivityRecipients([]);
        setFundraisingCampaigns([]);
        setFundraisingDonations([]);
      }
      return;
    }

    const unsubDonations = onSnapshot(
      query(collection(db, 'bloodDonations'), limit(1000)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BloodDonationRecord)
          .sort((a, b) => {
            if (b.date !== a.date) return b.date.localeCompare(a.date);
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
        setDonations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bloodDonations'),
    );

    const unsubCasePhotos = onSnapshot(
      query(collection(db, 'aidCasePhotos'), limit(200)),
      (snap) => {
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { caseId?: string; dataUrl?: string };
          if (data.dataUrl) map[data.caseId || d.id] = data.dataUrl;
        });
        setAidCasePhotoMap(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'aidCasePhotos'),
    );

    const unsubVolunteers = onSnapshot(
      query(collection(db, 'socialActivityVolunteers'), limit(1000)),
      (snap) => {
        setActivityVolunteers(
          snap.docs.map((d) => d.data() as SocialActivityVolunteerRecord),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'socialActivityVolunteers'),
    );

    const unsubActPhotos = onSnapshot(
      query(collection(db, 'socialActivityPhotos'), limit(500)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as SocialActivityPhotoRecord)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setActivityPhotos(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'socialActivityPhotos'),
    );

    // Strictly committee-only listeners (members NEVER query these!)
    const unsubDonorNotes = isCommittee
      ? onSnapshot(
          query(collection(db, 'bloodDonorNotes'), limit(500)),
          (snap) => {
            const map: Record<string, string> = {};
            snap.docs.forEach((d) => {
              const data = d.data() as BloodDonorNoteRecord;
              map[data.donorId || d.id] = data.note || '';
            });
            setDonorNoteMap(map);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'bloodDonorNotes'),
        )
      : () => {};

    const unsubCasePrivate = isCommittee
      ? onSnapshot(
          query(collection(db, 'aidCasePrivate'), limit(300)),
          (snap) => {
            const map: Record<string, AidCasePrivateRecord> = {};
            snap.docs.forEach((d) => {
              const data = d.data() as AidCasePrivateRecord;
              map[data.caseId || d.id] = data;
            });
            setAidCasePrivateMap(map);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'aidCasePrivate'),
        )
      : () => {};

    const unsubRecipients = isCommittee
      ? onSnapshot(
          query(collection(db, 'socialActivityRecipients'), limit(1000)),
          (snap) => {
            setActivityRecipients(
              snap.docs.map((d) => d.data() as SocialActivityRecipientRecord),
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'socialActivityRecipients'),
        )
      : () => {};

    if (!isCommittee) {
      setDonorNoteMap({});
      setAidCasePrivateMap({});
      setActivityRecipients([]);
    }

    const unsubCampaigns = onSnapshot(
      query(collection(db, 'fundraisingCampaigns'), where('clubId', '==', effectiveClubId), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as LinkedFundraisingCampaign)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setFundraisingCampaigns(list);
      },
      () => {},
    );

    const unsubFundDonations = onSnapshot(
      query(collection(db, 'fundraisingDonations'), where('clubId', '==', effectiveClubId), limit(500)),
      (snap) => {
        setFundraisingDonations(
          snap.docs.map((d) => d.data() as LinkedFundraisingDonation),
        );
      },
      () => {},
    );

    return () => {
      unsubDonations();
      unsubCasePhotos();
      unsubVolunteers();
      unsubActPhotos();
      unsubDonorNotes();
      unsubCasePrivate();
      unsubRecipients();
      unsubCampaigns();
      unsubFundDonations();
    };
  }, [shouldSubscribeSocialDetails, isApproved, isCommittee, firebaseUser, effectiveClubId]);

  const activeDonors = useMemo(
    () => donors.filter((d) => !d.archived),
    [donors],
  );

  const activeBloodNeeds = useMemo(
    () => bloodNeeds.filter(isBloodNeedActive),
    [bloodNeeds],
  );

  const openAidCases = useMemo(
    () => aidCases.filter((c) => c.status === AidCaseStatus.OPEN),
    [aidCases],
  );

  const campaignRaisedMap = useMemo(() => {
    const map: Record<string, { total: number; count: number }> = {};
    for (const d of fundraisingDonations) {
      if (!map[d.campaignId]) map[d.campaignId] = { total: 0, count: 0 };
      map[d.campaignId].total += d.amount;
      map[d.campaignId].count += 1;
    }
    return map;
  }, [fundraisingDonations]);

  const getLinkedCampaignForAidCase = useCallback(
    (aidCase: AidCaseRecord): LinkedFundraisingCampaign | null => {
      const marker = `[কেস:${aidCase.id}]`;
      return (
        fundraisingCampaigns.find(
          (c) =>
            c.description.includes(marker) ||
            c.title.trim() === aidCase.publicTitle.trim(),
        ) || null
      );
    },
    [fundraisingCampaigns],
  );

  const getDonorStats = useCallback(
    (donor: BloodDonorRecord) => {
      const list = donations.filter((dn) => dn.donorId === donor.id);
      const count = list.length;
      let latest = donor.lastDonationDate || '';
      for (const dn of list) {
        if (dn.date && dn.date > latest) latest = dn.date;
      }
      return { count, lastDonationDate: latest };
    },
    [donations],
  );

  const getMemberDonationStats = useCallback(
    (memberId: string): MemberDonationStats => {
      const linkedDonor = activeDonors.find((d) => d.memberId === memberId) || null;
      const list = donations.filter(
        (dn) => dn.memberId === memberId || (linkedDonor && dn.donorId === linkedDonor.id),
      );
      let latest = linkedDonor?.lastDonationDate || '';
      for (const dn of list) {
        if (dn.date && dn.date > latest) latest = dn.date;
      }
      return {
        count: list.length,
        lastDonationDate: latest,
        donorId: linkedDonor?.id || null,
      };
    },
    [activeDonors, donations],
  );

  const eligibleDonorCount = useMemo(() => {
    return activeDonors.filter((d) => {
      if (!d.willingToDonate) return false;
      const stats = getDonorStats(d);
      return getDonorEligibility(stats.lastDonationDate).eligible;
    }).length;
  }, [activeDonors, getDonorStats]);

  const hasHomeShortcut = activeBloodNeeds.length > 0 || openAidCases.length > 0;

  const getAidCaseMoneySummary = useCallback(
    (caseId: string): AidCaseMoneySummary => {
      const aidCase = aidCases.find((c) => c.id === caseId);
      const tagged = entries.filter(
        (e) => e.aidCaseId === caseId && e.status === MoneyEntryStatus.ACTIVE,
      );
      const donationsList = tagged.filter((e) => e.type === MoneyEntryType.DONATION);
      const otherIncomes = tagged.filter((e) => e.type === MoneyEntryType.INCOME);
      const expensesList = tagged.filter((e) => e.type === MoneyEntryType.EXPENSE);

      const collected =
        donationsList.reduce((s, e) => s + e.amount, 0) +
        otherIncomes.reduce((s, e) => s + e.amount, 0);
      const given = expensesList.reduce((s, e) => s + e.amount, 0);
      const remaining = collected - given;
      const target = aidCase?.targetAmount || 0;
      const targetReached = target > 0 && collected >= target;
      const progressPct =
        target > 0 ? Math.min(100, Math.round((collected / target) * 100)) : 0;

      const pendingRequests = expenseRequests.filter(
        (r) =>
          r.aidCaseId === caseId &&
          (r.status === ExpenseRequestStatus.PENDING ||
            r.status === ExpenseRequestStatus.APPROVED),
      );

      return {
        collected,
        given,
        remaining,
        targetReached,
        progressPct,
        donations: donationsList,
        expenses: expensesList,
        otherIncomes,
        pendingRequests,
      };
    },
    [aidCases, entries, expenseRequests],
  );

  const getActivityMoneySummary = useCallback(
    (activityId: string): SocialActivityMoneySummary => {
      const tagged = entries.filter(
        (e) => e.socialActivityId === activityId && e.status === MoneyEntryStatus.ACTIVE,
      );
      const income = tagged
        .filter(
          (e) =>
            e.type === MoneyEntryType.INCOME || e.type === MoneyEntryType.DONATION,
        )
        .reduce((s, e) => s + e.amount, 0);
      const expense = tagged
        .filter((e) => e.type === MoneyEntryType.EXPENSE)
        .reduce((s, e) => s + e.amount, 0);
      const pendingRequests = expenseRequests.filter(
        (r) =>
          r.socialActivityId === activityId &&
          (r.status === ExpenseRequestStatus.PENDING ||
            r.status === ExpenseRequestStatus.APPROVED),
      );
      return {
        income,
        expense,
        net: income - expense,
        entries: tagged,
        pendingRequests,
      };
    },
    [entries, expenseRequests],
  );

  const getActivityVolunteers = useCallback(
    (activityId: string) =>
      activityVolunteers.filter((v) => v.activityId === activityId),
    [activityVolunteers],
  );

  const getActivityPhotos = useCallback(
    (activityId: string) =>
      activityPhotos.filter((p) => p.activityId === activityId),
    [activityPhotos],
  );

  const getActivityRecipients = useCallback(
    (activityId: string) =>
      activityRecipients.filter((r) => r.activityId === activityId),
    [activityRecipients],
  );

  const yearlySummary = useMemo<YearlySocialSummary>(() => {
    const year = getCurrentYearStr();
    const totalActivities = activities.filter((a) =>
      a.date.startsWith(year),
    ).length;
    const totalDonations = donations.filter((dn) =>
      dn.date.startsWith(year),
    ).length;
    const completedAidCases = aidCases.filter((c) => {
      if (c.status !== AidCaseStatus.COMPLETED) return false;
      if (c.closingDate) return c.closingDate.startsWith(year);
      return true;
    }).length;
    const socialFundSpent = entries
      .filter(
        (e) =>
          e.status === MoneyEntryStatus.ACTIVE &&
          e.type === MoneyEntryType.EXPENSE &&
          e.fundId === 'social' &&
          e.date.startsWith(year),
      )
      .reduce((s, e) => s + e.amount, 0);
    const totalDonationCollected = entries
      .filter(
        (e) =>
          e.status === MoneyEntryStatus.ACTIVE &&
          e.type === MoneyEntryType.DONATION &&
          (e.fundId === 'social' || Boolean(e.aidCaseId) || Boolean(e.socialActivityId)) &&
          e.date.startsWith(year),
      )
      .reduce((s, e) => s + e.amount, 0);

    const base = {
      year,
      totalActivities,
      totalDonations,
      completedAidCases,
      socialFundSpent,
      totalDonationCollected,
    };
    return {
      ...base,
      copyText: buildYearlySocialSummaryCopyText(
        base,
        clubProfile?.nameEn,
        clubProfile?.nameBn,
      ),
    };
  }, [activities, donations, aidCases, entries, clubProfile?.nameEn, clubProfile?.nameBn]);

  const canToggleWillingForDonor = useCallback(
    (donor: BloodDonorRecord) => {
      if (canEditSocial) return true;
      return Boolean(
        isApproved &&
          userEmailLower &&
          donor.memberEmailLower &&
          userEmailLower === donor.memberEmailLower,
      );
    },
    [canEditSocial, isApproved, userEmailLower],
  );

  const canRecordDonationForDonor = useCallback(
    (donor: BloodDonorRecord) => {
      if (canEditSocial) return true;
      return Boolean(
        isApproved &&
          userEmailLower &&
          donor.memberEmailLower &&
          userEmailLower === donor.memberEmailLower,
      );
    },
    [canEditSocial, isApproved, userEmailLower],
  );

  const saveDonor = useCallback(
    async (input: SaveDonorInput): Promise<BloodDonorRecord> => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const isEdit = Boolean(input.id);
      const ref = isEdit
        ? doc(db, 'bloodDonors', input.id!)
        : doc(collection(db, 'bloodDonors'));

      let name = input.name.trim().slice(0, SOCIAL_LIMITS.NAME_MAX);
      let mobile = input.mobile.trim().slice(0, SOCIAL_LIMITS.MOBILE_MAX);
      let area = input.area.trim().slice(0, SOCIAL_LIMITS.AREA_MAX);
      let bloodGroup = input.bloodGroup;
      let memberId = '';
      let memberEmailLower = '';

      if (input.isMember && input.memberId) {
        const member = members.find((m) => m.id === input.memberId);
        if (member) {
          memberId = member.id;
          memberEmailLower = normalizeEmail(member.email || '');
          name = (name || member.name).slice(0, SOCIAL_LIMITS.NAME_MAX);
          mobile = (mobile || member.mobile).slice(0, SOCIAL_LIMITS.MOBILE_MAX);
          area = (area || member.address || '').slice(0, SOCIAL_LIMITS.AREA_MAX);
          bloodGroup = input.bloodGroup;
        }
      }

      const existingDonor = isEdit ? donors.find((d) => d.id === input.id) : null;
      const batch = writeBatch(db);
      const baseData = {
        id: ref.id,
        isMember: input.isMember,
        memberId: existingDonor ? existingDonor.memberId : memberId,
        memberEmailLower: existingDonor ? existingDonor.memberEmailLower : memberEmailLower,
        name,
        mobile,
        bloodGroup,
        area,
        upazila: (input.upazila || '').trim().slice(0, 120),
        lastDonationDate: input.lastDonationDate || '',
        donationCount: existingDonor ? existingDonor.donationCount : 0,
        willingToDonate: input.willingToDonate,
        archived: input.archived ?? existingDonor?.archived ?? false,
        createdBy: existingDonor?.createdBy || firebaseUser.uid,
        createdByName: existingDonor?.createdByName || actorName,
        updatedAt: serverTimestamp(),
      };

      if (isEdit) {
        batch.update(ref, baseData);
      } else {
        batch.set(ref, {
          ...baseData,
          createdAt: serverTimestamp(),
        });
      }

      const cleanNote = input.note.trim().slice(0, SOCIAL_LIMITS.NOTE_MAX);
      const noteRef = doc(db, 'bloodDonorNotes', ref.id);
      if (cleanNote) {
        batch.set(noteRef, {
          donorId: ref.id,
          note: cleanNote,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else if (isEdit && donorNoteMap[ref.id]) {
        batch.delete(noteRef);
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          isEdit ? OperationType.UPDATE : OperationType.CREATE,
          `bloodDonors/${ref.id}`,
        );
      }

      return { ...baseData, createdAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canEditSocial, members, donors, donorNoteMap, actorName],
  );

  const toggleDonorWilling = useCallback(
    async (donor: BloodDonorRecord, willing: boolean) => {
      if (!firebaseUser || !canToggleWillingForDonor(donor)) {
        throw new Error('permission-denied');
      }
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'bloodDonors', donor.id), {
          willingToDonate: willing,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bloodDonors/${donor.id}`);
      }
    },
    [firebaseUser, canToggleWillingForDonor],
  );

  const recordBloodDonation = useCallback(
    async (donor: BloodDonorRecord, date: string, placeOrFor: string) => {
      if (!firebaseUser || !canRecordDonationForDonor(donor)) {
        throw new Error('permission-denied');
      }
      const dnRef = doc(collection(db, 'bloodDonations'));
      const donorRef = doc(db, 'bloodDonors', donor.id);
      const nextLastDate =
        !donor.lastDonationDate || date >= donor.lastDonationDate
          ? date
          : donor.lastDonationDate;

      const batch = writeBatch(db);
      batch.set(dnRef, {
        id: dnRef.id,
        donorId: donor.id,
        donorName: donor.name,
        memberId: donor.memberId,
        memberEmailLower: donor.memberEmailLower,
        bloodGroup: donor.bloodGroup,
        date,
        placeOrFor: placeOrFor.trim().slice(0, SOCIAL_LIMITS.PLACE_MAX),
        recordedBy: firebaseUser.uid,
        recordedByName: actorName,
        createdAt: serverTimestamp(),
      });
      batch.update(donorRef, {
        lastDonationDate: nextLastDate,
        donationCount: donor.donationCount + 1,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `bloodDonations/${dnRef.id}`);
      }
    },
    [firebaseUser, canRecordDonationForDonor, actorName],
  );

  const createBloodNeed = useCallback(
    async (input: CreateBloodNeedInput): Promise<BloodNeedRecord> => {
      if (!firebaseUser || !canEditSocial || !profile?.role) {
        throw new Error('permission-denied');
      }
      const needRef = doc(collection(db, 'bloodNeeds'));
      const noticeRef = doc(collection(db, 'notices'));
      const batch = writeBatch(db);

      const needData = {
        id: needRef.id,
        bloodGroup: input.bloodGroup,
        bags: input.bags,
        hospital: input.hospital.trim().slice(0, SOCIAL_LIMITS.HOSPITAL_MAX),
        contactPhone: input.contactPhone.trim().slice(0, SOCIAL_LIMITS.MOBILE_MAX),
        neededDate: input.neededDate,
        neededTime: input.neededTime.trim().slice(0, 60),
        details: input.details.trim().slice(0, SOCIAL_LIMITS.SHORT_DETAILS_MAX),
        status: BloodNeedStatus.ACTIVE,
        linkedNoticeId: noticeRef.id,
        fulfilledBy: '',
        fulfilledByName: '',
        createdBy: firebaseUser.uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const meta = parseBloodNeedMeta(needData.details);
      const timeText = formatNeededTimeDisplay(needData.neededTime);
      const bodyLines = [
        `জরুরি মাত্রা: ${BLOOD_NEED_URGENCY_META[meta.urgency].label}`,
        meta.patientName ? `রোগীর নাম: ${meta.patientName}` : '',
        `রক্তের গ্রুপ: ${input.bloodGroup} (${toBanglaDigits(input.bags)} ব্যাগ)`,
        `হাসপাতাল/স্থান: ${needData.hospital}`,
        `কখন লাগবে: ${formatDateBnEn(input.neededDate)}${timeText ? ` · ${timeText}` : ''}`,
        `যোগাযোগ: ${toBanglaDigits(needData.contactPhone)}`,
      ].filter(Boolean);
      if (meta.note) bodyLines.push(`বিস্তারিত: ${meta.note}`);

      batch.set(needRef, needData);
      batch.set(noticeRef, {
        id: noticeRef.id,
        title: `জরুরি রক্ত দরকার: ${input.bloodGroup} (${toBanglaDigits(input.bags)} ব্যাগ)`,
        body: bodyLines.join('\n'),
        category: NoticeCategory.URGENT,
        audience: AudienceScope.ALL,
        pinned: true,
        hasPhoto: false,
        expiryDate: input.neededDate,
        status: NoticeStatus.ACTIVE,
        linkedMeetingId: '',
        linkedSocialId: needRef.id,
        linkedSocialType: 'blood_need',
        deceasedName: '',
        janazaTime: '',
        janazaPlace: '',
        authorUid: firebaseUser.uid,
        authorName: actorName,
        authorRole: profile.role,
        editedBy: '',
        editedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `bloodNeeds/${needRef.id}`);
      }

      return { ...needData, createdAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canEditSocial, profile?.role, actorName],
  );

  const fulfillBloodNeed = useCallback(
    async (need: BloodNeedRecord) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const batch = writeBatch(db);
      batch.update(doc(db, 'bloodNeeds', need.id), {
        status: BloodNeedStatus.FULFILLED,
        fulfilledBy: firebaseUser.uid,
        fulfilledByName: actorName,
        fulfilledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (need.linkedNoticeId) {
        batch.update(doc(db, 'notices', need.linkedNoticeId), {
          status: NoticeStatus.ARCHIVED,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bloodNeeds/${need.id}`);
      }
    },
    [firebaseUser, canEditSocial, actorName],
  );

  const saveAidCase = useCallback(
    async (input: SaveAidCaseInput): Promise<AidCaseRecord> => {
      if (!firebaseUser || !canEditSocial || !profile?.role) {
        throw new Error('permission-denied');
      }
      const isEdit = Boolean(input.id);
      const caseRef = isEdit
        ? doc(db, 'aidCases', input.id!)
        : doc(collection(db, 'aidCases'));
      const existingCase = isEdit ? aidCases.find((c) => c.id === input.id) : null;

      if (input.photoChanged && input.photoDataUrl && !input.photoConsent) {
        throw new Error('ছবি আপলোড করতে পরিবারের অনুমতি চেকবক্সটি টিক দিন।');
      }

      const finalHasPhoto = input.photoRemoved
        ? false
        : input.photoChanged
          ? Boolean(input.photoDataUrl && input.photoConsent)
          : Boolean(existingCase?.hasPhoto && input.photoConsent);

      const safePublicTitle = (
        input.isPrivate
          ? input.publicTitle.trim() || 'একজন অসহায় ব্যক্তি'
          : input.recipientName.trim() || input.publicTitle.trim()
      ).slice(0, SOCIAL_LIMITS.TITLE_MAX);

      const shouldPostNotice = !isEdit && Boolean(input.createLinkedNotice);
      const noticeRef = shouldPostNotice ? doc(collection(db, 'notices')) : null;

      const batch = writeBatch(db);
      const caseData = {
        id: caseRef.id,
        publicTitle: safePublicTitle,
        isPrivate: input.isPrivate,
        type: input.type,
        description: input.description.trim().slice(0, SOCIAL_LIMITS.DETAILS_MAX),
        targetAmount: Math.max(0, Math.round(input.targetAmount * 100) / 100),
        fundId: input.fundId || 'social',
        hasPhoto: finalHasPhoto,
        photoConsent: input.photoConsent,
        status: existingCase?.status || AidCaseStatus.OPEN,
        closingNote: existingCase?.closingNote || '',
        closingAmountGiven: existingCase?.closingAmountGiven || 0,
        closingDate: existingCase?.closingDate || '',
        closedBy: existingCase?.closedBy || '',
        closedByName: existingCase?.closedByName || '',
        linkedNoticeId: noticeRef ? noticeRef.id : existingCase?.linkedNoticeId || '',
        createdBy: existingCase?.createdBy || firebaseUser.uid,
        createdByName: existingCase?.createdByName || actorName,
        updatedAt: serverTimestamp(),
      };

      if (isEdit) {
        batch.update(caseRef, caseData);
      } else {
        batch.set(caseRef, { ...caseData, createdAt: serverTimestamp() });
      }

      // Strictly committee-only PII record
      batch.set(doc(db, 'aidCasePrivate', caseRef.id), {
        caseId: caseRef.id,
        recipientName: input.recipientName.trim().slice(0, SOCIAL_LIMITS.TITLE_MAX),
        contactPhone: input.contactPhone.trim().slice(0, 40),
        address: input.address.trim().slice(0, 300),
        privateDetails: input.privateDetails.trim().slice(0, SOCIAL_LIMITS.DETAILS_MAX),
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });

      const photoRef = doc(db, 'aidCasePhotos', caseRef.id);
      if (input.photoChanged && input.photoDataUrl && input.photoConsent) {
        batch.set(photoRef, {
          caseId: caseRef.id,
          dataUrl: input.photoDataUrl,
          consentConfirmed: true,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else if ((input.photoRemoved || !input.photoConsent) && existingCase?.hasPhoto) {
        batch.delete(photoRef);
      }

      if (noticeRef) {
        const noticeBody = [
          caseData.description || `${safePublicTitle}-এর জন্য সাহায্যের আবেদন।`,
          caseData.targetAmount > 0 ? `লক্ষ্য পরিমাণ: ${formatMoneyBn(caseData.targetAmount)}` : '',
          `বিস্তারিত দেখতে ও সাহায্য করতে অ্যাপের “সামাজিক কাজ → সাহায্য” অংশে যান।`,
        ]
          .filter(Boolean)
          .join('\n');

        batch.set(noticeRef, {
          id: noticeRef.id,
          title: `সাহায্যের আবেদন: ${safePublicTitle}`,
          body: noticeBody,
          category: input.urgentNotice ? NoticeCategory.URGENT : NoticeCategory.GENERAL,
          audience: AudienceScope.ALL,
          pinned: Boolean(input.urgentNotice),
          hasPhoto: false,
          expiryDate: '',
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          linkedSocialId: caseRef.id,
          linkedSocialType: 'aid_case',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: firebaseUser.uid,
          authorName: actorName,
          authorRole: profile.role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          isEdit ? OperationType.UPDATE : OperationType.CREATE,
          `aidCases/${caseRef.id}`,
        );
      }

      return { ...caseData, createdAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canEditSocial, profile?.role, aidCases, actorName],
  );

  const closeAidCase = useCallback(
    async (
      aidCase: AidCaseRecord,
      status: AidCaseStatus.COMPLETED | AidCaseStatus.CLOSED,
      closingAmountGiven: number,
      closingDate: string,
      closingNote: string,
    ) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const batch = writeBatch(db);
      batch.update(doc(db, 'aidCases', aidCase.id), {
        status,
        closingAmountGiven: Math.max(0, Math.round(closingAmountGiven * 100) / 100),
        closingDate: closingDate || getLocalTodayIso(),
        closingNote: closingNote.trim().slice(0, SOCIAL_LIMITS.SHORT_DETAILS_MAX),
        closedBy: firebaseUser.uid,
        closedByName: actorName,
        updatedAt: serverTimestamp(),
      });
      if (aidCase.linkedNoticeId) {
        batch.update(doc(db, 'notices', aidCase.linkedNoticeId), {
          status: NoticeStatus.ARCHIVED,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `aidCases/${aidCase.id}`);
      }
    },
    [firebaseUser, canEditSocial, actorName],
  );

  const saveSocialActivity = useCallback(
    async (input: SaveSocialActivityInput): Promise<SocialActivityRecord> => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const isEdit = Boolean(input.id);
      const ref = isEdit
        ? doc(db, 'socialActivities', input.id!)
        : doc(collection(db, 'socialActivities'));
      const existingAct = isEdit ? activities.find((a) => a.id === input.id) : null;

      const data = {
        id: ref.id,
        name: input.name.trim().slice(0, SOCIAL_LIMITS.TITLE_MAX),
        type: input.type,
        date: input.date,
        place: input.place.trim().slice(0, SOCIAL_LIMITS.HOSPITAL_MAX),
        details: input.details.trim().slice(0, SOCIAL_LIMITS.DETAILS_MAX),
        budget: Math.max(0, Math.round(input.budget * 100) / 100),
        fundId: input.fundId || 'social',
        beneficiaryCount: Math.max(0, Math.floor(input.beneficiaryCount)),
        beneficiaryLabel: (input.beneficiaryLabel.trim() || 'পরিবার').slice(0, 60),
        createdBy: existingAct?.createdBy || firebaseUser.uid,
        createdByName: existingAct?.createdByName || actorName,
        updatedAt: serverTimestamp(),
      };

      try {
        if (isEdit) {
          const batch = writeBatch(db);
          batch.update(ref, data);
          await batch.commit();
        } else {
          await setDoc(ref, { ...data, createdAt: serverTimestamp() });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          isEdit ? OperationType.UPDATE : OperationType.CREATE,
          `socialActivities/${ref.id}`,
        );
      }

      return { ...data, createdAt: undefined, updatedAt: undefined };
    },
    [firebaseUser, canEditSocial, activities, actorName],
  );

  const joinActivityAsVolunteer = useCallback(
    async (activityId: string) => {
      if (!firebaseUser || !isApproved) throw new Error('permission-denied');
      const volId = `${activityId}_${firebaseUser.uid}`;
      try {
        await setDoc(doc(db, 'socialActivityVolunteers', volId), {
          id: volId,
          activityId,
          source: 'self',
          memberId: '',
          uid: firebaseUser.uid,
          name: actorName,
          mobile: (profile?.phone || '').slice(0, SOCIAL_LIMITS.MOBILE_MAX),
          addedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `socialActivityVolunteers/${volId}`);
      }
    },
    [firebaseUser, isApproved, actorName, profile?.phone],
  );

  const leaveActivityAsVolunteer = useCallback(
    async (activityId: string) => {
      if (!firebaseUser || !isApproved) throw new Error('permission-denied');
      const volId = `${activityId}_${firebaseUser.uid}`;
      try {
        await deleteDoc(doc(db, 'socialActivityVolunteers', volId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `socialActivityVolunteers/${volId}`);
      }
    },
    [firebaseUser, isApproved],
  );

  const addMemberVolunteer = useCallback(
    async (activityId: string, member: MemberRecord) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const volId = `${activityId}_m_${member.id}`;
      try {
        await setDoc(doc(db, 'socialActivityVolunteers', volId), {
          id: volId,
          activityId,
          source: 'member',
          memberId: member.id,
          uid: '',
          name: member.name.slice(0, SOCIAL_LIMITS.NAME_MAX),
          mobile: member.mobile.slice(0, SOCIAL_LIMITS.MOBILE_MAX),
          addedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `socialActivityVolunteers/${volId}`);
      }
    },
    [firebaseUser, canEditSocial],
  );

  const removeVolunteer = useCallback(
    async (volId: string) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      try {
        await deleteDoc(doc(db, 'socialActivityVolunteers', volId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `socialActivityVolunteers/${volId}`);
      }
    },
    [firebaseUser, canEditSocial],
  );

  const addActivityPhoto = useCallback(
    async (activityId: string, dataUrl: string, caption: string) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const ref = doc(collection(db, 'socialActivityPhotos'));
      try {
        await setDoc(ref, {
          id: ref.id,
          activityId,
          dataUrl,
          caption: caption.trim().slice(0, SOCIAL_LIMITS.CAPTION_MAX),
          uploadedBy: firebaseUser.uid,
          uploadedByName: actorName,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `socialActivityPhotos/${ref.id}`);
      }
    },
    [firebaseUser, canEditSocial, actorName],
  );

  const deleteActivityPhoto = useCallback(
    async (photoId: string) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      try {
        await deleteDoc(doc(db, 'socialActivityPhotos', photoId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `socialActivityPhotos/${photoId}`);
      }
    },
    [firebaseUser, canEditSocial],
  );

  const addActivityRecipient = useCallback(
    async (activityId: string, name: string, itemReceived: string) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      const ref = doc(collection(db, 'socialActivityRecipients'));
      try {
        await setDoc(ref, {
          id: ref.id,
          activityId,
          name: name.trim().slice(0, SOCIAL_LIMITS.NAME_MAX),
          itemReceived: itemReceived.trim().slice(0, SOCIAL_LIMITS.ITEM_RECEIVED_MAX),
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `socialActivityRecipients/${ref.id}`);
      }
    },
    [firebaseUser, canEditSocial],
  );

  const deleteActivityRecipient = useCallback(
    async (recId: string) => {
      if (!firebaseUser || !canEditSocial) throw new Error('permission-denied');
      try {
        await deleteDoc(doc(db, 'socialActivityRecipients', recId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `socialActivityRecipients/${recId}`);
      }
    },
    [firebaseUser, canEditSocial],
  );

  const value = useMemo<SocialContextValue>(
    () => ({
      donors,
      activeDonors,
      donorNoteMap,
      donations,
      bloodNeeds,
      activeBloodNeeds,
      aidCases,
      openAidCases,
      aidCasePrivateMap,
      aidCasePhotoMap,
      activities,
      activityVolunteers,
      activityPhotos,
      activityRecipients,
      fundraisingCampaigns,
      campaignRaisedMap,
      loading,
      canEditSocial,
      isCommittee,
      hasHomeShortcut,
      eligibleDonorCount,
      yearlySummary,
      getLinkedCampaignForAidCase,
      getDonorStats,
      getMemberDonationStats,
      getAidCaseMoneySummary,
      getActivityMoneySummary,
      getActivityVolunteers,
      getActivityPhotos,
      getActivityRecipients,
      saveDonor,
      toggleDonorWilling,
      recordBloodDonation,
      createBloodNeed,
      fulfillBloodNeed,
      saveAidCase,
      closeAidCase,
      saveSocialActivity,
      joinActivityAsVolunteer,
      leaveActivityAsVolunteer,
      addMemberVolunteer,
      removeVolunteer,
      addActivityPhoto,
      deleteActivityPhoto,
      addActivityRecipient,
      deleteActivityRecipient,
      canRecordDonationForDonor,
      canToggleWillingForDonor,
    }),
    [
      donors,
      activeDonors,
      donorNoteMap,
      donations,
      bloodNeeds,
      activeBloodNeeds,
      aidCases,
      openAidCases,
      aidCasePrivateMap,
      aidCasePhotoMap,
      activities,
      activityVolunteers,
      activityPhotos,
      activityRecipients,
      fundraisingCampaigns,
      campaignRaisedMap,
      loading,
      canEditSocial,
      isCommittee,
      hasHomeShortcut,
      eligibleDonorCount,
      yearlySummary,
      getLinkedCampaignForAidCase,
      getDonorStats,
      getMemberDonationStats,
      getAidCaseMoneySummary,
      getActivityMoneySummary,
      getActivityVolunteers,
      getActivityPhotos,
      getActivityRecipients,
      saveDonor,
      toggleDonorWilling,
      recordBloodDonation,
      createBloodNeed,
      fulfillBloodNeed,
      saveAidCase,
      closeAidCase,
      saveSocialActivity,
      joinActivityAsVolunteer,
      leaveActivityAsVolunteer,
      addMemberVolunteer,
      removeVolunteer,
      addActivityPhoto,
      deleteActivityPhoto,
      addActivityRecipient,
      deleteActivityRecipient,
      canRecordDonationForDonor,
      canToggleWillingForDonor,
    ],
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export function useSocial(): SocialContextValue {
  const ctx = useContext(SocialContext);
  if (!ctx) {
    throw new Error('useSocial must be used inside SocialProvider');
  }
  return ctx;
}
