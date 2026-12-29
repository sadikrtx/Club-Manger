import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { syncExistingMemberCardVerify } from '../lib/cardSync';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { normalizeEmail } from '../lib/errors';
import { getCurrentMonth } from '../lib/finance';
import {
  findDuplicateMemberEmailGroups,
  mergeDuplicateMemberIntoSurvivor,
} from '../lib/memberDedupe';
import { formatMemberNumber, getTodayIso, normalizeMobile } from '../lib/members';
import {
  buildPublicCommitteeList,
  computeActiveMemberCount,
  syncClubBrandEverywhere,
  syncPublicClubSnapshot,
} from '../lib/publicClubSync';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { useAuth } from './AuthContext';
import { usePlatform } from './PlatformContext';
import { usePresence } from './PresenceContext';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';
import {
  AccountStatus,
  ClubRole,
  MEMBER_FIELD_LIMITS,
  type MemberFormInput,
  type MemberNoteRecord,
  type MemberRecord,
  type MemberSocialLinks,
  MemberStatus,
  OperationType,
} from '../types/club';
import { normalizeSocialLinksForSave } from '../lib/socialLinks';

export type MemberFilter = 'all' | 'committee' | 'member' | 'online' | 'inactive';
export type MemberViewMode = 'list' | 'committee';

const UI_STATE_KEY = 'bgsc_members_ui_state_v1';

interface SavedMembersUiState {
  search: string;
  filter: MemberFilter;
  view: MemberViewMode;
}

function loadUiState(): SavedMembersUiState {
  try {
    const raw = window.sessionStorage.getItem(UI_STATE_KEY);
    if (!raw) return { search: '', filter: 'all', view: 'list' };
    const parsed = JSON.parse(raw) as Partial<SavedMembersUiState>;
    const filter: MemberFilter =
      parsed.filter === 'all' ||
      parsed.filter === 'committee' ||
      parsed.filter === 'member' ||
      parsed.filter === 'online' ||
      parsed.filter === 'inactive'
        ? parsed.filter
        : 'all';
    const view: MemberViewMode =
      parsed.view === 'committee' ? 'committee' : 'list';
    return {
      search: typeof parsed.search === 'string' ? parsed.search : '',
      filter,
      view,
    };
  } catch {
    return { search: '', filter: 'all', view: 'list' };
  }
}

export interface MembersContextValue {
  members: MemberRecord[];
  photoMap: Record<string, string>;
  noteMap: Record<string, string>;
  loading: boolean;
  canManage: boolean;
  searchQuery: string;
  filter: MemberFilter;
  viewMode: MemberViewMode;
  setSearchQuery: (value: string) => void;
  setFilter: (value: MemberFilter) => void;
  setViewMode: (value: MemberViewMode) => void;
  createMember: (input: MemberFormInput) => Promise<MemberRecord>;
  updateMember: (member: MemberRecord, input: MemberFormInput) => Promise<void>;
  updateMemberSocialLinks: (member: MemberRecord, socialLinks: MemberSocialLinks) => Promise<void>;
  setMemberStatus: (member: MemberRecord, nextStatus: MemberStatus) => Promise<void>;
  findDuplicateByMobile: (mobile: string, excludeMemberId?: string) => MemberRecord | undefined;
  findDuplicateByEmail: (email: string, excludeMemberId?: string) => MemberRecord | undefined;
  presidentMemberMissing: boolean;
  repairPresidentMember: (mobile: string, chandaStartMonth?: string) => Promise<void>;
}

export const MembersContext = createContext<MembersContextValue | null>(null);

