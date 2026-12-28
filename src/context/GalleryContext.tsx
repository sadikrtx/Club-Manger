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
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useIdleActivation } from '../hooks/useIdleActivation';
import { compressGalleryImagePair } from '../lib/image';
import { useAuth } from './AuthContext';
import { useEvents } from './EventsContext';
import { useMembers } from './MembersContext';
import { useSocial } from './SocialContext';
import { useSports } from './SportsContext';
import { useTournament } from './TournamentContext';
import {
  AccountStatus,
  COMMITTEE_ROLES,
  ClubRole,
  MemberStatus,
} from '../types/club';
import { AudienceScope, NoticeCategory, NoticeStatus } from '../types/noticeMeeting';
import { MatchOutcome } from '../types/sports';
import {
  AlbumLinkedType,
  AlbumVisibility,
  AwardRecipientType,
  ComplaintCategory,
  ComplaintStatus,
  GalleryPhotoStatus,
  LostFoundKind,
  LostFoundStatus,
  type ClubAwardRecord,
  type ClubHistoryEntryRecord,
  type ComplaintOwnerRecord,
  type ComplaintRecord,
  type ComplaintReplyItem,
  type DisplayGalleryPhoto,
  type GalleryAlbumRecord,
  type GalleryPhotoFullRecord,
  type GalleryPhotoRecord,
  type LostFoundPostRecord,
} from '../types/gallery';

export interface SaveAlbumInput {
  id?: string;
  name: string;
  date: string;
  description: string;
  visibility: AlbumVisibility;
  linkedType: AlbumLinkedType;
  linkedId: string;
  linkedTitle: string;
}

export interface SaveHistoryInput {
  id?: string;
  date: string;
  title: string;
  details: string;
  photoDataUrl: string;
  galleryPhotoId: string;
}

export interface SaveAwardInput {
  id?: string;
  title: string;
  recipientType: AwardRecipientType;
  recipientMemberId: string;
  recipientName: string;
  awardedDate: string;
  sourceLabel: string;
  photoDataUrl: string;
  linkedTournamentId?: string;
  linkedTournamentAwardKey?: string;
  note: string;
}

export interface CreateLostFoundInput {
  kind: LostFoundKind;
  itemName: string;
  description: string;
  photoDataUrl: string;
  whereWhen: string;
  contactPhone: string;
  publishNotice: boolean;
}

export interface SubmitComplaintInput {
  subject: string;
  details: string;
  category: ComplaintCategory;
  anonymous: boolean;
}

export interface GalleryContextValue {
  albums: GalleryAlbumRecord[];
  photos: GalleryPhotoRecord[];
  historyEntries: ClubHistoryEntryRecord[];
  awards: ClubAwardRecord[];
  lostFoundPosts: LostFoundPostRecord[];
  complaints: ComplaintRecord[];
  loading: boolean;
  isManager: boolean;
  isCommittee: boolean;
  pendingPhotos: GalleryPhotoRecord[];
  trashPhotos: GalleryPhotoRecord[];
  recentHomePhotos: DisplayGalleryPhoto[];
  getAlbumPhotos: (album: GalleryAlbumRecord, linkedMatchPhotoUrl?: string | null) => DisplayGalleryPhoto[];
  getAlbumPhotoCount: (album: GalleryAlbumRecord) => number;
  getAlbumCoverUrl: (album: GalleryAlbumRecord) => string;
  getMemberAwards: (memberId: string) => ClubAwardRecord[];
  isTournamentAwardAdded: (tournamentId: string, awardKey: string) => boolean;
  fetchPhotoFullUrl: (photoId: string) => Promise<string>;
  fetchLinkedMatchPhoto: (matchId: string) => Promise<string | null>;
  saveAlbum: (input: SaveAlbumInput) => Promise<GalleryAlbumRecord>;
  setAlbumCover: (albumId: string, coverPhotoId: string) => Promise<void>;
  uploadSingleGalleryPhoto: (
    album: GalleryAlbumRecord,
    file: File,
    caption: string,
  ) => Promise<GalleryPhotoRecord>;
  updatePhotoCaption: (photo: GalleryPhotoRecord, caption: string) => Promise<void>;
  approvePhoto: (photo: GalleryPhotoRecord) => Promise<void>;
  movePhotoToTrash: (photo: GalleryPhotoRecord) => Promise<void>;
  restorePhotoFromTrash: (photo: GalleryPhotoRecord) => Promise<void>;
  permanentlyDeleteTrashPhoto: (photo: GalleryPhotoRecord) => Promise<void>;
  saveHistoryEntry: (input: SaveHistoryInput) => Promise<void>;
  saveAward: (input: SaveAwardInput) => Promise<void>;
  createLostFoundPost: (input: CreateLostFoundInput) => Promise<void>;
  updateLostFoundStatus: (
    post: LostFoundPostRecord,
    nextStatus: LostFoundStatus,
    note: string,
  ) => Promise<void>;
  submitComplaint: (input: SubmitComplaintInput) => Promise<void>;
  updateComplaintByCommittee: (
    complaint: ComplaintRecord,
    status: ComplaintStatus,
    committeeNote: string,
    replyText: string,
  ) => Promise<void>;
  replyToComplaintAsMember: (complaint: ComplaintRecord, text: string) => Promise<void>;
  clubSummaryStats: {
    totalMembers: number;
    matchesWon: number;
    tournamentsWon: number;
    socialCount: number;
    awardsCount: number;
  };
}

