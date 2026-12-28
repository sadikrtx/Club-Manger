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
  Droplet,
  History,
  LogOut,
  MapPin,
  Pencil,
  Phone,
  Share2,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatDateUnified } from '../lib/format';
import { BottomSheet } from '../components/BottomSheet';
import { LoginSecuritySection } from '../components/LoginSecuritySection';
import { MemberSocialLinksList } from '../components/MemberSocialIcons';
import { MemberSocialLinksFields } from '../components/MemberSocialLinksEditor';
import { markCleanLogout, useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useOptionalMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { usePresence } from '../context/PresenceContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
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
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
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
    if (isDemo && demoRichData) {
      const uid = firebaseUser?.uid || '';
      const emailLower = normalizeEmail(profile?.email || '');
      const list = demoRichData.roleChangeHistory.filter(
        (h) => h.targetUid === uid || (emailLower && normalizeEmail(h.targetEmail || '') === emailLower),
      );
      setMyRoleHistory(list);
      return;
    }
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
  }, [firebaseUser?.uid, currentClubId, isDemo, demoRichData, profile?.email]);

  useEffect(() => {
    if (isDemo && demoRichData) {
      const uid = firebaseUser?.uid || '';
      const pName = (profile?.name || '').trim();
      setMyPostCount(
        demoRichData.feedPosts.filter((p) => p.authorUid === uid || (pName && p.authorName === pName)).length,
      );
      setMyCommentCount(
        demoRichData.feedCommentsList.filter((c) => c.authorUid === uid || (pName && c.authorName === pName)).length,
      );
      return;
    }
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
  }, [firebaseUser?.uid, isDemo, demoRichData, profile?.name]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  if (!profile || !firebaseUser) return null;

  const role = isClubRole(profile.role) ? profile.role : ClubRole.MEMBER;
  const roleMeta = ROLE_META[role];
  const RoleIcon = roleMeta.icon;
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
    if (isDemo) {
      triggerReadOnly();
      return;
    }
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
    if (isDemo) {
      triggerReadOnly();
      return;
    }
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

  const dobValue = profile.dateOfBirth || linkedMember?.dateOfBirth || '';
  const filledRows: Array<{ key: string; label: string; value: string; icon: typeof Phone }> = [];
  if (profile.phone) filledRows.push({ key: 'phone', label: 'মোবাইল', value: profile.phone, icon: Phone });
  if (profile.bloodGroup) filledRows.push({ key: 'blood', label: 'রক্তের গ্রুপ', value: profile.bloodGroup, icon: Droplet });
  if (dobValue) filledRows.push({ key: 'dob', label: 'জন্মতারিখ', value: formatDateUnified(dobValue), icon: Cake });
  if (profile.address) filledRows.push({ key: 'address', label: 'ঠিকানা', value: profile.address, icon: MapPin });

  const missingLabels: string[] = [];
  if (!profile.phone) missingLabels.push('মোবাইল');
  if (!profile.bloodGroup) missingLabels.push('রক্তের গ্রুপ');
  if (!dobValue) missingLabels.push('জন্মতারিখ');
  if (!profile.address) missingLabels.push('ঠিকানা');

  const needsAmberWarning = !dobValue || !profile.bloodGroup;

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[320px_1fr] lg:items-start lg:gap-5 lg:space-y-0">
      {/* Compact Identity Card */}
      <section className="rounded-2xl border border-[#10231C]/10 bg-white p-5 lg:sticky lg:top-20">
        <div className="flex items-center gap-4 lg:flex-col lg:text-center">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-[#064E3B] lg:h-20 lg:w-20">
            {hasSavedPhoto && avatarUrl ? (
              <img
                src={avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                onError={() => setImgBroken(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-[#E8C97A]">
                {initialChar}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 lg:w-full">
            <h1 className="truncate text-lg font-bold text-[#10231C] lg:text-xl">
              {profile.name}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-[#064E3B] lg:justify-center">
              <RoleIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{roleMeta.label}</span>
              {linkedMember?.memberNumber && (
                <>
                  <span aria-hidden="true" className="text-[#47635A]/60">·</span>
                  <span className="tabular-nums text-[#47635A]">{linkedMember.memberNumber}</span>
                </>
              )}
            </p>
            {profile.email && (
              <p className="mt-0.5 truncate text-xs text-[#47635A]">{profile.email}</p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 lg:justify-center">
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
            className="tap-scale inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] disabled:opacity-60"
          >
            <Camera className="h-3.5 w-3.5 shrink-0 text-[#064E3B]" />
            <span>{photoBusy ? 'সংরক্ষণ হচ্ছে…' : hasSavedPhoto ? 'ছবি পরিবর্তন' : 'ছবি আপলোড'}</span>
          </button>
          <button
            type="button"
            onClick={openEditor}
            className="tap-scale inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#064E3B] px-3.5 text-xs font-semibold text-white hover:bg-[#053D2E]"
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span>সম্পাদনা</span>
          </button>
        </div>
      </section>

      {/* Main Details & Settings Column */}
      <div className="space-y-4">
        {needsAmberWarning && (
          <section className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="min-w-0 text-xs font-semibold text-amber-900">
              অসম্পূর্ণ:{' '}
              {[!dobValue && 'জন্মতারিখ', !profile.bloodGroup && 'রক্তের গ্রুপ']
                .filter(Boolean)
                .join(' ও ')}
            </p>
            <button
              type="button"
              onClick={openEditor}
              className="tap-scale min-h-[34px] shrink-0 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
            >
              যুক্ত করুন
            </button>
          </section>
        )}

        {/* Personal Details — populated rows only; empty collapsed */}
        <section className="divide-y divide-[#10231C]/8 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
          <div className="flex items-center justify-between px-4 py-3">
            <h2 className="text-sm font-bold text-[#10231C]">ব্যক্তিগত তথ্য</h2>
            <button
              type="button"
              onClick={openEditor}
              className="text-xs font-semibold text-[#064E3B] hover:underline"
            >
              সম্পাদনা
            </button>
          </div>

          {filledRows.map((row) => {
            const Icon = row.icon;
            return (
              <div key={row.key} className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3F6F5] text-[#064E3B]">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="w-24 shrink-0 text-xs font-medium text-[#47635A]">
                  {row.label}
                </span>
                <span className="min-w-0 flex-1 break-words text-sm font-semibold tabular-nums text-[#10231C]">
                  {row.value}
                </span>
              </div>
            );
          })}

          {missingLabels.length > 0 && (
            <div className="flex items-center justify-between gap-2 bg-[#F8FAF9] px-4 py-2.5 text-xs">
              <span className="truncate text-[#47635A]">
                যোগ করা হয়নি: {missingLabels.join(', ')}
              </span>
              <button
                type="button"
                onClick={openEditor}
                className="shrink-0 font-semibold text-[#064E3B] hover:underline"
              >
                যোগ করুন
              </button>
            </div>
          )}
        </section>

        {/* Social & Contact Links */}
        {linkedMember && (
          <section className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Share2 className="h-4 w-4 shrink-0 text-[#064E3B]" />
                <h2 className="truncate text-sm font-bold text-[#10231C]">সোশ্যাল ও যোগাযোগ লিংক</h2>
              </div>
              <button
                type="button"
                onClick={openSocialEditor}
                className="tap-scale inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#064E3B] hover:bg-[#F3F6F5]"
              >
                <Pencil className="h-3 w-3" />
                <span>{linkedSocialItems.length > 0 ? 'সম্পাদনা' : 'যোগ করুন'}</span>
              </button>
            </div>
            {linkedSocialItems.length > 0 && (
              <MemberSocialLinksList socialLinks={linkedMember.socialLinks} includeHidden />
            )}
          </section>
        )}

        {/* My Role History */}
        <section className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-white p-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 pb-2.5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-[#064E3B]" />
              <h2 className="text-sm font-bold text-[#10231C]">আমার পদবির ইতিহাস</h2>
            </div>
            <Link to="/committee-history" className="text-xs font-semibold text-[#064E3B] hover:underline">
              কমিটির ইতিহাস
            </Link>
          </div>

          {myRoleHistory.length === 0 ? (
            <p className="text-xs text-[#47635A]">
              বর্তমান পদবি: <strong className="text-[#10231C]">{roleMeta.label}</strong>
            </p>
          ) : (
            <div className="divide-y divide-[#10231C]/8">
              {myRoleHistory.map((item) => {
                const fromLabel = ROLE_META[item.fromRole]?.label || item.fromRole;
                const toLabel = ROLE_META[item.toRole]?.label || item.toRole;
                return (
                  <div key={item.id} className="space-y-0.5 py-2.5 text-xs first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[#10231C]">
                        {fromLabel} → <span className="text-[#064E3B]">{toLabel}</span>
                        {item.isActing && (
                          <span className="ml-1.5 text-[11px] font-semibold text-amber-800">
                            · ভারপ্রাপ্ত{item.actingUntil ? ` (${item.actingUntil})` : ''}
                          </span>
                        )}
                      </p>
                      {item.noticeId && (
                        <Link to={`/notices/${item.noticeId}`} className="font-semibold text-[#064E3B] hover:underline">
                          নোটিশ
                        </Link>
                      )}
                    </div>
                    <p className="text-[#47635A]">{item.reason}</p>
                    <p className="text-[11px] text-[#5B7068]">
                      {[
                        item.termStart || item.termEnd ? `${item.termStart || '—'} → ${item.termEnd || 'চলমান'}` : '',
                        item.changedByName,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 divide-x divide-[#10231C]/8 border-t border-[#10231C]/8 pt-3 text-center">
            <div>
              <p className="text-[11px] font-medium text-[#47635A]">পোস্ট</p>
              <p className="text-base font-bold tabular-nums text-[#10231C]">{myPostCount}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#47635A]">মন্তব্য</p>
              <p className="text-base font-bold tabular-nums text-[#10231C]">{myCommentCount}</p>
            </div>
          </div>
        </section>

        {/* Login & Security */}
        <LoginSecuritySection onToast={onToast} />

        {/* Organized Settings Rows (Online status + Logout) */}
        <section className="divide-y divide-[#10231C]/8 overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  showOnlineStatus ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
                aria-hidden="true"
              />
              <span className="text-sm font-semibold text-[#10231C]">অনলাইন অবস্থা দেখান</span>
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
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                showOnlineStatus ? 'bg-[#064E3B]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  showOnlineStatus ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-sm font-semibold text-[#10231C]">সেশন</span>
            <button
              type="button"
              disabled={logoutBusy}
              onClick={() => void handleLogoutClick()}
              className="tap-scale inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#10231C]/15 bg-white px-3.5 text-xs font-semibold text-rose-700 hover:border-rose-200 hover:bg-rose-50 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>{logoutBusy ? 'লগআউট হচ্ছে…' : 'লগআউট'}</span>
            </button>
          </div>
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
