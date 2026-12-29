import { useCallback, useContext, useEffect, useMemo, useRef, useState, createContext, type ReactNode } from 'react';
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
import { useClubAccess } from '../lib/accessControl';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { normalizeEmail } from '../lib/errors';
import { formatMemberNumber, getTodayIso, normalizeMobile } from '../lib/members';
import { syncPublicClubSnapshot } from '../lib/publicClubSync';
import { useAuth } from './AuthContext';
import { useMembers } from './MembersContext';
import { usePlatform } from './PlatformContext';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';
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
  canViewApplications: boolean;
  canApproveApplications: boolean;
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
    rejectReason?: string,
  ) => Promise<void>;
}

export const CardApplicationContext = createContext<CardApplicationContextValue | null>(null);

export function CardApplicationProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile, allUsers, clubProfile, clubLogoUrl } = useAuth();
  const { members, photoMap } = useMembers();
  const { activeClub } = usePlatform();

  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const isPresident = isApproved && profile?.role === ClubRole.PRESIDENT;
  const isCommittee = isApproved && profile?.role !== ClubRole.MEMBER;
  const isManager =
    isApproved &&
    (profile?.role === ClubRole.PRESIDENT ||
      profile?.role === ClubRole.GENERAL_SECRETARY);
  const effectiveClubId = resolveEffectiveClubId(activeClub?.id);
  const clubAccess = useClubAccess(OWNER_CLUB_ID, profile?.role, firebaseUser?.uid);
  const canApproveApplications =
    isManager || (isApproved && clubAccess.can('memberApproval', 'approve'));
  const canViewApplications =
    canApproveApplications || (isApproved && clubAccess.can('memberApproval', 'view'));

  const [publicClubInfo, setPublicClubInfo] = useState<PublicClubInfo | null>(null);
  const [publicClubInfoLoaded, setPublicClubInfoLoaded] = useState(false);
  const [cardTokenMap, setCardTokenMap] = useState<Record<string, string>>({});
  const [applications, setApplications] = useState<MemberApplicationRecord[]>([]);
  const [applicationsLoaded, setApplicationsLoaded] = useState(false);
  const healedAppIdsRef = useRef<Set<string>>(new Set());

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

  // Applications inbox: president, GS, or roles granted memberApproval view/approve
  useEffect(() => {
    if (!canViewApplications) {
      setApplications([]);
      setApplicationsLoaded(false);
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
        setApplicationsLoaded(true);
      },
      (err) => {
        setApplicationsLoaded(true);
        console.error('memberApplications listen error:', err);
      },
    );
    return unsub;
  }, [canViewApplications]);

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
      if (!firebaseUser || !canApproveApplications) {
        throw new Error('এই কাজটি করার অনুমতি আপনার নেই।');
      }

      const appRef = doc(db, 'memberApplications', app.id);
      const counterRef = doc(db, 'system', 'memberCounter');
      const newToken = generateVerifyToken();
      const joinedDate = getTodayIso();
      const cleanMobileNorm = normalizeMobile(app.mobile);
      const appEmailLower = normalizeEmail(app.email || '');
      const existingMember = members.find(
        (m) =>
          (appEmailLower && normalizeEmail(m.email || '') === appEmailLower) ||
          (cleanMobileNorm && m.mobileNormalized === cleanMobileNorm),
      );
      const memberRef = existingMember
        ? doc(db, 'members', existingMember.id)
        : doc(collection(db, 'members'));
      const memberId = memberRef.id;
      const hasPhoto = Boolean(app.hasPhoto && app.photoDataUrl);
      const hasClubLogo = Boolean(clubProfile?.hasLogo && clubLogoUrl);
      const chosenRole =
        input.role === ClubRole.PRESIDENT && !isManager
          ? ClubRole.MEMBER
          : input.role || ClubRole.MEMBER;
      const matchedUser = appEmailLower
        ? allUsers.find((u) => normalizeEmail(u.email || '') === appEmailLower)
        : undefined;
      const notifRef = doc(collection(db, 'clubNotifications'));
      const auditRef = doc(collection(db, 'clubAuditLogs'));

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

          if (existingMember) {
            const existingSnap = await tx.get(memberRef);
            if (existingSnap.exists()) {
              const cur = existingSnap.data() as MemberRecord;
              const finalMemberNumber = cur.memberNumber || existingMember.memberNumber;
              const finalRole = cur.role || chosenRole;
              const mergedBlood =
                cur.bloodGroup && cur.bloodGroup !== 'unknown'
                  ? cur.bloodGroup
                  : freshApp.bloodGroup;
              const mergedHasPhoto = Boolean(cur.hasPhoto || hasPhoto);
              const memberPatch: Record<string, unknown> = {
                status: MemberStatus.ACTIVE,
                mobile: cur.mobile || freshApp.mobile.slice(0, 30),
                mobileNormalized: cur.mobileNormalized || cleanMobileNorm.slice(0, 30),
                email: cur.email || (freshApp.email || '').trim().toLowerCase().slice(0, 128),
                bloodGroup: mergedBlood,
                address: cur.address || freshApp.address.slice(0, 300),
                hasPhoto: mergedHasPhoto,
                updatedBy: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              };
              tx.update(memberRef, memberPatch);

              if (!cur.hasPhoto && hasPhoto && freshApp.photoDataUrl) {
                tx.set(doc(db, 'memberPhotos', memberId), {
                  memberId,
                  dataUrl: freshApp.photoDataUrl,
                  updatedBy: firebaseUser.uid,
                  updatedAt: serverTimestamp(),
                });
              }

              tx.update(appRef, {
                status: ApplicationStatus.APPROVED,
                reviewedBy: firebaseUser.uid,
                reviewedByName: actorName,
                reviewedAt: serverTimestamp(),
                createdMemberId: memberId,
                createdMemberNumber: finalMemberNumber,
                assignedRole: finalRole,
                chandaStartMonth: cur.chandaStartMonth || input.chandaStartMonth,
                updatedAt: serverTimestamp(),
              });

              if (isPresident && matchedUser && matchedUser.status === AccountStatus.PENDING) {
                tx.update(doc(db, 'users', matchedUser.uid), {
                  status: AccountStatus.APPROVED,
                  role: finalRole,
                  updatedAt: serverTimestamp(),
                });
              }

              tx.set(notifRef, {
                id: notifRef.id,
                clubId: effectiveClubId,
                recipientUid: matchedUser?.uid || '',
                audience: matchedUser?.uid ? 'user' : 'committee',
                type: 'approval',
                title: `${cur.name || freshApp.name} অনুমোদিত হয়েছে`.slice(0, 160),
                body: `সদস্য নম্বর: ${finalMemberNumber}`.slice(0, 500),
                linkTo: matchedUser?.uid ? '/home' : '/members',
                readByUids: [],
                createdBy: firebaseUser.uid,
                createdByName: actorName,
                createdAt: serverTimestamp(),
              });

              tx.set(auditRef, {
                action: 'application_approved',
                category: 'member',
                targetId: app.id,
                targetName: (cur.name || freshApp.name).slice(0, 160),
                summary: `${cur.name || freshApp.name}-এর আবেদন বিদ্যমান সদস্য (${finalMemberNumber}) হিসেবে যুক্ত হয়েছে`.slice(
                  0,
                  400,
                ),
                actorUid: firebaseUser.uid,
                actorName,
                actorRole: profile?.role || '',
                clubId: effectiveClubId,
                createdAt: serverTimestamp(),
              });

              createdMember = {
                ...cur,
                id: memberId,
                memberNumber: finalMemberNumber,
                status: MemberStatus.ACTIVE,
                mobile: (cur.mobile || freshApp.mobile).slice(0, 30),
                mobileNormalized: cur.mobileNormalized || cleanMobileNorm.slice(0, 30),
                email: cur.email || (freshApp.email || '').trim().toLowerCase().slice(0, 128),
                bloodGroup: mergedBlood,
                address: cur.address || freshApp.address.slice(0, 300),
                hasPhoto: mergedHasPhoto,
              };
              return;
            }
          }

          const counterSnap = await tx.get(counterRef);
          const nextSeq = counterSnap.exists()
            ? Number((counterSnap.data() as { lastSeq?: number }).lastSeq || 0) + 1
            : 1;
          const memberNumber = formatMemberNumber(nextSeq, 'BGSC');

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
            role: chosenRole,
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
            role: chosenRole,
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
            assignedRole: chosenRole,
            chandaStartMonth: input.chandaStartMonth,
            updatedAt: serverTimestamp(),
          });

          // Sync applicant user doc if still pending and caller is president
          if (isPresident && matchedUser && matchedUser.status === AccountStatus.PENDING) {
            tx.update(doc(db, 'users', matchedUser.uid), {
              status: AccountStatus.APPROVED,
              role: chosenRole,
              updatedAt: serverTimestamp(),
            });
          }

          // Notification (to applicant if linked account exists, else committee)
          tx.set(notifRef, {
            id: notifRef.id,
            clubId: effectiveClubId,
            recipientUid: matchedUser?.uid || '',
            audience: matchedUser?.uid ? 'user' : 'committee',
            type: 'approval',
            title: `${freshApp.name} অনুমোদিত হয়েছে`.slice(0, 160),
            body: `সদস্য নম্বর: ${memberNumber}`.slice(0, 500),
            linkTo: matchedUser?.uid ? '/home' : '/members',
            readByUids: [],
            createdBy: firebaseUser.uid,
            createdByName: actorName,
            createdAt: serverTimestamp(),
          });

          // Audit entry inside same atomic transaction
          tx.set(auditRef, {
            action: 'application_approved',
            category: 'member',
            targetId: app.id,
            targetName: freshApp.name.slice(0, 160),
            summary: `${freshApp.name}-এর সদস্য আবেদন অনুমোদিত (${memberNumber})`.slice(0, 400),
            actorUid: firebaseUser.uid,
            actorName,
            actorRole: profile?.role || '',
            clubId: effectiveClubId,
            createdAt: serverTimestamp(),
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
        if (err instanceof Error && err.message === 'application_not_found') {
          throw new Error('আবেদনটি পাওয়া যায়নি।');
        }
        console.error('approveApplication failed:', {
          appId: app.id,
          code: (err as { code?: string })?.code,
          message: err instanceof Error ? err.message : String(err),
        });
        throw new Error('অনুমোদন করা যায়নি, আবার চেষ্টা করুন');
      }

      if (!createdMember) throw new Error('অনুমোদন করা যায়নি, আবার চেষ্টা করুন');
      const savedMember: MemberRecord = createdMember;
      const alreadyInList = members.some((m) => m.id === savedMember.id);
      const nextMembers = alreadyInList
        ? members.map((m) => (m.id === savedMember.id ? savedMember : m))
        : [...members, savedMember];
      const nextPhotoMap =
        hasPhoto && app.photoDataUrl && !photoMap[savedMember.id]
          ? { ...photoMap, [savedMember.id]: app.photoDataUrl }
          : photoMap;
      void syncPublicClubSnapshot({
        slug: activeClub?.slug || OWNER_CLUB_SLUG,
        clubId: effectiveClubId,
        clubNameBn: clubProfile?.nameBn || activeClub?.nameBn,
        clubNameEn: clubProfile?.nameEn || activeClub?.nameEn,
        district: activeClub?.district,
        clubCode: activeClub?.clubCode,
        logoUrl: hasClubLogo ? clubLogoUrl || '' : '',
        members: nextMembers,
        photoMap: nextPhotoMap,
        updatedBy: firebaseUser.uid,
      });
      return savedMember;
    },
    [
      firebaseUser,
      canApproveApplications,
      isPresident,
      isManager,
      allUsers,
      clubProfile,
      clubLogoUrl,
      actorName,
      profile?.role,
      members,
      photoMap,
      activeClub?.slug,
      activeClub?.nameBn,
      activeClub?.nameEn,
      activeClub?.district,
      activeClub?.clubCode,
      effectiveClubId,
    ],
  );

  // Idempotent auto-heal: repair any half-approved user whose application is still pending
  // (e.g. approved from /approvals previously without creating a member record).
  useEffect(() => {
    if (
      !isPresident ||
      !firebaseUser ||
      !applicationsLoaded ||
      applications.length === 0 ||
      allUsers.length === 0
    ) {
      return;
    }
    const pendingApps = applications.filter((a) => a.status === ApplicationStatus.PENDING);
    if (pendingApps.length === 0) return;

    for (const app of pendingApps) {
      if (healedAppIdsRef.current.has(app.id)) continue;
      const appEmail = normalizeEmail(app.email || '');
      if (!appEmail) continue;
      const matchedApprovedUser = allUsers.find(
        (u) => u.status === AccountStatus.APPROVED && normalizeEmail(u.email || '') === appEmail,
      );
      if (!matchedApprovedUser) continue;

      healedAppIdsRef.current.add(app.id);
      const appMobileNorm = normalizeMobile(app.mobile);
      const existingMember = members.find(
        (m) =>
          (m.email && normalizeEmail(m.email) === appEmail) ||
          (appMobileNorm && m.mobileNormalized === appMobileNorm),
      );

      if (existingMember) {
        // Link pending application to existing member without duplicating
        const linkBatch = writeBatch(db);
        linkBatch.update(doc(db, 'memberApplications', app.id), {
          status: ApplicationStatus.APPROVED,
          reviewedBy: firebaseUser.uid,
          reviewedByName: actorName,
          reviewedAt: serverTimestamp(),
          createdMemberId: existingMember.id,
          createdMemberNumber: existingMember.memberNumber,
          assignedRole: existingMember.role || ClubRole.MEMBER,
          chandaStartMonth: existingMember.chandaStartMonth || getTodayIso().slice(0, 7),
          updatedAt: serverTimestamp(),
        });
        const auditRef = doc(collection(db, 'clubAuditLogs'));
        linkBatch.set(auditRef, {
          action: 'application_auto_linked',
          category: 'member',
          targetId: app.id,
          targetName: app.name.slice(0, 160),
          summary: `${app.name}-এর অপেক্ষমাণ আবেদন বিদ্যমান সদস্য (${existingMember.memberNumber})-এর সাথে যুক্ত হয়েছে`.slice(0, 400),
          actorUid: firebaseUser.uid,
          actorName,
          actorRole: profile?.role || '',
          clubId: effectiveClubId,
          createdAt: serverTimestamp(),
        });
        void linkBatch.commit().catch((err) => {
          healedAppIdsRef.current.delete(app.id);
          console.error('auto-link application error:', err);
        });
      } else {
        // Full atomic approval creates member + BGSC ID + card + updates application
        void approveApplication(app, {
          role:
            matchedApprovedUser.role && matchedApprovedUser.role !== ClubRole.PRESIDENT
              ? (matchedApprovedUser.role as ClubRole)
              : ClubRole.MEMBER,
          chandaStartMonth: getTodayIso().slice(0, 7),
        }).catch((err) => {
          healedAppIdsRef.current.delete(app.id);
          console.error('auto-heal half-approved application error:', err);
        });
      }
      break; // heal one at a time cleanly to keep counter sequence strictly serialized
    }
  }, [
    isPresident,
    firebaseUser,
    applicationsLoaded,
    applications,
    allUsers,
    members,
    actorName,
    profile?.role,
    effectiveClubId,
    approveApplication,
  ]);

  const rejectApplication = useCallback(
    async (app: MemberApplicationRecord, rejectReason = '') => {
      if (!firebaseUser || !canApproveApplications) {
        throw new Error('এই কাজটি করার অনুমতি আপনার নেই।');
      }
      const cleanReason = rejectReason.trim().slice(0, CARD_APP_LIMITS.REJECT_REASON_MAX);
      const appEmailLower = normalizeEmail(app.email || '');
      const matchedUser = appEmailLower
        ? allUsers.find((u) => normalizeEmail(u.email || '') === appEmailLower)
        : undefined;
      const notifRef = doc(collection(db, 'clubNotifications'));
      const auditRef = doc(collection(db, 'clubAuditLogs'));

      const batch = writeBatch(db);
      batch.update(doc(db, 'memberApplications', app.id), {
        status: ApplicationStatus.REJECTED,
        reviewedBy: firebaseUser.uid,
        reviewedByName: actorName,
        reviewedAt: serverTimestamp(),
        rejectReason: cleanReason,
        createdMemberId: '',
        updatedAt: serverTimestamp(),
      });
      // Release phone lock so the same phone may apply again later
      if (app.mobileNormalized) {
        batch.delete(doc(db, 'applicationPhoneLocks', app.mobileNormalized));
      }
      if (isPresident && matchedUser && matchedUser.status === AccountStatus.PENDING) {
        batch.update(doc(db, 'users', matchedUser.uid), {
          status: AccountStatus.REJECTED,
          role: '',
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(notifRef, {
        id: notifRef.id,
        clubId: effectiveClubId,
        recipientUid: matchedUser?.uid || '',
        audience: matchedUser?.uid ? 'user' : 'committee',
        type: 'approval',
        title: `${app.name}-এর আবেদন বাতিল হয়েছে`.slice(0, 160),
        body: (cleanReason || 'প্রয়োজনে পরবর্তীতে আবার আবেদন করতে পারবেন।').slice(0, 500),
        linkTo: '/applications',
        readByUids: [],
        createdBy: firebaseUser.uid,
        createdByName: actorName,
        createdAt: serverTimestamp(),
      });
      batch.set(auditRef, {
        action: 'application_rejected',
        category: 'member',
        targetId: app.id,
        targetName: app.name.slice(0, 160),
        summary: `${app.name}-এর সদস্য আবেদন বাতিল${cleanReason ? `: ${cleanReason}` : ''}`.slice(0, 400),
        actorUid: firebaseUser.uid,
        actorName,
        actorRole: profile?.role || '',
        clubId: effectiveClubId,
        createdAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        console.error('rejectApplication failed:', {
          appId: app.id,
          code: (err as { code?: string })?.code,
          message: err instanceof Error ? err.message : String(err),
        });
        throw new Error('বাতিল করা যায়নি, আবার চেষ্টা করুন');
      }
    },
    [firebaseUser, canApproveApplications, isPresident, allUsers, actorName, profile?.role, effectiveClubId],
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
      canViewApplications,
      canApproveApplications,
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
      canViewApplications,
      canApproveApplications,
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