export function MembersProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile, clubProfile, clubLogoUrl } = useAuth();
  const { activeClub } = usePlatform();
  const { setMyMemberId } = usePresence();

  const isApproved =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const canManage =
    isApproved &&
    (profile?.role === ClubRole.PRESIDENT ||
      profile?.role === ClubRole.GENERAL_SECRETARY);

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [photoMap, setPhotoMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [membersLoadedOnce, setMembersLoadedOnce] = useState(false);
  const repairAttemptedRef = useRef<string | null>(null);
  const publicAutoSyncRef = useRef<string | null>(null);
  const dedupeAttemptedRef = useRef<string | null>(null);

  const [searchQuery, setSearchQueryState] = useState(() => loadUiState().search);
  const [filter, setFilterState] = useState<MemberFilter>(() => loadUiState().filter);
  const [viewMode, setViewModeState] = useState<MemberViewMode>(() => loadUiState().view);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        UI_STATE_KEY,
        JSON.stringify({ search: searchQuery, filter, view: viewMode }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [searchQuery, filter, viewMode]);

  const setSearchQuery = useCallback((value: string) => setSearchQueryState(value), []);
  const setFilter = useCallback((value: MemberFilter) => setFilterState(value), []);
  const setViewMode = useCallback((value: MemberViewMode) => setViewModeState(value), []);

  // Reset UI filters only when user signs out completely
  useEffect(() => {
    if (!firebaseUser) {
      setMembers([]);
      setPhotoMap({});
      setNoteMap({});
      setLoading(false);
    }
  }, [firebaseUser]);

  // Register logged-in user's owner-club memberId for O(1) presence matching
  useEffect(() => {
    if (!isApproved || members.length === 0) return;
    const emailLower = normalizeEmail(profile?.email || firebaseUser?.email || '');
    const match = emailLower
      ? members.find((m) => normalizeEmail(m.email || '') === emailLower)
      : null;
    if (match?.id) {
      setMyMemberId(match.id);
    }
  }, [isApproved, members, profile?.email, firebaseUser?.email, setMyMemberId]);

  // Subscribe to members list (approved users only — unapproved never query!)
  useEffect(() => {
    if (!isApproved || !firebaseUser?.uid) {
      setMembers([]);
      setLoading(false);
      return;
    }

    const cacheKey = `cm_swr_members_v1_${firebaseUser.uid}`;
    const cached = readSwrCache<MemberRecord[]>(cacheKey);
    if (cached && cached.length > 0) {
      setMembers(cached);
      setMembersLoadedOnce(true);
      setLoading(false);
    } else {
      setLoading(true);
    }

    const membersQuery = query(collection(db, 'members'), limit(300));
    const unsub = onSnapshot(
      membersQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MemberRecord)
          .sort((a, b) => a.seqNumber - b.seqNumber);
        setMembers(list);
        writeSwrCache(cacheKey, list, 240_000);
        setMembersLoadedOnce(true);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'members');
      },
    );

    return unsub;
  }, [isApproved, firebaseUser?.uid]);

  const isPresidentUser = isApproved && profile?.role === ClubRole.PRESIDENT;

  // Check if the logged-in president has a corresponding member record
  const presidentHasMemberRecord = useMemo(() => {
    if (!isPresidentUser || !profile) return true;
    const myEmail = normalizeEmail(profile.email || '');
    return members.some(
      (m) =>
        m.role === ClubRole.PRESIDENT ||
        (myEmail && m.email && normalizeEmail(m.email) === myEmail),
    );
  }, [isPresidentUser, members, profile]);

  const presidentMemberMissing =
    isPresidentUser && membersLoadedOnce && !loading && !presidentHasMemberRecord;

  const repairPresidentMember = useCallback(
    async (mobile: string, chandaStartMonth?: string) => {
      if (!firebaseUser || !profile || !isPresidentUser) return;
      const cleanMobile = mobile.trim();
      const cleanMobileNorm = normalizeMobile(cleanMobile);
      if (cleanMobileNorm.length < 6) {
        throw new Error('সঠিক মোবাইল নম্বর লিখুন।');
      }
      const cleanEmail = normalizeEmail(profile.email || '');
      // Guard against duplicate if already created
      const alreadyExists = members.some(
        (m) =>
          m.role === ClubRole.PRESIDENT ||
          (cleanEmail && m.email && normalizeEmail(m.email) === cleanEmail) ||
          m.mobileNormalized === cleanMobileNorm,
      );
      if (alreadyExists) return;

      const startMonth =
        chandaStartMonth && /^\d{4}-\d{2}$/.test(chandaStartMonth)
          ? chandaStartMonth
          : getCurrentMonth();

      const counterRef = doc(db, 'system', 'memberCounter');
      const memberRef = doc(collection(db, 'members'));

      await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const nextSeq = counterSnap.exists()
          ? Number((counterSnap.data() as { lastSeq?: number }).lastSeq || 0) + 1
          : 1;
        if (counterSnap.exists()) {
          tx.update(counterRef, { lastSeq: nextSeq, updatedAt: serverTimestamp() });
        } else {
          tx.set(counterRef, { lastSeq: nextSeq, updatedAt: serverTimestamp() });
        }
        tx.set(memberRef, {
          id: memberRef.id,
          memberNumber: formatMemberNumber(nextSeq, 'BGSC'),
          seqNumber: nextSeq,
          name: (profile.name || 'সভাপতি').trim().slice(0, 100),
          mobile: cleanMobile.slice(0, 30),
          mobileNormalized: cleanMobileNorm.slice(0, 30),
          email: cleanEmail.slice(0, 128),
          bloodGroup: profile.bloodGroup || 'unknown',
          address: (profile.address || '').slice(0, 300),
          dateOfBirth: '',
          joinedDate: getTodayIso(),
          chandaStartMonth: startMonth,
          role: ClubRole.PRESIDENT,
          status: MemberStatus.ACTIVE,
          hasPhoto: false,
          createdBy: firebaseUser.uid,
          updatedBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    },
    [firebaseUser, isPresidentUser, members, profile],
  );

  // One-time silent auto-repair if existing president already has a valid mobile number in profile
  useEffect(() => {
    if (!presidentMemberMissing || !firebaseUser || !profile) return;
    if (repairAttemptedRef.current === firebaseUser.uid) return;
    const phoneNorm = normalizeMobile(profile.phone || '');
    if (phoneNorm.length < 6) return;
    repairAttemptedRef.current = firebaseUser.uid;
    void repairPresidentMember(profile.phone || '', getCurrentMonth()).catch((err) => {
      console.warn('President member auto-repair failed:', err);
    });
  }, [firebaseUser, presidentMemberMissing, profile, repairPresidentMember]);

  // Idempotent one-time-per-signature duplicate member merge (same normalized email = one person = one record)
  useEffect(() => {
    if (!canManage || !firebaseUser || !membersLoadedOnce || loading || members.length < 2) return;
    const rawGroups = findDuplicateMemberEmailGroups(members);
    if (rawGroups.length === 0) return;

    const sig = rawGroups
      .map((g) => `${g.email}:${[g.survivor.id, ...g.duplicates.map((d) => d.id)].sort().join(',')}`)
      .sort()
      .join('|');
    if (dedupeAttemptedRef.current === sig) return;
    dedupeAttemptedRef.current = sig;

    let cancelled = false;
    void (async () => {
      try {
        const approvedMemberIds = new Set<string>();
        try {
          const appsSnap = await getDocs(
            query(collection(db, 'memberApplications'), where('status', '==', 'approved'), limit(200)),
          );
          appsSnap.docs.forEach((d) => {
            const cid = String((d.data() as { createdMemberId?: string }).createdMemberId || '').trim();
            if (cid) approvedMemberIds.add(cid);
          });
        } catch {
          // non-blocking
        }
        if (cancelled) return;

        const orderedGroups = findDuplicateMemberEmailGroups(members, approvedMemberIds);
        const removedIds = new Set<string>();
        const updatedById = new Map<string, MemberRecord>();
        const clubId = resolveEffectiveClubId(activeClub?.id);

        for (const group of orderedGroups) {
          let currentSurvivor = updatedById.get(group.survivor.id) || group.survivor;
          for (const dup of group.duplicates) {
            if (cancelled) return;
            currentSurvivor = await mergeDuplicateMemberIntoSurvivor({
              survivor: currentSurvivor,
              duplicate: dup,
              actorUid: firebaseUser.uid,
              actorName: profile?.name || 'সভাপতি',
              actorRole: profile?.role || ClubRole.PRESIDENT,
              clubId,
              photoMap,
              noteMap,
            });
            updatedById.set(currentSurvivor.id, currentSurvivor);
            removedIds.add(dup.id);
          }
        }

        if (!cancelled && removedIds.size > 0) {
          const nextMembers = members
            .filter((m) => !removedIds.has(m.id))
            .map((m) => updatedById.get(m.id) || m);
          void syncPublicClubSnapshot({
            slug: activeClub?.slug || OWNER_CLUB_SLUG,
            clubId,
            clubNameBn: clubProfile?.nameBn || activeClub?.nameBn,
            clubNameEn: clubProfile?.nameEn || activeClub?.nameEn,
            district: activeClub?.district,
            clubCode: activeClub?.clubCode,
            logoUrl: clubProfile?.hasLogo && clubLogoUrl ? clubLogoUrl : '',
            members: nextMembers,
            photoMap,
            updatedBy: firebaseUser.uid,
            createIfMissing: true,
          });
        }
      } catch (err) {
        console.warn('Duplicate member auto-merge skipped:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    canManage,
    firebaseUser,
    membersLoadedOnce,
    loading,
    members,
    photoMap,
    noteMap,
    profile?.name,
    profile?.role,
    activeClub?.id,
    activeClub?.slug,
    activeClub?.nameBn,
    activeClub?.nameEn,
    activeClub?.district,
    activeClub?.clubCode,
    clubProfile?.nameBn,
    clubProfile?.nameEn,
    clubProfile?.hasLogo,
    clubLogoUrl,
  ]);

  // Automatic zero-click sync & drift-heal of public club page, clubSlugs, clubs, clubCodes, and owner publicClubInfo/main
  useEffect(() => {
    if (!canManage || !firebaseUser || !membersLoadedOnce || loading || members.length === 0) return;
    const clubId = resolveEffectiveClubId(activeClub?.id);
    const slug = (activeClub?.slug || OWNER_CLUB_SLUG).trim().toLowerCase();
    const isOwnerClub = clubId === OWNER_CLUB_ID;
    const desiredNameBn = (
      isOwnerClub ? clubProfile?.nameBn || activeClub?.nameBn || '' : activeClub?.nameBn || clubProfile?.nameBn || ''
    ).trim();
    const desiredNameEn = (
      isOwnerClub ? clubProfile?.nameEn || activeClub?.nameEn || '' : activeClub?.nameEn || clubProfile?.nameEn || ''
    ).trim();
    const desiredLogo = clubProfile?.hasLogo && clubLogoUrl ? clubLogoUrl : '';
    const desiredCommittee = buildPublicCommitteeList(members, photoMap);
    const desiredCount = computeActiveMemberCount(members);
    const syncSignature = `${clubId}:${slug}:${desiredCount}:${desiredNameBn}:${desiredNameEn}:${desiredLogo.length}:${desiredCommittee.map((c) => `${c.name}|${c.roleLabel}`).join(';')}`;
    if (publicAutoSyncRef.current === syncSignature) return;
    publicAutoSyncRef.current = syncSignature;

    let cancelled = false;
    void Promise.all([
      getDoc(doc(db, 'publicClubPages', slug)).catch(() => null),
      getDoc(doc(db, 'clubSlugs', slug)).catch(() => null),
      getDoc(doc(db, 'clubs', clubId)).catch(() => null),
      isOwnerClub ? getDoc(doc(db, 'publicClubInfo', 'main')).catch(() => null) : Promise.resolve(null),
    ])
      .then(([pubSnap, slugSnap, clubSnap, infoSnap]) => {
        if (cancelled) return;
        const pubData = pubSnap?.exists()
          ? (pubSnap.data() as {
              memberCount?: number;
              clubNameBn?: string;
              clubNameEn?: string;
              logoUrl?: string;
              committee?: Array<{ name?: string; roleLabel?: string }>;
            })
          : null;
        const slugData = slugSnap?.exists()
          ? (slugSnap.data() as {
              memberCount?: number;
              clubNameBn?: string;
              clubNameEn?: string;
              logoDataUrl?: string;
              hasLogo?: boolean;
              clubCode?: string;
            })
          : null;
        const clubData = clubSnap?.exists()
          ? (clubSnap.data() as {
              memberCount?: number;
              nameBn?: string;
              nameEn?: string;
              logoDataUrl?: string;
              hasLogo?: boolean;
              clubCode?: string;
            })
          : null;
        const infoData = infoSnap?.exists()
          ? (infoSnap.data() as {
              nameBn?: string;
              nameEn?: string;
              hasLogo?: boolean;
              logoDataUrl?: string;
            })
          : null;
        const existingCommitteeSig = Array.isArray(pubData?.committee)
          ? pubData.committee.map((c) => `${c.name || ''}|${c.roleLabel || ''}`).join(';')
          : '';
        const desiredCommitteeSig = desiredCommittee.map((c) => `${c.name}|${c.roleLabel}`).join(';');
        const nameMismatch =
          (desiredNameBn &&
            (pubData?.clubNameBn !== desiredNameBn ||
              slugData?.clubNameBn !== desiredNameBn ||
              (clubData && clubData.nameBn !== desiredNameBn) ||
              (infoData && infoData.nameBn !== desiredNameBn))) ||
          (desiredNameEn &&
            (pubData?.clubNameEn !== desiredNameEn ||
              slugData?.clubNameEn !== desiredNameEn ||
              (clubData && clubData.nameEn !== desiredNameEn) ||
              (infoData && infoData.nameEn !== desiredNameEn)));
        const logoMismatch =
          Boolean(clubProfile) &&
          ((pubData?.logoUrl || '') !== desiredLogo ||
            (slugData?.logoDataUrl || '') !== desiredLogo ||
            (clubData && (clubData.logoDataUrl || '') !== desiredLogo) ||
            (infoData && (infoData.logoDataUrl || '') !== desiredLogo));
        const countMismatch =
          pubData?.memberCount !== desiredCount ||
          slugData?.memberCount !== desiredCount ||
          (clubData && clubData.memberCount !== desiredCount);
        if (!pubSnap?.exists() || countMismatch || nameMismatch || logoMismatch || existingCommitteeSig !== desiredCommitteeSig) {
          const resolvedCode = activeClub?.clubCode || clubData?.clubCode || slugData?.clubCode;
          void syncPublicClubSnapshot({
            slug,
            clubId,
            clubNameBn: desiredNameBn || undefined,
            clubNameEn: desiredNameEn || undefined,
            district: activeClub?.district,
            clubCode: resolvedCode,
            logoUrl: clubProfile ? desiredLogo : undefined,
            members,
            photoMap,
            updatedBy: firebaseUser.uid,
            createIfMissing: true,
          });
          if ((nameMismatch || logoMismatch) && clubProfile) {
            void syncClubBrandEverywhere({
              clubId,
              slug,
              isOwnerClub,
              nameBn: desiredNameBn || undefined,
              nameEn: desiredNameEn || undefined,
              district: activeClub?.district,
              clubCode: resolvedCode,
              memberCount: desiredCount,
              hasLogo: Boolean(desiredLogo),
              logoDataUrl: desiredLogo,
              updatedBy: firebaseUser.uid,
              verifyPublicRead: false,
            });
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [canManage, firebaseUser, membersLoadedOnce, loading, members, photoMap, activeClub, clubProfile, clubLogoUrl]);

  // Subscribe to member photos (approved users only)
  useEffect(() => {
    if (!isApproved) {
      setPhotoMap({});
      return;
    }

    const photosQuery = query(collection(db, 'memberPhotos'), limit(300));
    const unsub = onSnapshot(
      photosQuery,
      (snap) => {
        const next: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { memberId?: string; dataUrl?: string };
          if (data.dataUrl) {
            next[data.memberId || d.id] = data.dataUrl;
          }
        });
        setPhotoMap(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'memberPhotos');
      },
    );

    return unsub;
  }, [isApproved]);

  const shouldSubscribeNotes = useIdleActivation(canManage, ['/members'], false, 750);

  // Subscribe to committee-only memberNotes (strictly president & general secretary, deferred until idle or /members!)
  useEffect(() => {
    if (!canManage) {
      setNoteMap({});
      return;
    }
    if (!shouldSubscribeNotes) return;

    const notesQuery = query(collection(db, 'memberNotes'), limit(300));
    const unsub = onSnapshot(
      notesQuery,
      (snap) => {
        const next: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as MemberNoteRecord;
          next[data.memberId || d.id] = data.note || '';
        });
        setNoteMap(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'memberNotes');
      },
    );

    return unsub;
  }, [canManage, shouldSubscribeNotes]);

  const findDuplicateByMobile = useCallback(
    (mobile: string, excludeMemberId?: string): MemberRecord | undefined => {
      const normalized = normalizeMobile(mobile);
      if (!normalized) return undefined;
      return members.find(
        (m) => m.id !== excludeMemberId && m.mobileNormalized === normalized,
      );
    },
    [members],
  );

  const findDuplicateByEmail = useCallback(
    (email: string, excludeMemberId?: string): MemberRecord | undefined => {
      const normalized = normalizeEmail(email);
      if (!normalized) return undefined;
      return members.find(
        (m) => m.id !== excludeMemberId && normalizeEmail(m.email || '') === normalized,
      );
    },
    [members],
  );

  const createMember = useCallback(
    async (input: MemberFormInput): Promise<MemberRecord> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }

      const memberRef = doc(collection(db, 'members'));
      const memberId = memberRef.id;
      const counterRef = doc(db, 'system', 'memberCounter');

      const cleanName = input.name.trim().slice(0, MEMBER_FIELD_LIMITS.NAME_MAX);
      const cleanMobile = input.mobile.trim().slice(0, MEMBER_FIELD_LIMITS.MOBILE_MAX);
      const cleanMobileNorm = normalizeMobile(cleanMobile).slice(0, MEMBER_FIELD_LIMITS.MOBILE_MAX);
      const cleanEmail = input.email.trim().toLowerCase().slice(0, MEMBER_FIELD_LIMITS.EMAIL_MAX);
      const cleanAddress = input.address.trim().slice(0, MEMBER_FIELD_LIMITS.ADDRESS_MAX);
      const cleanNote = input.note.trim().slice(0, MEMBER_FIELD_LIMITS.NOTE_MAX);
      const hasPhoto = Boolean(input.photoDataUrl);

      if (cleanEmail) {
        const dupEmail = members.find(
          (m) => normalizeEmail(m.email || '') === cleanEmail,
        );
        if (dupEmail) {
          throw new Error(
            `এই ইমেইল (${cleanEmail}) দিয়ে ইতিমধ্যেই ${dupEmail.name} (${dupEmail.memberNumber}) নিবন্ধিত আছেন।`,
          );
        }
      }

      let createdRecord: MemberRecord | null = null;

      try {
        await runTransaction(db, async (tx) => {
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

          const recordData = {
            id: memberId,
            memberNumber,
            seqNumber: nextSeq,
            name: cleanName,
            mobile: cleanMobile,
            mobileNormalized: cleanMobileNorm,
            email: cleanEmail,
            bloodGroup: input.bloodGroup,
            address: cleanAddress,
            dateOfBirth: input.dateOfBirth,
            joinedDate: input.joinedDate,
            role: input.role,
            status: MemberStatus.ACTIVE,
            hasPhoto,
            ...(input.socialLinks
              ? { socialLinks: normalizeSocialLinksForSave(input.socialLinks) }
              : {}),
            createdBy: firebaseUser.uid,
            updatedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          tx.set(memberRef, recordData);

          if (cleanNote) {
            tx.set(doc(db, 'memberNotes', memberId), {
              memberId,
              note: cleanNote,
              updatedBy: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }

          if (hasPhoto && input.photoDataUrl) {
            tx.set(doc(db, 'memberPhotos', memberId), {
              memberId,
              dataUrl: input.photoDataUrl,
              updatedBy: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }

          createdRecord = {
            id: memberId,
            memberNumber,
            seqNumber: nextSeq,
            name: cleanName,
            mobile: cleanMobile,
            mobileNormalized: cleanMobileNorm,
            email: cleanEmail,
            bloodGroup: input.bloodGroup,
            address: cleanAddress,
            dateOfBirth: input.dateOfBirth,
            joinedDate: input.joinedDate,
            role: input.role,
            status: MemberStatus.ACTIVE,
            hasPhoto,
            ...(input.socialLinks
              ? { socialLinks: normalizeSocialLinksForSave(input.socialLinks) }
              : {}),
            createdBy: firebaseUser.uid,
            updatedBy: firebaseUser.uid,
          };
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `members/${memberId}`);
      }

      if (!createdRecord) {
        throw new Error('member_create_failed');
      }
      const savedRecord: MemberRecord = createdRecord;
      const nextMembers = [...members, savedRecord];
      const nextPhotoMap =
        hasPhoto && input.photoDataUrl
          ? { ...photoMap, [savedRecord.id]: input.photoDataUrl }
          : photoMap;
      void syncPublicClubSnapshot({
        slug: activeClub?.slug || OWNER_CLUB_SLUG,
        clubId: resolveEffectiveClubId(activeClub?.id),
        members: nextMembers,
        photoMap: nextPhotoMap,
        updatedBy: firebaseUser.uid,
      });
      return savedRecord;
    },
    [firebaseUser, canManage, members, photoMap, activeClub?.slug, activeClub?.id],
  );

  const updateMember = useCallback(
    async (member: MemberRecord, input: MemberFormInput): Promise<void> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }

      const cleanName = input.name.trim().slice(0, MEMBER_FIELD_LIMITS.NAME_MAX);
      const cleanMobile = input.mobile.trim().slice(0, MEMBER_FIELD_LIMITS.MOBILE_MAX);
      const cleanMobileNorm = normalizeMobile(cleanMobile).slice(0, MEMBER_FIELD_LIMITS.MOBILE_MAX);
      const cleanEmail = input.email.trim().toLowerCase().slice(0, MEMBER_FIELD_LIMITS.EMAIL_MAX);
      const cleanAddress = input.address.trim().slice(0, MEMBER_FIELD_LIMITS.ADDRESS_MAX);
      const cleanNote = input.note.trim().slice(0, MEMBER_FIELD_LIMITS.NOTE_MAX);

      const finalHasPhoto = input.photoRemoved
        ? false
        : input.photoChanged
          ? Boolean(input.photoDataUrl)
          : Boolean(member.hasPhoto);

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'members', member.id), {
          name: cleanName,
          mobile: cleanMobile,
          mobileNormalized: cleanMobileNorm,
          email: cleanEmail,
          bloodGroup: input.bloodGroup,
          address: cleanAddress,
          dateOfBirth: input.dateOfBirth,
          joinedDate: input.joinedDate,
          role: input.role,
          hasPhoto: finalHasPhoto,
          ...(input.socialLinks
            ? { socialLinks: normalizeSocialLinksForSave(input.socialLinks) }
            : {}),
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });

        // Update isolated committee note
        const existingNoteExists = Object.prototype.hasOwnProperty.call(noteMap, member.id);
        if (cleanNote) {
          batch.set(doc(db, 'memberNotes', member.id), {
            memberId: member.id,
            note: cleanNote,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else if (existingNoteExists) {
          batch.delete(doc(db, 'memberNotes', member.id));
        }

        // Update isolated photo
        if (input.photoChanged && input.photoDataUrl) {
          batch.set(doc(db, 'memberPhotos', member.id), {
            memberId: member.id,
            dataUrl: input.photoDataUrl,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else if (input.photoRemoved && member.hasPhoto) {
          batch.delete(doc(db, 'memberPhotos', member.id));
        }

        await batch.commit();

        const updatedMember: MemberRecord = {
          ...member,
          name: cleanName,
          mobile: cleanMobile,
          mobileNormalized: cleanMobileNorm,
          email: cleanEmail,
          bloodGroup: input.bloodGroup,
          address: cleanAddress,
          dateOfBirth: input.dateOfBirth,
          joinedDate: input.joinedDate,
          role: input.role,
          hasPhoto: finalHasPhoto,
          ...(input.socialLinks
            ? { socialLinks: normalizeSocialLinksForSave(input.socialLinks) }
            : {}),
        };
        const nextPhotoDataUrl = finalHasPhoto
          ? input.photoChanged
            ? input.photoDataUrl
            : photoMap[member.id] || null
          : null;
        void syncExistingMemberCardVerify(updatedMember, {
          photoDataUrl: nextPhotoDataUrl,
        });
        const nextMembers = members.map((m) => (m.id === member.id ? updatedMember : m));
        const nextPhotoMap = { ...photoMap };
        if (nextPhotoDataUrl) {
          nextPhotoMap[member.id] = nextPhotoDataUrl;
        } else {
          delete nextPhotoMap[member.id];
        }
        void syncPublicClubSnapshot({
          slug: activeClub?.slug || OWNER_CLUB_SLUG,
          clubId: resolveEffectiveClubId(activeClub?.id),
          members: nextMembers,
          photoMap: nextPhotoMap,
          updatedBy: firebaseUser.uid,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
      }
    },
    [firebaseUser, canManage, noteMap, photoMap, members, activeClub?.slug, activeClub?.id],
  );

  const setMemberStatus = useCallback(
    async (member: MemberRecord, nextStatus: MemberStatus): Promise<void> => {
      if (!firebaseUser || !canManage) {
        throw new Error('permission-denied');
      }

      try {
        await updateDoc(doc(db, 'members', member.id), {
          status: nextStatus,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
        void syncExistingMemberCardVerify({
          ...member,
          status: nextStatus,
        });
        const nextMembers = members.map((m) =>
          m.id === member.id ? { ...m, status: nextStatus } : m,
        );
        void syncPublicClubSnapshot({
          slug: activeClub?.slug || OWNER_CLUB_SLUG,
          clubId: resolveEffectiveClubId(activeClub?.id),
          members: nextMembers,
          photoMap,
          updatedBy: firebaseUser.uid,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
      }
    },
    [firebaseUser, canManage, members, photoMap, activeClub?.slug, activeClub?.id],
  );

  const updateMemberSocialLinks = useCallback(
    async (member: MemberRecord, rawLinks: MemberSocialLinks): Promise<void> => {
      if (!firebaseUser) {
        throw new Error('permission-denied');
      }
      const myEmail = normalizeEmail(profile?.email || firebaseUser.email || '');
      const memberEmail = normalizeEmail(member.email || '');
      const isOwn = Boolean(myEmail && memberEmail && myEmail === memberEmail);
      if (!canManage && !isOwn) {
        throw new Error('permission-denied');
      }
      const socialLinks = normalizeSocialLinksForSave(rawLinks);
      try {
        await updateDoc(doc(db, 'members', member.id), {
          socialLinks,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `members/${member.id}`);
      }
    },
    [firebaseUser, profile?.email, canManage],
  );

  const value = useMemo<MembersContextValue>(
    () => ({
      members,
      photoMap,
      noteMap,
      loading,
      canManage,
      searchQuery,
      filter,
      viewMode,
      setSearchQuery,
      setFilter,
      setViewMode,
      createMember,
      updateMember,
      updateMemberSocialLinks,
      setMemberStatus,
      findDuplicateByMobile,
      findDuplicateByEmail,
      presidentMemberMissing,
      repairPresidentMember,
    }),
    [
      members,
      photoMap,
      noteMap,
      loading,
      canManage,
      searchQuery,
      filter,
      viewMode,
      setSearchQuery,
      setFilter,
      setViewMode,
      createMember,
      updateMember,
      updateMemberSocialLinks,
      setMemberStatus,
      findDuplicateByMobile,
      findDuplicateByEmail,
      presidentMemberMissing,
      repairPresidentMember,
    ],
  );

  return (
    <MembersContext.Provider value={value}>{children}</MembersContext.Provider>
  );
}

export function useOptionalMembers(): MembersContextValue | null {
  return useContext(MembersContext);
}

export function useMembers(): MembersContextValue {
  const ctx = useContext(MembersContext);
  if (!ctx) {
    throw new Error('useMembers must be used inside MembersProvider');
  }
  return ctx;
}
