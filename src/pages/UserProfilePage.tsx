import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  Droplet,
  IdCard,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { db, handleFirestoreError } from '../lib/firebase';
import { getSaveErrorMessage, normalizeEmail } from '../lib/errors';
import { compressImageToDataUrl } from '../lib/image';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  BLOOD_GROUPS,
  type BloodGroup,
  ClubRole,
  FIELD_LIMITS,
  OperationType,
} from '../types/club';

interface UserProfilePageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function UserProfilePage({ onToast }: UserProfilePageProps) {
  const { firebaseUser, profile, avatarUrl, changePassword, logout } = useAuth();
  const { members } = useMembers();
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('');
  const [address, setAddress] = useState('');
  const [draftAvatarUrl, setDraftAvatarUrl] = useState<string | null>(null);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);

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
  const hasPasswordProvider = firebaseUser.providerData.some((p) => p.providerId === 'password');

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    if (!hasPasswordProvider) {
      setPwErr('এই অ্যাকাউন্টটি Google দিয়ে খোলা হয়েছে, তাই এখান থেকে পাসওয়ার্ড পরিবর্তন করা যাবে না।');
      return;
    }
    if (!curPw) {
      setPwErr('বর্তমান পাসওয়ার্ড লিখুন।');
      return;
    }
    if (newPw.length < 6) {
      setPwErr('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr('নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।');
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(curPw, newPw);
      setPwOpen(false);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      onToast('success', 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogoutClick = async () => {
    setLogoutBusy(true);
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

      const userUpdate: Record<string, unknown> = {
        name: cleanName.slice(0, FIELD_LIMITS.NAME_MAX),
        phone: cleanPhone.slice(0, FIELD_LIMITS.PHONE_MAX),
        bloodGroup,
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
    <div className="space-y-5">
      {/* Profile Header Card */}
      <section className="glass-surface rounded-[24px] p-6 text-center">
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

      {/* Info List */}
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
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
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
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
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
                {profile.bloodGroup ? profile.bloodGroup : 'এখনো যুক্ত করা হয়নি'}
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

      {/* Account Actions */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setPwErr(null);
            setCurPw('');
            setNewPw('');
            setConfirmPw('');
            setPwOpen(true);
          }}
          className="list-card tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-[#065F46] hover:bg-emerald-50"
        >
          <KeyRound className="h-4 w-4 shrink-0" />
          <span>পাসওয়ার্ড পরিবর্তন</span>
        </button>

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

      {/* Edit Own Profile Bottom Sheet */}
      <BottomSheet
        open={editOpen}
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
              <option value="">নির্বাচন করুন</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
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

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইমেইল (পরিবর্তনযোগ্য নয়)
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

      {/* Change Password Bottom Sheet */}
      <BottomSheet
        open={pwOpen}
        onClose={() => {
          if (!pwBusy) setPwOpen(false);
        }}
        title="পাসওয়ার্ড পরিবর্তন"
        subtitle="নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড দিয়ে নতুন পাসওয়ার্ড সেট করুন।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={pwBusy}
              onClick={() => setPwOpen(false)}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="password-change-form"
              disabled={pwBusy || !hasPasswordProvider}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              {pwBusy ? 'পরিবর্তন হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="password-change-form" onSubmit={handlePasswordChange} className="space-y-4" noValidate>
          {!hasPasswordProvider && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
              এই অ্যাকাউন্টটি Google দিয়ে লগইন করা হয়েছে। পাসওয়ার্ড পরিবর্তন করতে আপনার Google অ্যাকাউন্ট সেটিংস ব্যবহার করুন।
            </div>
          )}
          {pwErr && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              {pwErr}
            </div>
          )}
          <div>
            <label htmlFor="cur-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              বর্তমান পাসওয়ার্ড
            </label>
            <input
              id="cur-pw"
              type="password"
              disabled={!hasPasswordProvider}
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] disabled:bg-slate-100"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নতুন পাসওয়ার্ড
            </label>
            <input
              id="new-pw"
              type="password"
              disabled={!hasPasswordProvider}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="কমপক্ষে ৬ অক্ষর"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] disabled:bg-slate-100"
            />
          </div>
          <div>
            <label htmlFor="confirm-pw" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              নতুন পাসওয়ার্ড নিশ্চিত করুন
            </label>
            <input
              id="confirm-pw"
              type="password"
              disabled={!hasPasswordProvider}
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] disabled:bg-slate-100"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
