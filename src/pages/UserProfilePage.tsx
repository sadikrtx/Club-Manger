import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Cake,
  Camera,
  CheckCircle2,
  Droplet,
  History,
  IdCard,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Share2,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDateUnified } from '../lib/format';
import { BottomSheet } from '../components/BottomSheet';
import { LoginSecuritySection } from '../components/LoginSecuritySection';
import { MemberSocialLinksList } from '../components/MemberSocialIcons';
import { MemberSocialLinksFields } from '../components/MemberSocialLinksEditor';
import { markCleanLogout, useAuth } from '../context/AuthContext';
import { useOptionalMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { usePresence } from '../context/PresenceContext';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { db, handleFirestoreError } from '../lib/firebase';
import { getSaveErrorMessage, normalizeEmail } from '../lib/errors';
import { compressImageToDataUrl } from '../lib/image';
import { normalizeMobile } from '../lib/members';
import type { RoleChangeHistoryEntry } from '../lib/roleGovernance';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  resolveMemberSocialLinks,
  validateSocialLinksInput,
} from '../lib/socialLinks';
import {
  BLOOD_GROUPS,
  type BloodGroup,
  ClubRole,
  FIELD_LIMITS,
  type MemberSocialLinks,
  OperationType,
} from '../types/club';
import { BanglaDateInput } from '../components/BanglaDateInput';

interface UserProfilePageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function UserProfilePage({ onToast }: UserProfilePageProps) {
  const navigate = useNavigate();
  const { firebaseUser, profile, avatarUrl, logout } = useAuth();
  const { activeClubId } = usePlatform();
  const { showOnlineStatus, setShowOnlineStatus } = usePresence();
  const membersCtx = useOptionalMembers();
  const members = membersCtx?.members ?? [];
  const [myRoleHistory, setMyRoleHistory] = useState<RoleChangeHistoryEntry[]>([]);
  const [myPostCount, setMyPostCount] = useState(0);
  const [myCommentCount, setMyCommentCount] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [draftAvatarUrl, setDraftAvatarUrl] = useState<string | null>(null);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [imgBroken, setImgBroken] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [presenceBusy, setPresenceBusy] = useState(false);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [socialDraft, setSocialDraft] = useState<MemberSocialLinks>({});
  const [socialErrors, setSocialErrors] = useState<
    Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>>
  >({});
  const [socialSaving, setSocialSaving] = useState(false);

