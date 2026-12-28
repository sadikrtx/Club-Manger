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
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { normalizeEmail } from '../lib/errors';
import { formatMemberNumber, getTodayIso, normalizeMobile } from '../lib/members';
import { syncPublicClubSnapshot } from '../lib/publicClubSync';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import { usePlatform } from './PlatformContext';
import { OWNER_CLUB_SLUG } from '../types/platform';
import {
  AccountStatus,
  ClubRole,
  type MemberRecord,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  OperationType,
} from '../types/club';
import {
  ApplicationStatus,
  CARD_APP_LIMITS,
  DEFAULT_APPLICATION_INTRO,
  generateVerifyToken,
  getUpcomingBirthdays,
  type MemberApplicationRecord,
  type MemberCardSecretRecord,
  type PublicClubInfo,
  type UpcomingBirthdayItem,
} from '../types/cardApplication';

export interface ApproveApplicationInput {
  role: ClubRole;
  chandaStartMonth: string; // YYYY-MM
}

export interface CardApplicationContextValue {
  publicClubInfo: PublicClubInfo | null;
  myMemberRecord: MemberRecord | null;
  cardTokenMap: Record<string, string>;
  applications: MemberApplicationRecord[];
  pendingApplicationsCount: number;
  upcomingBirthdays: UpcomingBirthdayItem[];
  todayBirthdaysCount: number;
  isManager: boolean;
  isCommittee: boolean;
  ensureMemberCard: (member: MemberRecord) => Promise<string>;
  regenerateMemberCard: (member: MemberRecord) => Promise<string>;
  saveApplicationIntro: (intro: string) => Promise<void>;
  syncPublicClubInfo: (opts?: {
    nameEn?: string;
    nameBn?: string;
    hasLogo?: boolean;
    logoDataUrl?: string | null;
    intro?: string;
  }) => Promise<void>;
  approveApplication: (
    app: MemberApplicationRecord,
    input: ApproveApplicationInput,
  ) => Promise<MemberRecord>;
  rejectApplication: (
    app: MemberApplicationRecord,
    rejectReason: string,
  ) => Promise<void>;
}

export const CardApplicationContext = createContext<CardApplicationContextValue | null>(null);