export const GalleryContext = createContext<GalleryContextValue | null>(null);

function makeReplyId(): string {
  return `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function GalleryProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, profile, clubProfile } = useAuth();
  const { members } = useMembers();
  const { photosByEvent } = useEvents();
  const { matches } = useSports();
  const { tournaments } = useTournament();
  const { activities, getActivityPhotos } = useSocial();

  const uid = firebaseUser?.uid || '';
  const isApproved =
    Boolean(uid) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const isManager =
    isApproved &&
    (profile?.role === ClubRole.PRESIDENT ||
      profile?.role === ClubRole.GENERAL_SECRETARY);
  const isCommittee =
    isApproved && Boolean(profile?.role && COMMITTEE_ROLES.includes(profile.role as ClubRole));

  const [albums, setAlbums] = useState<GalleryAlbumRecord[]>([]);
  const [photosMain, setPhotosMain] = useState<GalleryPhotoRecord[]>([]);
  const [photosMyPending, setPhotosMyPending] = useState<GalleryPhotoRecord[]>([]);
  const [historyEntries, setHistoryEntries] = useState<ClubHistoryEntryRecord[]>([]);
  const [awards, setAwards] = useState<ClubAwardRecord[]>([]);
  const [lostFoundPosts, setLostFoundPosts] = useState<LostFoundPostRecord[]>([]);
  const [complaintsNamed, setComplaintsNamed] = useState<ComplaintRecord[]>([]);
  const [complaintsAnonOwn, setComplaintsAnonOwn] = useState<ComplaintRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const shouldSubscribe = useIdleActivation(
    isApproved,
    ['/gallery', '/club', '/more', '/feed', '/achievements'],
    false,
    700,
  );

  useEffect(() => {
    if (!isApproved) {
      setAlbums([]);
      setPhotosMain([]);
      setPhotosMyPending([]);
      setHistoryEntries([]);
      setAwards([]);
      setLostFoundPosts([]);
      setComplaintsNamed([]);
      setComplaintsAnonOwn([]);
      setLoading(false);
      return;
    }
    if (!shouldSubscribe) {
      return;
    }

    setLoading(true);
    let done = 0;
    const tick = () => {
      done += 1;
      if (done >= 4) setLoading(false);
    };

    // Albums: strictly rules-scoped query so members never request committee-only albums
    const albumsQuery = isCommittee
      ? query(collection(db, 'galleryAlbums'), limit(120))
      : query(
          collection(db, 'galleryAlbums'),
          where('visibility', '==', AlbumVisibility.ALL),
          limit(120),
        );
    const unsubAlbums = onSnapshot(
      albumsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as GalleryAlbumRecord)
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setAlbums(list);
        tick();
      },
      (err) => {
        console.error('galleryAlbums listen error:', err);
        tick();
      },
    );

    // Photos: committee reads all; member reads approved public photos + own pending photos
    const mainPhotosQuery = isCommittee
      ? query(collection(db, 'galleryPhotos'), limit(200))
      : query(
          collection(db, 'galleryPhotos'),
          where('status', '==', GalleryPhotoStatus.APPROVED),
          where('albumVisibility', '==', AlbumVisibility.ALL),
          limit(200),
        );
    const unsubPhotosMain = onSnapshot(
      mainPhotosQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as GalleryPhotoRecord)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setPhotosMain(list);
        tick();
      },
      (err) => {
        console.error('galleryPhotos main listen error:', err);
        tick();
      },
    );

    let unsubPhotosPending = () => {};
    if (!isCommittee) {
      unsubPhotosPending = onSnapshot(
        query(
          collection(db, 'galleryPhotos'),
          where('status', '==', GalleryPhotoStatus.PENDING),
          where('uploadedBy', '==', uid),
          limit(100),
        ),
        (snap) => {
          setPhotosMyPending(
            snap.docs
              .map((d) => d.data() as GalleryPhotoRecord)
              .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)),
          );
        },
        (err) => console.error('galleryPhotos pending listen error:', err),
      );
    } else {
      setPhotosMyPending([]);
    }

    const unsubHistory = onSnapshot(
      query(collection(db, 'clubHistory'), limit(120)),
      (snap) => {
        setHistoryEntries(
          snap.docs
            .map((d) => d.data() as ClubHistoryEntryRecord)
            .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
        );
        tick();
      },
      (err) => {
        console.error('clubHistory listen error:', err);
        tick();
      },
    );

    const unsubAwards = onSnapshot(
      query(collection(db, 'clubAwards'), limit(120)),
      (snap) => {
        setAwards(
          snap.docs
            .map((d) => d.data() as ClubAwardRecord)
            .sort((a, b) => (b.awardedDate || '').localeCompare(a.awardedDate || '')),
        );
        tick();
      },
      (err) => {
        console.error('clubAwards listen error:', err);
        tick();
      },
    );

    const unsubLF = onSnapshot(
      query(collection(db, 'lostFoundPosts'), limit(100)),
      (snap) => {
        setLostFoundPosts(
          snap.docs
            .map((d) => d.data() as LostFoundPostRecord)
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)),
        );
      },
      (err) => console.error('lostFoundPosts listen error:', err),
    );

    // Complaints: managers read all; members read own non-anonymous + lookup own anonymous IDs via complaintOwners
    const complaintsQuery = isManager
      ? query(collection(db, 'complaints'), limit(120))
      : query(
          collection(db, 'complaints'),
          where('anonymous', '==', false),
          where('authorUid', '==', uid),
          limit(100),
        );
    const unsubComplaints = onSnapshot(
      complaintsQuery,
      (snap) => {
        setComplaintsNamed(
          snap.docs
            .map((d) => d.data() as ComplaintRecord)
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0)),
        );
      },
      (err) => console.error('complaints listen error:', err),
    );

    let unsubAnonOwners = () => {};
    if (!isManager) {
      unsubAnonOwners = onSnapshot(
        query(collection(db, 'complaintOwners'), where('ownerUid', '==', uid), limit(60)),
        (snap) => {
          const ids = snap.docs.map((d) => (d.data() as ComplaintOwnerRecord).complaintId);
          if (ids.length === 0) {
            setComplaintsAnonOwn([]);
            return;
          }
          void Promise.all(
            ids.map((cid) => getDoc(doc(db, 'complaints', cid)).catch(() => null)),
          ).then((docs) => {
            const list = docs
              .filter((d): d is NonNullable<typeof d> => Boolean(d && d.exists()))
              .map((d) => d.data() as ComplaintRecord)
              .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
            setComplaintsAnonOwn(list);
          });
        },
        (err) => console.error('complaintOwners listen error:', err),
      );
    } else {
      setComplaintsAnonOwn([]);
    }

    return () => {
      unsubAlbums();
      unsubPhotosMain();
      unsubPhotosPending();
      unsubHistory();
      unsubAwards();
      unsubLF();
      unsubComplaints();
      unsubAnonOwners();
    };
  }, [isApproved, shouldSubscribe, isCommittee, isManager, uid]);

  const photos = useMemo(() => {
    const map = new Map<string, GalleryPhotoRecord>();
    for (const p of photosMain) map.set(p.id, p);
    for (const p of photosMyPending) map.set(p.id, p);
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0),
    );
  }, [photosMain, photosMyPending]);

  const complaints = useMemo(() => {
    const map = new Map<string, ComplaintRecord>();
    for (const c of complaintsNamed) map.set(c.id, c);
    for (const c of complaintsAnonOwn) map.set(c.id, c);
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0),
    );
  }, [complaintsAnonOwn, complaintsNamed]);

  const pendingPhotos = useMemo(
    () => photos.filter((p) => p.status === GalleryPhotoStatus.PENDING),
    [photos],
  );

  const trashPhotos = useMemo(
    () => photos.filter((p) => p.status === GalleryPhotoStatus.TRASH),
    [photos],
  );

  const getAlbumPhotos = useCallback(
    (album: GalleryAlbumRecord, linkedMatchPhotoUrl?: string | null): DisplayGalleryPhoto[] => {
      const native: DisplayGalleryPhoto[] = photos
        .filter(
          (p) =>
            p.albumId === album.id &&
            p.status !== GalleryPhotoStatus.TRASH &&
            (p.status === GalleryPhotoStatus.APPROVED ||
              isCommittee ||
              p.uploadedBy === uid),
        )
        .map((p) => ({
          id: p.id,
          source: 'gallery' as const,
          sourceLabel: 'গ্যালারি',
          albumId: album.id,
          thumbDataUrl: p.thumbDataUrl,
          caption: p.caption,
          dateLabel: album.date,
          uploaderName: p.uploadedByName,
          uploadedBy: p.uploadedBy,
          status: p.status,
          createdAtMs: p.createdAt?.toMillis() || 0,
        }));

      const linked: DisplayGalleryPhoto[] = [];
      if (album.linkedType === AlbumLinkedType.EVENT && album.linkedId) {
        for (const ep of photosByEvent[album.linkedId] || []) {
          linked.push({
            id: `ev_${ep.id}`,
            source: 'event',
            sourceLabel: 'অনুষ্ঠান',
            albumId: album.id,
            thumbDataUrl: ep.dataUrl,
            fullDataUrl: ep.dataUrl,
            caption: ep.caption || album.linkedTitle,
            dateLabel: album.date,
            uploaderName: ep.uploadedByName || '',
            uploadedBy: ep.uploadedBy || '',
            status: GalleryPhotoStatus.APPROVED,
            createdAtMs: ep.createdAt?.toMillis() || 0,
          });
        }
      } else if (album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId) {
        for (const sp of getActivityPhotos(album.linkedId)) {
          linked.push({
            id: `soc_${sp.id}`,
            source: 'social',
            sourceLabel: 'সামাজিক কাজ',
            albumId: album.id,
            thumbDataUrl: sp.dataUrl,
            fullDataUrl: sp.dataUrl,
            caption: sp.caption || album.linkedTitle,
            dateLabel: album.date,
            uploaderName: sp.uploadedByName || '',
            uploadedBy: sp.uploadedBy || '',
            status: GalleryPhotoStatus.APPROVED,
            createdAtMs: sp.createdAt?.toMillis() || 0,
          });
        }
      } else if (album.linkedType === AlbumLinkedType.MATCH && linkedMatchPhotoUrl) {
        linked.push({
          id: `mt_${album.linkedId}`,
          source: 'match',
          sourceLabel: 'ম্যাচ',
          albumId: album.id,
          thumbDataUrl: linkedMatchPhotoUrl,
          fullDataUrl: linkedMatchPhotoUrl,
          caption: album.linkedTitle,
          dateLabel: album.date,
          uploaderName: '',
          uploadedBy: '',
          status: GalleryPhotoStatus.APPROVED,
          createdAtMs: 0,
        });
      }

      return [...native, ...linked].sort((a, b) => b.createdAtMs - a.createdAtMs);
    },
    [getActivityPhotos, isCommittee, photos, photosByEvent, uid],
  );

  const getAlbumPhotoCount = useCallback(
    (album: GalleryAlbumRecord) => {
      const nativeCount = photos.filter(
        (p) =>
          p.albumId === album.id &&
          p.status === GalleryPhotoStatus.APPROVED,
      ).length;
      const eventCount =
        album.linkedType === AlbumLinkedType.EVENT && album.linkedId
          ? (photosByEvent[album.linkedId] || []).length
          : 0;
      const socialCount =
        album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId
          ? getActivityPhotos(album.linkedId).length
          : 0;
      return nativeCount + eventCount + socialCount;
    },
    [getActivityPhotos, photos, photosByEvent],
  );

  const getAlbumCoverUrl = useCallback(
    (album: GalleryAlbumRecord) => {
      if (album.coverPhotoId) {
        const chosen = photos.find(
          (p) => p.id === album.coverPhotoId && p.status === GalleryPhotoStatus.APPROVED,
        );
        if (chosen) return chosen.thumbDataUrl;
      }
      const firstNative = photos.find(
        (p) => p.albumId === album.id && p.status === GalleryPhotoStatus.APPROVED,
      );
      if (firstNative) return firstNative.thumbDataUrl;
      if (album.linkedType === AlbumLinkedType.EVENT && album.linkedId) {
        return photosByEvent[album.linkedId]?.[0]?.dataUrl || '';
      }
      if (album.linkedType === AlbumLinkedType.SOCIAL && album.linkedId) {
        return getActivityPhotos(album.linkedId)[0]?.dataUrl || '';
      }
      return '';
    },
    [getActivityPhotos, photos, photosByEvent],
  );

  const recentHomePhotos = useMemo<DisplayGalleryPhoto[]>(() => {
    const publicAlbumIds = new Set(
      albums
        .filter((a) => a.visibility === AlbumVisibility.ALL)
        .map((a) => a.id),
    );
    return photos
      .filter(
        (p) =>
          p.status === GalleryPhotoStatus.APPROVED &&
          p.albumVisibility === AlbumVisibility.ALL &&
          publicAlbumIds.has(p.albumId),
      )
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        source: 'gallery',
        sourceLabel: 'গ্যালারি',
        albumId: p.albumId,
        thumbDataUrl: p.thumbDataUrl,
        caption: p.caption,
        dateLabel: '',
        uploaderName: p.uploadedByName,
        uploadedBy: p.uploadedBy,
        status: p.status,
        createdAtMs: p.createdAt?.toMillis() || 0,
      }));
  }, [albums, photos]);

  const getMemberAwards = useCallback(
    (memberId: string) => awards.filter((a) => a.recipientMemberId === memberId),
    [awards],
  );

  const isTournamentAwardAdded = useCallback(
    (tournamentId: string, awardKey: string) =>
      awards.some(
        (a) =>
          a.linkedTournamentId === tournamentId &&
          a.linkedTournamentAwardKey === awardKey,
      ),
    [awards],
  );

  const fetchPhotoFullUrl = useCallback(async (photoId: string): Promise<string> => {
    const snap = await getDoc(doc(db, 'galleryPhotoFulls', photoId));
    if (!snap.exists()) return '';
    return (snap.data() as GalleryPhotoFullRecord).imageDataUrl || '';
  }, []);

  const fetchLinkedMatchPhoto = useCallback(async (matchId: string): Promise<string | null> => {
    if (!matchId) return null;
    try {
      const snap = await getDoc(doc(db, 'sportsMatchPhotos', matchId));
      if (!snap.exists()) return null;
      const data = snap.data() as { dataUrl?: string };
      return data.dataUrl || null;
    } catch {
      return null;
    }
  }, []);

  const saveAlbum = useCallback(
    async (input: SaveAlbumInput): Promise<GalleryAlbumRecord> => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক অ্যালবাম তৈরি/সম্পাদনা করতে পারবেন।');
      }
      const ref = input.id
        ? doc(db, 'galleryAlbums', input.id)
        : doc(collection(db, 'galleryAlbums'));

      if (input.id) {
        await updateDoc(ref, {
          name: input.name.trim(),
          date: input.date.trim(),
          description: input.description.trim(),
          visibility: input.visibility,
          linkedType: input.linkedType,
          linkedId: input.linkedId,
          linkedTitle: input.linkedTitle,
          updatedAt: serverTimestamp(),
        });
        const existing = albums.find((a) => a.id === input.id);
        return {
          ...(existing as GalleryAlbumRecord),
          ...input,
          id: ref.id,
        };
      }

      const payload = {
        id: ref.id,
        name: input.name.trim(),
        date: input.date.trim(),
        description: input.description.trim(),
        visibility: input.visibility,
        linkedType: input.linkedType,
        linkedId: input.linkedId,
        linkedTitle: input.linkedTitle,
        coverPhotoId: '',
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const batch = writeBatch(db);
      batch.set(ref, payload);
      await batch.commit();
      return payload as unknown as GalleryAlbumRecord;
    },
    [albums, isManager, profile, uid],
  );

  const setAlbumCover = useCallback(
    async (albumId: string, coverPhotoId: string) => {
      if (!isManager) throw new Error('অনুমতি নেই।');
      await updateDoc(doc(db, 'galleryAlbums', albumId), {
        coverPhotoId,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager],
  );

  const uploadSingleGalleryPhoto = useCallback(
    async (
      album: GalleryAlbumRecord,
      file: File,
      caption: string,
    ): Promise<GalleryPhotoRecord> => {
      if (!uid || !profile) throw new Error('লগইন প্রয়োজন।');
      if (!isCommittee && album.visibility === AlbumVisibility.COMMITTEE) {
        throw new Error('শুধু কমিটির অ্যালবামে ছবি আপলোড করা যাবে না।');
      }

      const { thumbDataUrl, fullDataUrl } = await compressGalleryImagePair(file);
      const status = isCommittee
        ? GalleryPhotoStatus.APPROVED
        : GalleryPhotoStatus.PENDING;

      const photoRef = doc(collection(db, 'galleryPhotos'));
      const fullRef = doc(db, 'galleryPhotoFulls', photoRef.id);
      const batch = writeBatch(db);

      const photoPayload = {
        id: photoRef.id,
        albumId: album.id,
        albumVisibility: album.visibility,
        caption: caption.trim().slice(0, 200),
        thumbDataUrl,
        status,
        uploadedBy: uid,
        uploadedByName: profile.name,
        approvedBy: isCommittee ? uid : '',
        approvedByName: isCommittee ? profile.name : '',
        deletedBy: '',
        deletedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(photoRef, photoPayload);
      batch.set(fullRef, {
        id: photoRef.id,
        photoId: photoRef.id,
        albumId: album.id,
        albumVisibility: album.visibility,
        status,
        uploadedBy: uid,
        imageDataUrl: fullDataUrl,
      });

      if (isCommittee && !album.coverPhotoId) {
        batch.update(doc(db, 'galleryAlbums', album.id), {
          coverPhotoId: photoRef.id,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return photoPayload as unknown as GalleryPhotoRecord;
    },
    [isCommittee, profile, uid],
  );

  const updatePhotoCaption = useCallback(
    async (photo: GalleryPhotoRecord, caption: string) => {
      if (!isCommittee && photo.uploadedBy !== uid) {
        throw new Error('ক্যাপশন সম্পাদনার অনুমতি নেই।');
      }
      await updateDoc(doc(db, 'galleryPhotos', photo.id), {
        caption: caption.trim().slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    },
    [isCommittee, uid],
  );

  const approvePhoto = useCallback(
    async (photo: GalleryPhotoRecord) => {
      if (!isCommittee || !profile) {
        throw new Error('শুধু কমিটি ছবি অনুমোদন করতে পারবে।');
      }
      const batch = writeBatch(db);
      batch.update(doc(db, 'galleryPhotos', photo.id), {
        status: GalleryPhotoStatus.APPROVED,
        approvedBy: uid,
        approvedByName: profile.name,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'galleryPhotoFulls', photo.id), {
        status: GalleryPhotoStatus.APPROVED,
      });
      await batch.commit();
    },
    [isCommittee, profile, uid],
  );

  const movePhotoToTrash = useCallback(
    async (photo: GalleryPhotoRecord) => {
      if (!isCommittee && !(photo.uploadedBy === uid && photo.status === GalleryPhotoStatus.PENDING)) {
        throw new Error('এই ছবি মোছার অনুমতি নেই।');
      }
      if (!profile) return;
      const batch = writeBatch(db);
      batch.update(doc(db, 'galleryPhotos', photo.id), {
        status: GalleryPhotoStatus.TRASH,
        deletedBy: uid,
        deletedByName: profile.name,
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'galleryPhotoFulls', photo.id), {
        status: GalleryPhotoStatus.TRASH,
      });
      await batch.commit();
    },
    [isCommittee, profile, uid],
  );

  const restorePhotoFromTrash = useCallback(
    async (photo: GalleryPhotoRecord) => {
      if (!isCommittee) throw new Error('অনুমতি নেই।');
      const batch = writeBatch(db);
      batch.update(doc(db, 'galleryPhotos', photo.id), {
        status: GalleryPhotoStatus.APPROVED,
        deletedBy: '',
        deletedByName: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'galleryPhotoFulls', photo.id), {
        status: GalleryPhotoStatus.APPROVED,
      });
      await batch.commit();
    },
    [isCommittee],
  );

  const permanentlyDeleteTrashPhoto = useCallback(
    async (photo: GalleryPhotoRecord) => {
      if (!isCommittee || photo.status !== GalleryPhotoStatus.TRASH) {
        throw new Error('শুধু মুছে ফেলা তালিকা থেকে স্থায়ীভাবে মোছা যাবে।');
      }
      await deleteDoc(doc(db, 'galleryPhotoFulls', photo.id)).catch(() => {});
      await deleteDoc(doc(db, 'galleryPhotos', photo.id));
    },
    [isCommittee],
  );

  const saveHistoryEntry = useCallback(
    async (input: SaveHistoryInput) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক ইতিহাস যোগ/সম্পাদনা করতে পারবেন।');
      }
      const year = (input.date || '').slice(0, 4);
      if (input.id) {
        await updateDoc(doc(db, 'clubHistory', input.id), {
          date: input.date,
          year,
          title: input.title.trim(),
          details: input.details.trim(),
          photoDataUrl: input.photoDataUrl,
          galleryPhotoId: input.galleryPhotoId,
          updatedAt: serverTimestamp(),
        });
        return;
      }
      const ref = doc(collection(db, 'clubHistory'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        date: input.date,
        year,
        title: input.title.trim(),
        details: input.details.trim(),
        photoDataUrl: input.photoDataUrl,
        galleryPhotoId: input.galleryPhotoId,
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [isManager, profile, uid],
  );

  const saveAward = useCallback(
    async (input: SaveAwardInput) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক পুরস্কার যোগ/সম্পাদনা করতে পারবেন।');
      }
      if (input.linkedTournamentId && input.linkedTournamentAwardKey && !input.id) {
        if (isTournamentAwardAdded(input.linkedTournamentId, input.linkedTournamentAwardKey)) {
          throw new Error('এই পুরস্কারটি ইতিমধ্যেই পুরস্কার তালিকায় যুক্ত আছে।');
        }
      }
      if (input.id) {
        await updateDoc(doc(db, 'clubAwards', input.id), {
          title: input.title.trim(),
          recipientType: input.recipientType,
          recipientMemberId: input.recipientMemberId,
          recipientName: input.recipientName.trim(),
          awardedDate: input.awardedDate,
          sourceLabel: input.sourceLabel.trim(),
          photoDataUrl: input.photoDataUrl,
          note: input.note.trim(),
          updatedAt: serverTimestamp(),
        });
        return;
      }
      const ref = doc(collection(db, 'clubAwards'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        title: input.title.trim(),
        recipientType: input.recipientType,
        recipientMemberId: input.recipientMemberId,
        recipientName: input.recipientName.trim(),
        awardedDate: input.awardedDate,
        sourceLabel: input.sourceLabel.trim(),
        photoDataUrl: input.photoDataUrl,
        linkedTournamentId: input.linkedTournamentId || '',
        linkedTournamentAwardKey: input.linkedTournamentAwardKey || '',
        note: input.note.trim(),
        createdBy: uid,
        createdByName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    },
    [isManager, isTournamentAwardAdded, profile, uid],
  );

  const createLostFoundPost = useCallback(
    async (input: CreateLostFoundInput) => {
      if (!uid || !profile) throw new Error('লগইন প্রয়োজন।');
      const ref = doc(collection(db, 'lostFoundPosts'));
      const batch = writeBatch(db);
      let linkedNoticeId = '';

      if (input.publishNotice && isManager) {
        const nRef = doc(collection(db, 'notices'));
        linkedNoticeId = nRef.id;
        const kindLabel = input.kind === LostFoundKind.LOST ? 'হারিয়েছে' : 'পাওয়া গেছে';
        batch.set(nRef, {
          id: nRef.id,
          title: `${kindLabel}: ${input.itemName.trim()}`.slice(0, 160),
          body: `${input.description.trim()}\nস্থান ও সময়: ${input.whereWhen.trim()}\n\nবিস্তারিত দেখতে আরও → গ্যালারি ও ইতিহাস → হারানো-পাওয়া অংশে যান।`.slice(0, 3000),
          category: NoticeCategory.GENERAL,
          audience: AudienceScope.ALL,
          pinned: false,
          hasPhoto: false,
          expiryDate: '',
          status: NoticeStatus.ACTIVE,
          linkedMeetingId: '',
          deceasedName: '',
          janazaTime: '',
          janazaPlace: '',
          authorUid: uid,
          authorName: profile.name,
          authorRole: profile.role,
          editedBy: '',
          editedByName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(ref, {
        id: ref.id,
        kind: input.kind,
        itemName: input.itemName.trim(),
        description: input.description.trim(),
        photoDataUrl: input.photoDataUrl,
        whereWhen: input.whereWhen.trim(),
        contactPhone: input.contactPhone.trim(),
        status: LostFoundStatus.OPEN,
        resolveNote: '',
        linkedNoticeId,
        authorUid: uid,
        authorName: profile.name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    },
    [isManager, profile, uid],
  );

  const updateLostFoundStatus = useCallback(
    async (post: LostFoundPostRecord, nextStatus: LostFoundStatus, note: string) => {
      if (!isManager && post.authorUid !== uid) {
        throw new Error('অবস্থা পরিবর্তনের অনুমতি নেই।');
      }
      const updates: Record<string, unknown> = {
        status: nextStatus,
        resolveNote: note.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === LostFoundStatus.RESOLVED || nextStatus === LostFoundStatus.CLOSED) {
        updates.resolvedAt = serverTimestamp();
      }
      await updateDoc(doc(db, 'lostFoundPosts', post.id), updates);
    },
    [isManager, uid],
  );

  const submitComplaint = useCallback(
    async (input: SubmitComplaintInput) => {
      if (!uid || !profile) throw new Error('লগইন প্রয়োজন।');

      // Check 1-minute per-account anti-spam rate limit
      const rateRef = doc(db, 'complaintRateLimits', uid);
      const rateSnap = await getDoc(rateRef);
      if (rateSnap.exists()) {
        const lastAt = (rateSnap.data() as { lastAt?: Timestamp }).lastAt;
        if (lastAt && Date.now() - lastAt.toMillis() < 60000) {
          throw new Error('অনুগ্রহ করে ১ মিনিট পর আবার অভিযোগ জমা দিন।');
        }
      }

      const ref = doc(collection(db, 'complaints'));
      const batch = writeBatch(db);

      batch.set(ref, {
        id: ref.id,
        subject: input.subject.trim(),
        details: input.details.trim(),
        category: input.category,
        anonymous: input.anonymous,
        // Strictly NO real name/UID stored inside complaint doc when anonymous!
        authorUid: input.anonymous ? '' : uid,
        authorName: input.anonymous ? 'গোপন সদস্য' : profile.name,
        status: ComplaintStatus.NEW,
        committeeNote: '',
        replies: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.anonymous) {
        // Private ownership doc readable ONLY by the complainant — committee has no access!
        batch.set(doc(db, 'complaintOwners', ref.id), {
          id: ref.id,
          complaintId: ref.id,
          ownerUid: uid,
        });
      }

      if (rateSnap.exists()) {
        batch.update(rateRef, { lastAt: serverTimestamp() });
      } else {
        batch.set(rateRef, { uid, lastAt: serverTimestamp() });
      }

      await batch.commit();
    },
    [profile, uid],
  );

  const updateComplaintByCommittee = useCallback(
    async (
      complaint: ComplaintRecord,
      status: ComplaintStatus,
      committeeNote: string,
      replyText: string,
    ) => {
      if (!isManager || !profile) {
        throw new Error('শুধু সভাপতি বা সাধারণ সম্পাদক অভিযোগ পরিচালনা করতে পারবেন।');
      }
      if (status === ComplaintStatus.CLOSED && !committeeNote.trim()) {
        throw new Error('অভিযোগ বন্ধ করতে নোট/কারণ লেখা বাধ্যতামূলক।');
      }
      const nextReplies: ComplaintReplyItem[] = [...(complaint.replies || [])];
      if (replyText.trim()) {
        nextReplies.push({
          id: makeReplyId(),
          from: 'committee',
          authorLabel: profile.role === ClubRole.PRESIDENT ? 'সভাপতি' : 'সাধারণ সম্পাদক',
          text: replyText.trim(),
          createdAtIso: new Date().toISOString(),
        });
      }
      await updateDoc(doc(db, 'complaints', complaint.id), {
        status,
        committeeNote: committeeNote.trim().slice(0, 400),
        replies: nextReplies,
        updatedAt: serverTimestamp(),
      });
    },
    [isManager, profile],
  );

  const replyToComplaintAsMember = useCallback(
    async (complaint: ComplaintRecord, text: string) => {
      if (!text.trim() || !profile) return;
      const nextReplies: ComplaintReplyItem[] = [
        ...(complaint.replies || []),
        {
          id: makeReplyId(),
          from: 'member',
          authorLabel: complaint.anonymous ? 'গোপন সদস্য' : profile.name,
          text: text.trim(),
          createdAtIso: new Date().toISOString(),
        },
      ];
      await updateDoc(doc(db, 'complaints', complaint.id), {
        replies: nextReplies,
        updatedAt: serverTimestamp(),
      });
    },
    [profile],
  );

  const clubSummaryStats = useMemo(() => {
    const totalMembers = members.filter((m) => m.status === MemberStatus.ACTIVE).length;
    const matchesWon = matches.filter((m) => m.result?.outcome === MatchOutcome.WIN).length;
    const clubTokens = [clubProfile?.nameBn, clubProfile?.nameEn]
      .filter(Boolean)
      .map((s) => (s || '').trim().toLowerCase())
      .filter((s) => s.length >= 3);
    const tournamentsWon = tournaments.filter((t) => {
      const champ = (t.awards?.championName || '').trim().toLowerCase();
      if (!champ || clubTokens.length === 0) return false;
      return clubTokens.some((tok) => champ.includes(tok) || tok.includes(champ));
    }).length;
    const socialCount = activities.length;
    return {
      totalMembers,
      matchesWon,
      tournamentsWon,
      socialCount,
      awardsCount: awards.length,
    };
  }, [activities.length, awards.length, clubProfile?.nameBn, clubProfile?.nameEn, matches, members, tournaments]);

  const value = useMemo<GalleryContextValue>(
    () => ({
      albums,
      photos,
      historyEntries,
      awards,
      lostFoundPosts,
      complaints,
      loading,
      isManager,
      isCommittee,
      pendingPhotos,
      trashPhotos,
      recentHomePhotos,
      getAlbumPhotos,
      getAlbumPhotoCount,
      getAlbumCoverUrl,
      getMemberAwards,
      isTournamentAwardAdded,
      fetchPhotoFullUrl,
      fetchLinkedMatchPhoto,
      saveAlbum,
      setAlbumCover,
      uploadSingleGalleryPhoto,
      updatePhotoCaption,
      approvePhoto,
      movePhotoToTrash,
      restorePhotoFromTrash,
      permanentlyDeleteTrashPhoto,
      saveHistoryEntry,
      saveAward,
      createLostFoundPost,
      updateLostFoundStatus,
      submitComplaint,
      updateComplaintByCommittee,
      replyToComplaintAsMember,
      clubSummaryStats,
    }),
    [
      albums,
      approvePhoto,
      awards,
      clubSummaryStats,
      complaints,
      createLostFoundPost,
      fetchLinkedMatchPhoto,
      fetchPhotoFullUrl,
      getAlbumCoverUrl,
      getAlbumPhotoCount,
      getAlbumPhotos,
      getMemberAwards,
      historyEntries,
      isCommittee,
      isManager,
      isTournamentAwardAdded,
      loading,
      lostFoundPosts,
      movePhotoToTrash,
      pendingPhotos,
      permanentlyDeleteTrashPhoto,
      photos,
      recentHomePhotos,
      replyToComplaintAsMember,
      restorePhotoFromTrash,
      saveAlbum,
      saveAward,
      saveHistoryEntry,
      setAlbumCover,
      submitComplaint,
      trashPhotos,
      updateComplaintByCommittee,
      updateLostFoundStatus,
      updatePhotoCaption,
      uploadSingleGalleryPhoto,
    ],
  );

  return (
    <GalleryContext.Provider value={value}>{children}</GalleryContext.Provider>
  );
}

export function useGallery() {
  const ctx = useContext(GalleryContext);
  if (!ctx) {
    throw new Error('useGallery must be used within GalleryProvider');
  }
  return ctx;
}