  const currentClubId = resolveEffectiveClubId(activeClubId);
  useEffect(() => {
    if (!firebaseUser?.uid || !currentClubId) {
      setMyRoleHistory([]);
      return;
    }
    const q = query(
      collection(db, 'roleChangeHistory'),
      where('clubId', '==', currentClubId),
      where('targetUid', '==', firebaseUser.uid),
      limit(30),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoleChangeHistoryEntry, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setMyRoleHistory(list);
      },
      () => setMyRoleHistory([]),
    );
  }, [firebaseUser?.uid, currentClubId]);

  useEffect(() => {
    if (!firebaseUser?.uid) {
      setMyPostCount(0);
      setMyCommentCount(0);
      return;
    }
    const uPosts = onSnapshot(
      query(collection(db, 'clubPosts'), where('authorUid', '==', firebaseUser.uid), limit(100)),
      (snap) => setMyPostCount(snap.size),
      () => setMyPostCount(0),
    );
    const uComments = onSnapshot(
      query(collection(db, 'clubPostComments'), where('authorUid', '==', firebaseUser.uid), limit(100)),
      (snap) => setMyCommentCount(snap.size),
      () => setMyCommentCount(0),
    );
    return () => {
      uPosts();
      uComments();
    };
  }, [firebaseUser?.uid]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  if (!profile || !firebaseUser) return null;

  const role = isClubRole(profile.role) ? profile.role : ClubRole.MEMBER;
  const roleMeta = ROLE_META[role];
  const RoleIcon = roleMeta.icon;
  const isPresident = role === ClubRole.PRESIDENT;
  const hasSavedPhoto = Boolean(profile.hasPhoto && avatarUrl && !imgBroken);
  const myEmail = normalizeEmail(profile.email || firebaseUser.email || '');
  const linkedMember = myEmail
    ? members.find((m) => normalizeEmail(m.email) === myEmail)
    : undefined;
  const linkedSocialItems = linkedMember
    ? resolveMemberSocialLinks(linkedMember.socialLinks, true)
    : [];

  const openSocialEditor = () => {
    if (!linkedMember) return;
    setSocialDraft({
      whatsapp: linkedMember.socialLinks?.whatsapp || '',
      showWhatsapp: linkedMember.socialLinks?.showWhatsapp !== false,
      facebook: linkedMember.socialLinks?.facebook || '',
      showFacebook: linkedMember.socialLinks?.showFacebook !== false,
      instagram: linkedMember.socialLinks?.instagram || '',
      showInstagram: linkedMember.socialLinks?.showInstagram !== false,
      other: linkedMember.socialLinks?.other || '',
      showOther: linkedMember.socialLinks?.showOther !== false,
    });
    setSocialErrors({});
    setSocialModalOpen(true);
  };

  const handleSaveSocialLinks = async () => {
    if (!linkedMember || !membersCtx) return;
    const errs = validateSocialLinksInput(socialDraft);
    setSocialErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSocialSaving(true);
    try {
      await membersCtx.updateMemberSocialLinks(linkedMember, socialDraft);
      setSocialModalOpen(false);
      onToast('success', 'সোশ্যাল ও যোগাযোগ লিংক সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSocialSaving(false);
    }
  };

  const handleLogoutClick = async () => {
    setLogoutBusy(true);
    markCleanLogout();
    navigate('/login', { replace: true });
    try {
      await logout();
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
      setLogoutBusy(false);
    }
  };

  const openEditor = () => {
    setName(profile.name || '');
    setPhone(profile.phone || '');
    setBloodGroup(profile.bloodGroup || '');
    setDateOfBirth(profile.dateOfBirth || linkedMember?.dateOfBirth || '');
    setAddress(profile.address || '');
    setDraftAvatarUrl(avatarUrl);
    setAvatarChanged(false);
    setAvatarRemoved(false);
    setFormError(null);
    setEditOpen(true);
  };

  const closeEditor = () => {
    if (saving || photoBusy) return;
    setEditOpen(false);
    setFormError(null);
  };

  const handleDraftPhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setPhotoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        FIELD_LIMITS.AVATAR_DATA_URL_MAX,
        280,
      );
      setDraftAvatarUrl(compressed);
      setAvatarChanged(true);
      setAvatarRemoved(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ছবিটি নির্বাচন করা যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleQuickPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        FIELD_LIMITS.AVATAR_DATA_URL_MAX,
        280,
      );
      const batch = writeBatch(db);
      batch.set(doc(db, 'userAvatars', firebaseUser.uid), {
        uid: firebaseUser.uid,
        dataUrl: compressed,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', firebaseUser.uid), {
        hasPhoto: true,
        photoUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setImgBroken(false);
      onToast('success', 'প্রোফাইল ছবি সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      if (err instanceof Error && !err.message.includes('permission')) {
        onToast('error', err.message);
      } else {
        onToast('error', getSaveErrorMessage(err));
        handleFirestoreError(err, OperationType.WRITE, `userAvatars/${firebaseUser.uid}`);
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    if (!cleanName) {
      setFormError('অনুগ্রহ করে আপনার নাম লিখুন।');
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      const finalHasPhoto = avatarRemoved
        ? false
        : avatarChanged
          ? Boolean(draftAvatarUrl)
          : Boolean(profile.hasPhoto);

      const cleanDob = dateOfBirth.trim();
      const userUpdate: Record<string, unknown> = {
        name: cleanName.slice(0, FIELD_LIMITS.NAME_MAX),
        phone: cleanPhone.slice(0, FIELD_LIMITS.PHONE_MAX),
        bloodGroup,
        dateOfBirth: cleanDob,
        address: cleanAddress.slice(0, FIELD_LIMITS.ADDRESS_MAX),
        hasPhoto: finalHasPhoto,
        updatedAt: serverTimestamp(),
      };

      if (avatarChanged && draftAvatarUrl) {
        batch.set(doc(db, 'userAvatars', firebaseUser.uid), {
          uid: firebaseUser.uid,
          dataUrl: draftAvatarUrl,
          updatedAt: serverTimestamp(),
        });
        userUpdate.photoUpdatedAt = serverTimestamp();
      } else if (avatarRemoved && profile.hasPhoto) {
        batch.delete(doc(db, 'userAvatars', firebaseUser.uid));
        userUpdate.photoUpdatedAt = serverTimestamp();
      }

      batch.update(doc(db, 'users', firebaseUser.uid), userUpdate);
      const mobileNorm = normalizeMobile(cleanPhone);
      if (/^01[3-9]\d{8}$/.test(mobileNorm) && firebaseUser.email) {
        batch.set(
          doc(db, 'phoneLoginIndex', mobileNorm),
          {
            mobileNorm,
            uid: firebaseUser.uid,
            email: firebaseUser.email.toLowerCase(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
      // Sync DOB & blood group to linked member record so Birthdays & Donor directory stay updated
      if (linkedMember) {
        batch.update(doc(db, 'members', linkedMember.id), {
          dateOfBirth: cleanDob,
          bloodGroup: bloodGroup || 'unknown',
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setImgBroken(false);
      setEditOpen(false);
      onToast('success', 'আপনার প্রোফাইল সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      setFormError(getSaveErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      } catch {
        // Logged with structured JSON while keeping sheet open
      }
    } finally {
      setSaving(false);
    }
  };

  const initialChar = (profile.name || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[340px_1fr] lg:items-start lg:gap-5 lg:space-y-0">
      {/* Profile Header Card */}
      <section className="glass-surface rounded-[24px] p-6 text-center lg:sticky lg:top-20">
        <div className="flex flex-col items-center">
          <div className="h-24 w-24 overflow-hidden rounded-full border-3 border-white bg-gradient-to-br from-[#065F46] to-[#059669] shadow-md">
            {hasSavedPhoto && avatarUrl ? (
              <img
                src={avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                onError={() => setImgBroken(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-white">
                {initialChar}
              </div>
            )}
          </div>

          <h1 className="mt-4 break-words text-2xl font-bold text-[#10231C]">
            {profile.name}
          </h1>

          <div
            className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${roleMeta.badgeBg} ${roleMeta.badgeText}`}
          >
            <RoleIcon className="h-4 w-4 shrink-0" />
            <span>{roleMeta.label}</span>
          </div>
          {!isPresident && (
            <p className="mt-1 text-xs text-[#47635A]">
              ভূমিকা শুধু সভাপতি পরিবর্তন করতে পারবেন
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <input
              ref={quickPhotoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleQuickPhotoUpload}
            />
            <button
              type="button"
              onClick={() => quickPhotoInputRef.current?.click()}
              disabled={photoBusy}
              className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#065F46]/15 bg-white px-4 text-sm font-semibold text-[#065F46] shadow-sm hover:bg-emerald-50 disabled:opacity-60"
            >
              <Camera className="h-4 w-4 shrink-0" />
              <span>
                {photoBusy
                  ? 'ছবি সংরক্ষণ হচ্ছে…'
                  : hasSavedPhoto
                    ? 'ছবি পরিবর্তন করুন'
                    : 'ছবি আপলোড করুন'}
              </span>
            </button>
            <button
              type="button"
              onClick={openEditor}
              className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Pencil className="h-4 w-4 shrink-0" />
              <span>তথ্য সম্পাদনা</span>
            </button>
          </div>

          {hasSavedPhoto && (
            <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#065F46]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>প্রোফাইল ছবি আপলোড করা আছে</span>
            </p>
          )}
        </div>
      </section>

      {/* Info & Actions Column */}
      <div className="space-y-4">
      {(!profile.dateOfBirth && !linkedMember?.dateOfBirth) || !profile.bloodGroup ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-emerald-200 bg-emerald-50/90 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#065F46]">প্রোফাইল সম্পূর্ণ করুন</p>
            <p className="mt-0.5 text-xs text-[#47635A]">
              {!profile.dateOfBirth && !linkedMember?.dateOfBirth && !profile.bloodGroup
                ? 'জন্মতারিখ ও রক্তের গ্রুপ যুক্ত করলে জন্মদিন তালিকা ও রক্তদান ডিরেক্টরিতে আপনার তথ্য দেখা যাবে।'
                : !profile.dateOfBirth && !linkedMember?.dateOfBirth
                  ? 'জন্মতারিখ যুক্ত করলে ক্লাবের জন্মদিন তালিকায় আপনার শুভেচ্ছা দেখা যাবে।'
                  : 'রক্তের গ্রুপ যুক্ত করলে জরুরি প্রয়োজনে রক্তদান ডিরেক্টরিতে সাহায্য পাওয়া যাবে।'}
            </p>
          </div>
          <button
            type="button"
            onClick={openEditor}
            className="tap-scale min-h-[48px] shrink-0 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            যুক্ত করুন
          </button>
        </section>
      ) : null}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <article className="list-card rounded-[22px] p-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <UserIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">নাম</h2>
              <p className="mt-0.5 break-words text-base font-semibold text-[#10231C]">
                {profile.name}
              </p>
            </div>
          </div>
        </article>

        <article className="list-card rounded-[22px] p-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Phone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">মোবাইল</h2>
              <p className="mt-0.5 break-words text-base font-semibold text-[#10231C]">
                {profile.phone ? profile.phone : 'এখনো যুক্ত করা হয়নি'}
              </p>
            </div>
          </div>
        </article>

        <article className="list-card rounded-[22px] p-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Mail className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">ইমেইল</h2>
              <p className="mt-0.5 break-all text-base font-semibold text-[#10231C]">
                {profile.email}
              </p>
            </div>
          </div>
        </article>

        <article className="list-card rounded-[22px] p-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <Droplet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">রক্তের গ্রুপ</h2>
              <p className="mt-0.5 text-base font-semibold text-[#10231C]">
                {profile.bloodGroup ? profile.bloodGroup : 'জানা নেই'}
              </p>
            </div>
          </div>
        </article>

        <article className="list-card rounded-[22px] p-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <Cake className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">জন্মতারিখ</h2>
              <p className="mt-0.5 text-base font-semibold tabular-nums text-[#10231C]">
                {profile.dateOfBirth || linkedMember?.dateOfBirth
                  ? formatDateUnified(profile.dateOfBirth || linkedMember?.dateOfBirth || '')
                  : 'এখনো যুক্ত করা হয়নি'}
              </p>
            </div>
          </div>
        </article>

        <article className="list-card rounded-[22px] p-4 sm:col-span-2">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">ঠিকানা</h2>
              <p className="mt-0.5 break-words text-base font-semibold leading-snug text-[#10231C]">
                {profile.address ? profile.address : 'এখনো যুক্ত করা হয়নি'}
              </p>
            </div>
          </div>
        </article>

        <article className="list-card rounded-[22px] p-4 sm:col-span-2">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <IdCard className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">সদস্য নম্বর</h2>
              <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C]">
                {linkedMember ? linkedMember.memberNumber : 'এখনো যুক্ত হয়নি'}
              </p>
            </div>
          </div>
        </article>
      </section>

      {/* Social & Contact Links */}
      {linkedMember && (
        <section className="list-card rounded-[24px] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
                <Share2 className="h-5 w-5" />
              </div>
              <h2 className="truncate text-base font-bold text-[#10231C]">সোশ্যাল ও যোগাযোগ লিংক</h2>
            </div>
            <button
              type="button"
              onClick={openSocialEditor}
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{linkedSocialItems.length > 0 ? 'সম্পাদনা / লুকান' : 'লিংক যোগ করুন'}</span>
            </button>
          </div>
          {linkedSocialItems.length > 0 ? (
            <MemberSocialLinksList socialLinks={linkedMember.socialLinks} includeHidden />
          ) : null}
        </section>
      )}

      {/* My Role History */}
      <section className="list-card rounded-[24px] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">আমার পদবির ইতিহাস</h2>
              <p className="text-xs text-[#47635A]">আপনার পদবি পরিবর্তন, ভারপ্রাপ্ত মেয়াদ ও কারণ।</p>
            </div>
          </div>
          <Link to="/committee-history" className="text-xs font-semibold text-[#059669] hover:underline">
            কমিটির ইতিহাস
          </Link>
        </div>

        {myRoleHistory.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#10231C]/15 bg-[#F7FAF8] px-4 py-4 text-center text-xs text-[#47635A]">
            এখনো কোনো পদবি পরিবর্তনের রেকর্ড নেই। বর্তমান পদবি: <strong>{roleMeta.label}</strong>।
          </p>
        ) : (
          <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 bg-white/80">
            {myRoleHistory.map((item) => {
              const fromLabel = ROLE_META[item.fromRole]?.label || item.fromRole;
              const toLabel = ROLE_META[item.toRole]?.label || item.toRole;
              return (
                <div key={item.id} className="space-y-1 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[#10231C]">
                      {fromLabel} → <span className="text-[#065F46]">{toLabel}</span>
                      {item.isActing && (
                        <span className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          ভারপ্রাপ্ত{item.actingUntil ? ` (${item.actingUntil})` : ''}
                        </span>
                      )}
                    </p>
                    {item.noticeId && (
                      <Link to={`/notices/${item.noticeId}`} className="font-semibold text-[#059669] hover:underline">
                        নোটিশ দেখুন
                      </Link>
                    )}
                  </div>
                  <p className="text-[#47635A]">কারণ: {item.reason}</p>
                  {(item.termStart || item.termEnd) && (
                    <p className="text-[11px] text-[#5B7068]">
                      মেয়াদ: {item.termStart || '—'} → {item.termEnd || 'চলমান'}
                    </p>
                  )}
                  <p className="text-[11px] text-[#5B7068]">ঘোষণাকারী: {item.changedByName}</p>
                </div>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 border-t border-[#10231C]/8 pt-3">
          <div className="rounded-2xl bg-[#F7FAF8] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#47635A]">আমার প্রকাশিত পোস্ট (রিড-অনলি)</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{myPostCount}</p>
          </div>
          <div className="rounded-2xl bg-[#F7FAF8] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-[#47635A]">আমার মন্তব্য (রিড-অনলি)</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{myCommentCount}</p>
          </div>
        </div>
      </section>

      {/* Login & Security (linking, password, Gmail transfer, verification) */}
      <LoginSecuritySection onToast={onToast} />

      {/* Online Status Privacy Toggle */}
      <section className="list-card flex items-center justify-between gap-4 rounded-[22px] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              showOnlineStatus ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
            aria-hidden="true"
          />
          <span className="text-sm font-bold text-[#10231C]">অনলাইন অবস্থা দেখান</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showOnlineStatus}
          aria-label="অনলাইন অবস্থা দেখান"
          disabled={presenceBusy}
          onClick={() => {
            setPresenceBusy(true);
            void setShowOnlineStatus(!showOnlineStatus)
              .then(() => {
                onToast(
                  'success',
                  !showOnlineStatus ? 'অনলাইন অবস্থা এখন দেখা যাবে।' : 'অনলাইন অবস্থা লুকানো হয়েছে।',
                );
              })
              .catch(() => onToast('error', 'পরিবর্তন সংরক্ষণ করা যায়নি।'))
              .finally(() => setPresenceBusy(false));
          }}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
            showOnlineStatus ? 'bg-[#059669]' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
              showOnlineStatus ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
      </section>

      {/* Logout */}
      <section>
        <button
          type="button"
          disabled={logoutBusy}
          onClick={() => void handleLogoutClick()}
          className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>{logoutBusy ? 'লগআউট হচ্ছে…' : 'লগআউট'}</span>
        </button>
      </section>
      </div>

      {/* Edit Own Profile Bottom Sheet */}
      <BottomSheet
        open={editOpen}
        size="lg"
        onClose={closeEditor}
        title="প্রোফাইল সম্পাদনা"
        subtitle="আপনার ব্যক্তিগত তথ্য হালনাগাদ করুন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={closeEditor}
              disabled={saving || photoBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] hover:text-[#10231C] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="profile-edit-form"
              disabled={saving || photoBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white shadow-sm hover:bg-[#065F46] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="profile-edit-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {formError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {formError}
            </div>
          )}

          {/* Photo upload row */}
          <div className="flex items-center gap-4 rounded-2xl border border-[#065F46]/12 bg-white/85 p-3.5">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-white bg-gradient-to-br from-[#065F46] to-[#059669] shadow-sm">
              {!avatarRemoved && draftAvatarUrl ? (
                <img
                  src={draftAvatarUrl}
                  alt={name || profile.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg font-bold text-white">
                  {initialChar}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#10231C]">
                {!avatarRemoved && draftAvatarUrl
                  ? 'ছবি আপলোড করা আছে'
                  : 'প্রোফাইল ছবি'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleDraftPhotoPick}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={photoBusy || saving}
                  className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-200"
                >
                  <Camera className="h-4 w-4" />
                  <span>
                    {photoBusy
                      ? 'প্রক্রিয়া হচ্ছে…'
                      : !avatarRemoved && draftAvatarUrl
                        ? 'পরিবর্তন করুন'
                        : 'ছবি বেছে নিন'}
                  </span>
                </button>
                {!avatarRemoved && draftAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftAvatarUrl(null);
                      setAvatarRemoved(true);
                      setAvatarChanged(false);
                    }}
                    disabled={photoBusy || saving}
                    className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>মুছুন</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0">
            <div>
              <label htmlFor="profile-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                নাম
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={FIELD_LIMITS.NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: মো. রাহিম উদ্দিন"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="profile-phone" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                মোবাইল
              </label>
              <input
                id="profile-phone"
                type="tel"
                inputMode="tel"
                maxLength={FIELD_LIMITS.PHONE_MAX}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="যেমন: 01712-345678"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="profile-blood" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                রক্তের গ্রুপ
              </label>
              <select
                id="profile-blood"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              >
                <option value="">জানা নেই</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-dob" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                জন্মতারিখ
              </label>
              <BanglaDateInput
                id="profile-dob"
                value={dateOfBirth}
                onChange={(val) => setDateOfBirth(val)}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base tabular-nums text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="profile-address" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ঠিকানা
              </label>
              <input
                id="profile-address"
                type="text"
                maxLength={FIELD_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="যেমন: গ্রাম, ডাকঘর, উপজেলা, জেলা"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল (লগইন ও নিরাপত্তা থেকে স্থানান্তর করুন)
            </label>
            <input
              type="email"
              value={profile.email}
              readOnly
              className="min-h-[50px] w-full rounded-2xl border border-[#10231C]/10 bg-[#10231C]/5 px-4 text-base text-[#47635A]"
            />
          </div>
        </form>
      </BottomSheet>

      {linkedMember && (
        <BottomSheet
          open={socialModalOpen}
          onClose={() => {
            if (!socialSaving) setSocialModalOpen(false);
          }}
          title="সোশ্যাল ও যোগাযোগ লিংক"
          footer={
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={socialSaving}
                onClick={() => setSocialModalOpen(false)}
                className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A]"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={socialSaving}
                onClick={() => void handleSaveSocialLinks()}
                className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
              >
                {socialSaving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          }
        >
          <MemberSocialLinksFields
            value={socialDraft}
            onChange={(next) => {
              setSocialDraft(next);
              setSocialErrors({});
            }}
            errors={socialErrors}
            disabled={socialSaving}
          />
        </BottomSheet>
      )}
    </div>
  );
}