export function CardApplicationProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile, clubProfile, clubLogoUrl } = useAuth();
  const { members, photoMap } = useMembers();
  const { activeClub } = usePlatform();

  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const isCommittee = isApproved && profile?.role !== ClubRole.MEMBER;
  const isManager =
    isApproved &&
    (profile?.role === ClubRole.PRESIDENT ||
      profile?.role === ClubRole.GENERAL_SECRETARY);

  const [publicClubInfo, setPublicClubInfo] = useState<PublicClubInfo | null>(null);
  const [publicClubInfoLoaded, setPublicClubInfoLoaded] = useState(false);
  const [cardTokenMap, setCardTokenMap] = useState<Record<string, string>>({});
  const [applications, setApplications] = useState<MemberApplicationRecord[]>([]);

  const userEmailLower = normalizeEmail(firebaseUser?.email || profile?.email || '');
  const actorName = (profile?.name || 'কমিটি').slice(0, 100);

  const myMemberRecord = useMemo(() => {
    if (!isApproved || !userEmailLower) return null;
    return (
      members.find(
        (m) => m.email && normalizeEmail(m.email) === userEmailLower,
      ) || null
    );
  }, [isApproved, userEmailLower, members]);

  // Listen to publicClubInfo/main (safe public fields only)
  useEffect(() => {
    if (!isApproved) {
      setPublicClubInfo(null);
      setPublicClubInfoLoaded(false);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'publicClubInfo', 'main'),
      (snap) => {
        if (snap.exists()) {
          setPublicClubInfo(snap.data() as PublicClubInfo);
        } else {
          setPublicClubInfo(null);
        }
        setPublicClubInfoLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'publicClubInfo/main'),
    );
    return unsub;
  }, [isApproved]);

  // Card tokens: committee subscribes to all; member fetches ONLY their own doc!
  useEffect(() => {
    if (!isApproved) {
      setCardTokenMap({});
      return;
    }

    if (isCommittee) {
      const unsub = onSnapshot(
        query(collection(db, 'memberCardSecrets'), limit(500)),
        (snap) => {
          const map: Record<string, string> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as MemberCardSecretRecord;
            if (data.token) map[data.memberId || d.id] = data.token;
          });
          setCardTokenMap(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'memberCardSecrets'),
      );
      return unsub;
    }

    // Regular member: ONLY fetch own memberId secret (NEVER list!)
    if (!myMemberRecord) {
      setCardTokenMap({});
      return;
    }

    const unsub = onSnapshot(
      doc(db, 'memberCardSecrets', myMemberRecord.id),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as MemberCardSecretRecord;
          setCardTokenMap(data.token ? { [myMemberRecord.id]: data.token } : {});
        } else {
          setCardTokenMap({});
        }
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.GET,
          `memberCardSecrets/${myMemberRecord.id}`,
        ),
    );
    return unsub;
  }, [isApproved, isCommittee, myMemberRecord]);

  // Applications inbox: STRICTLY president & general secretary ONLY
  useEffect(() => {
    if (!isManager) {
      setApplications([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'memberApplications'), limit(300)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MemberApplicationRecord)
          .sort((a, b) => {
            if (a.status === ApplicationStatus.PENDING && b.status !== ApplicationStatus.PENDING) {
              return -1;
            }
            if (b.status === ApplicationStatus.PENDING && a.status !== ApplicationStatus.PENDING) {
              return 1;
            }
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
        setApplications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'memberApplications'),
    );
    return unsub;
  }, [isManager]);

  const pendingApplicationsCount = useMemo(
    () => applications.filter((a) => a.status === ApplicationStatus.PENDING).length,
    [applications],
  );

  const upcomingBirthdays = useMemo(
    () => getUpcomingBirthdays(members, 7),
    [members],
  );

  const todayBirthdaysCount = useMemo(
    () => upcomingBirthdays.filter((b) => b.isToday).length,
    [upcomingBirthdays],
  );

  const buildVerifyPayload = useCallback(
    (member: MemberRecord, token: string, valid: boolean) => {
      const photoUrl = member.hasPhoto ? photoMap[member.id] || '' : '';
      const hasPhoto = Boolean(member.hasPhoto && photoUrl);
      const hasClubLogo = Boolean(clubProfile?.hasLogo && clubLogoUrl);
      return {
        token,
        memberNumber: member.memberNumber,
        clubNameEn: (clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN).slice(0, 120),
        clubNameBn: (clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN).slice(0, 160),
        hasClubLogo,
        clubLogoDataUrl: hasClubLogo ? clubLogoUrl || '' : '',
        name: member.name.slice(0, 100),
        role: member.role,
        bloodGroup: member.bloodGroup,
        status: member.status,
        joinedDate: member.joinedDate,
        hasPhoto,
        photoDataUrl: hasPhoto ? photoUrl : '',
        valid,
        updatedAt: serverTimestamp(),
      };
    },
    [photoMap, clubProfile?.nameEn, clubProfile?.nameBn, clubProfile?.hasLogo, clubLogoUrl],
  );

  const ensureMemberCard = useCallback(
    async (member: MemberRecord): Promise<string> => {
      const existingToken = cardTokenMap[member.id];
      if (existingToken) return existingToken;

      if (!firebaseUser || !isManager) {
        // Non-managers cannot create new tokens — check server directly once
        const snap = await getDoc(doc(db, 'memberCardSecrets', member.id));
        if (snap.exists()) {
          const data = snap.data() as MemberCardSecretRecord;
          if (data.token) return data.token;
        }
        throw new Error('card_not_issued');
      }

      const secretSnap = await getDoc(doc(db, 'memberCardSecrets', member.id));
      if (secretSnap.exists()) {
        const data = secretSnap.data() as MemberCardSecretRecord;
        if (data.token) return data.token;
      }

      const newToken = generateVerifyToken();
      const batch = writeBatch(db);
      batch.set(doc(db, 'memberCardSecrets', member.id), {
        memberId: member.id,
        token: newToken,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'memberCardVerify', newToken),
        buildVerifyPayload(member, newToken, true),
      );
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `memberCardSecrets/${member.id}`);
      }
      return newToken;
    },
    [cardTokenMap, firebaseUser, isManager, buildVerifyPayload],
  );

  const regenerateMemberCard = useCallback(
    async (member: MemberRecord): Promise<string> => {
      if (!firebaseUser || !isManager) throw new Error('permission-denied');

      const secretRef = doc(db, 'memberCardSecrets', member.id);
      const secretSnap = await getDoc(secretRef);
      const oldToken = secretSnap.exists()
        ? (secretSnap.data() as MemberCardSecretRecord).token
        : cardTokenMap[member.id] || '';

      const newToken = generateVerifyToken();
      const batch = writeBatch(db);

      // Revoke old QR verify doc immediately
      if (oldToken && oldToken !== newToken) {
        const oldVerifyRef = doc(db, 'memberCardVerify', oldToken);
        const oldVerifySnap = await getDoc(oldVerifyRef);
        if (oldVerifySnap.exists()) {
          batch.update(oldVerifyRef, {
            valid: false,
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.set(secretRef, {
        memberId: member.id,
        token: newToken,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(db, 'memberCardVerify', newToken),
        buildVerifyPayload(member, newToken, true),
      );

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `memberCardSecrets/${member.id}`);
      }
      return newToken;
    },
    [firebaseUser, isManager, cardTokenMap, buildVerifyPayload],
  );

  const syncPublicClubInfo = useCallback(
    async (opts?: {
      nameEn?: string;
      nameBn?: string;
      hasLogo?: boolean;
      logoDataUrl?: string | null;
      intro?: string;
    }) => {
      if (!firebaseUser || !isManager) return;
      const finalHasLogo =
        opts && 'hasLogo' in opts
          ? Boolean(opts.hasLogo && opts.logoDataUrl)
          : Boolean(clubProfile?.hasLogo && clubLogoUrl);
      const finalLogoUrl = finalHasLogo
        ? opts && 'logoDataUrl' in opts
          ? opts.logoDataUrl || ''
          : clubLogoUrl || ''
        : '';

      const payload = {
        nameEn: (opts?.nameEn || clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN).slice(0, 120),
        nameBn: (opts?.nameBn || clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN).slice(0, 160),
        hasLogo: finalHasLogo,
        logoDataUrl: finalLogoUrl,
        applicationIntro: (
          opts?.intro ??
          publicClubInfo?.applicationIntro ??
          DEFAULT_APPLICATION_INTRO
        )
          .trim()
          .slice(0, CARD_APP_LIMITS.INTRO_MAX),
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'publicClubInfo', 'main'), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'publicClubInfo/main');
      }
    },
    [firebaseUser, isManager, clubProfile, clubLogoUrl, publicClubInfo],
  );

  const saveApplicationIntro = useCallback(
    async (intro: string) => {
      if (!firebaseUser || !isManager) throw new Error('permission-denied');
      await syncPublicClubInfo({ intro: intro.trim().slice(0, CARD_APP_LIMITS.INTRO_MAX) });
    },
    [firebaseUser, isManager, syncPublicClubInfo],
  );

  // One-time bootstrap sync of publicClubInfo/main only after confirming it does not exist
  useEffect(() => {
    if (!isManager || !clubProfile || !publicClubInfoLoaded || publicClubInfo) return;
    void syncPublicClubInfo();
  }, [isManager, clubProfile, publicClubInfoLoaded, publicClubInfo, syncPublicClubInfo]);

  const approveApplication = useCallback(
    async (
      app: MemberApplicationRecord,
      input: ApproveApplicationInput,
    ): Promise<MemberRecord> => {
      if (!firebaseUser || !isManager) throw new Error('permission-denied');

      const appRef = doc(db, 'memberApplications', app.id);
      const counterRef = doc(db, 'system', 'memberCounter');
      const memberRef = doc(collection(db, 'members'));
      const memberId = memberRef.id;
      const newToken = generateVerifyToken();
      const joinedDate = getTodayIso();
      const cleanMobileNorm = normalizeMobile(app.mobile);
      const hasPhoto = Boolean(app.hasPhoto && app.photoDataUrl);
      const hasClubLogo = Boolean(clubProfile?.hasLogo && clubLogoUrl);

      let createdMember: MemberRecord | null = null;

      try {
        await runTransaction(db, async (tx) => {
          const freshAppSnap = await tx.get(appRef);
          if (!freshAppSnap.exists()) {
            throw new Error('application_not_found');
          }
          const freshApp = freshAppSnap.data() as MemberApplicationRecord;
          if (freshApp.status !== ApplicationStatus.PENDING) {
            throw new Error('already_reviewed');
          }

          const counterSnap = await tx.get(counterRef);
          const nextSeq = counterSnap.exists()
            ? Number((counterSnap.data() as { lastSeq?: number }).lastSeq || 0) + 1
            : 1;
          const memberNumber = formatMemberNumber(nextSeq);

          if (counterSnap.exists()) {
            tx.update(counterRef, {
              lastSeq: nextSeq,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(counterRef, {
              lastSeq: nextSeq,
              updatedAt: serverTimestamp(),
            });
          }

          const memberData = {
            id: memberId,
            memberNumber,
            seqNumber: nextSeq,
            name: freshApp.name.slice(0, 100),
            mobile: freshApp.mobile.slice(0, 30),
            mobileNormalized: cleanMobileNorm.slice(0, 30),
            email: (freshApp.email || '').trim().toLowerCase().slice(0, 128),
            bloodGroup: freshApp.bloodGroup,
            address: freshApp.address.slice(0, 300),
            dateOfBirth: '',
            joinedDate,
            chandaStartMonth: input.chandaStartMonth,
            role: input.role,
            status: MemberStatus.ACTIVE,
            hasPhoto,
            createdBy: firebaseUser.uid,
            updatedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          tx.set(memberRef, memberData);

          if (hasPhoto && freshApp.photoDataUrl) {
            tx.set(doc(db, 'memberPhotos', memberId), {
              memberId,
              dataUrl: freshApp.photoDataUrl,
              updatedBy: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }

          // Issue QR verify card immediately
          tx.set(doc(db, 'memberCardSecrets', memberId), {
            memberId,
            token: newToken,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'memberCardVerify', newToken), {
            token: newToken,
            memberNumber,
            clubNameEn: (clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN).slice(0, 120),
            clubNameBn: (clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN).slice(0, 160),
            hasClubLogo,
            clubLogoDataUrl: hasClubLogo ? clubLogoUrl || '' : '',
            name: freshApp.name.slice(0, 100),
            role: input.role,
            bloodGroup: freshApp.bloodGroup,
            status: MemberStatus.ACTIVE,
            joinedDate,
            hasPhoto,
            photoDataUrl: hasPhoto ? freshApp.photoDataUrl : '',
            valid: true,
            updatedAt: serverTimestamp(),
          });

          // Mark application approved (never deleted!)
          tx.update(appRef, {
            status: ApplicationStatus.APPROVED,
            reviewedBy: firebaseUser.uid,
            reviewedByName: actorName,
            reviewedAt: serverTimestamp(),
            createdMemberId: memberId,
            createdMemberNumber: memberNumber,
            assignedRole: input.role,
            chandaStartMonth: input.chandaStartMonth,
            updatedAt: serverTimestamp(),
          });

          createdMember = {
            ...memberData,
            createdAt: undefined,
            updatedAt: undefined,
          };
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'already_reviewed') {
          throw new Error('এই আবেদনটি ইতিমধ্যেই যাচাই করা হয়েছে।');
        }
        handleFirestoreError(err, OperationType.UPDATE, `memberApplications/${app.id}`);
      }

      if (!createdMember) throw new Error('approve_failed');
      const savedMember: MemberRecord = createdMember;
      const nextMembers = [...members, savedMember];
      const nextPhotoMap =
        hasPhoto && app.photoDataUrl
          ? { ...photoMap, [savedMember.id]: app.photoDataUrl }
          : photoMap;
      void syncPublicClubSnapshot({
        slug: activeClub?.slug || OWNER_CLUB_SLUG,
        clubId: resolveEffectiveClubId(activeClub?.id),
        members: nextMembers,
        photoMap: nextPhotoMap,
        updatedBy: firebaseUser.uid,
      });
      return savedMember;
    },
    [firebaseUser, isManager, clubProfile, clubLogoUrl, actorName, members, photoMap, activeClub?.slug, activeClub?.id],
  );

  const rejectApplication = useCallback(
    async (app: MemberApplicationRecord, rejectReason: string) => {
      if (!firebaseUser || !isManager) throw new Error('permission-denied');
      const cleanReason = rejectReason.trim().slice(0, CARD_APP_LIMITS.REJECT_REASON_MAX);
      if (!cleanReason) {
        throw new Error('বাতিলের সংক্ষিপ্ত কারণ লিখুন।');
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'memberApplications', app.id), {
        status: ApplicationStatus.REJECTED,
        reviewedBy: firebaseUser.uid,
        reviewedByName: actorName,
        reviewedAt: serverTimestamp(),
        rejectReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      // Release phone lock so the same phone may apply again later
      batch.delete(doc(db, 'applicationPhoneLocks', app.mobileNormalized));
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `memberApplications/${app.id}`);
      }
    },
    [firebaseUser, isManager, actorName],
  );

  const value = useMemo<CardApplicationContextValue>(
    () => ({
      publicClubInfo,
      myMemberRecord,
      cardTokenMap,
      applications,
      pendingApplicationsCount,
      upcomingBirthdays,
      todayBirthdaysCount,
      isManager,
      isCommittee,
      ensureMemberCard,
      regenerateMemberCard,
      saveApplicationIntro,
      syncPublicClubInfo,
      approveApplication,
      rejectApplication,
    }),
    [
      publicClubInfo,
      myMemberRecord,
      cardTokenMap,
      applications,
      pendingApplicationsCount,
      upcomingBirthdays,
      todayBirthdaysCount,
      isManager,
      isCommittee,
      ensureMemberCard,
      regenerateMemberCard,
      saveApplicationIntro,
      syncPublicClubInfo,
      approveApplication,
      rejectApplication,
    ],
  );

  return (
    <CardApplicationContext.Provider value={value}>
      {children}
    </CardApplicationContext.Provider>
  );
}

export function useCardApplication(): CardApplicationContextValue {
  const ctx = useContext(CardApplicationContext);
  if (!ctx) {
    throw new Error('useCardApplication must be used inside CardApplicationProvider');
  }
  return ctx;
}
