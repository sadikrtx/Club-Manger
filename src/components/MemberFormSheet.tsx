import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Camera, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { MemberAvatar } from './MemberAvatar';
import { useMembers } from '../context/MembersContext';
import { getSaveErrorMessage, isValidEmail } from '../lib/errors';
import { compressImageToDataUrl } from '../lib/image';
import { getTodayIso, isValidBdMobile } from '../lib/members';
import { ROLE_META, ROLE_ORDER } from '../lib/roles';
import {
  ClubRole,
  MEMBER_BLOOD_GROUPS,
  MEMBER_FIELD_LIMITS,
  type MemberBloodGroup,
  type MemberFormInput,
  type MemberRecord,
  type MemberSocialLinks,
} from '../types/club';
import { BanglaDateInput } from './BanglaDateInput';
import { MemberSocialLinksFields } from './MemberSocialLinksEditor';
import { validateSocialLinksInput } from '../lib/socialLinks';

interface MemberFormSheetProps {
  open: boolean;
  onClose: () => void;
  editingMember?: MemberRecord | null;
  defaultRole?: ClubRole;
  initialPhotoUrl?: string | null;
  initialNote?: string;
  onSaved: (message: string, savedMemberId?: string, createdMember?: { name: string; mobile: string; memberNumber: string }) => void;
}

export function MemberFormSheet({
  open,
  onClose,
  editingMember = null,
  defaultRole,
  initialPhotoUrl = null,
  initialNote = '',
  onSaved,
}: MemberFormSheetProps) {
  const { members, createMember, updateMember, findDuplicateByMobile, findDuplicateByEmail } = useMembers();
  const existingPresident = members.find(
    (m) =>
      m.status === 'active' &&
      m.role === ClubRole.PRESIDENT &&
      m.id !== editingMember?.id,
  );

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState<MemberBloodGroup>('unknown');
  const [address, setAddress] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [joinedDate, setJoinedDate] = useState(getTodayIso());
  const [role, setRole] = useState<ClubRole>(ClubRole.MEMBER);
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [duplicateMatch, setDuplicateMatch] = useState<MemberRecord | null>(null);
  const [socialLinks, setSocialLinks] = useState<MemberSocialLinks>({
    whatsapp: '',
    showWhatsapp: true,
    facebook: '',
    showFacebook: true,
    instagram: '',
    showInstagram: true,
    other: '',
    showOther: true,
  });
  const [socialErrors, setSocialErrors] = useState<
    Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>>
  >({});

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (editingMember) {
      setName(editingMember.name || '');
      setMobile(editingMember.mobile || '');
      setEmail(editingMember.email || '');
      setBloodGroup(editingMember.bloodGroup || 'unknown');
      setAddress(editingMember.address || '');
      setDateOfBirth(editingMember.dateOfBirth || '');
      setJoinedDate(editingMember.joinedDate || getTodayIso());
      setRole(editingMember.role || ClubRole.MEMBER);
      setNote(initialNote || '');
      setPhotoDataUrl(initialPhotoUrl || null);
      setSocialLinks({
        whatsapp: editingMember.socialLinks?.whatsapp || '',
        showWhatsapp: editingMember.socialLinks?.showWhatsapp !== false,
        facebook: editingMember.socialLinks?.facebook || '',
        showFacebook: editingMember.socialLinks?.showFacebook !== false,
        instagram: editingMember.socialLinks?.instagram || '',
        showInstagram: editingMember.socialLinks?.showInstagram !== false,
        other: editingMember.socialLinks?.other || '',
        showOther: editingMember.socialLinks?.showOther !== false,
      });
    } else {
      setName('');
      setMobile('');
      setEmail('');
      setBloodGroup('unknown');
      setAddress('');
      setDateOfBirth('');
      setJoinedDate(getTodayIso());
      setRole(defaultRole || ClubRole.MEMBER);
      setNote('');
      setPhotoDataUrl(null);
      setSocialLinks({
        whatsapp: '',
        showWhatsapp: true,
        facebook: '',
        showFacebook: true,
        instagram: '',
        showInstagram: true,
        other: '',
        showOther: true,
      });
    }
    setPhotoChanged(false);
    setPhotoRemoved(false);
    setPhotoBusy(false);
    setSaving(false);
    setFormError(null);
    setFieldErrors({});
    setSocialErrors({});
    setDuplicateMatch(null);
  }, [open, editingMember, defaultRole, initialPhotoUrl, initialNote]);

  const handleClose = () => {
    if (saving || photoBusy) return;
    onClose();
  };

  const handlePhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setPhotoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        MEMBER_FIELD_LIMITS.PHOTO_DATA_URL_MAX,
        280,
      );
      setPhotoDataUrl(compressed);
      setPhotoChanged(true);
      setPhotoRemoved(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ছবিটি নির্বাচন করা যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  };

  const commitSave = async () => {
    setSaving(true);
    setFormError(null);
    const input: MemberFormInput = {
      name,
      mobile,
      email,
      bloodGroup,
      address,
      dateOfBirth,
      joinedDate: joinedDate || getTodayIso(),
      role,
      note,
      photoDataUrl: photoRemoved ? null : photoDataUrl,
      photoChanged,
      photoRemoved,
      socialLinks,
    };

    try {
      if (editingMember) {
        await updateMember(editingMember, input);
        onSaved('সদস্যের তথ্য হালনাগাদ করা হয়েছে।', editingMember.id);
      } else {
        const created = await createMember(input);
        onSaved(
          `${created.name} যুক্ত হয়েছেন (${created.memberNumber})।`,
          created.id,
          { name: created.name, mobile: created.mobile, memberNumber: created.memberNumber },
        );
      }
      onClose();
    } catch (err) {
      setFormError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};

    if (!name.trim()) {
      nextErrors.name = 'অনুগ্রহ করে সদস্যের পুরো নাম লিখুন।';
    }
    if (!mobile.trim() || !isValidBdMobile(mobile)) {
      nextErrors.mobile = 'সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন (১১ সংখ্যা, যেমন: 017XXXXXXXX)।';
    }
    if (email.trim() && !isValidEmail(email)) {
      nextErrors.email = 'সঠিক একটি ইমেইল ঠিকানা লিখুন অথবা ঘরটি খালি রাখুন।';
    } else if (email.trim()) {
      const cleanEmailLower = email.trim().toLowerCase();
      const dupEmail = members.find(
        (m) => m.id !== editingMember?.id && m.email && m.email.toLowerCase() === cleanEmailLower,
      );
      if (dupEmail) {
        nextErrors.email = `এই ইমেইলটি ইতিমধ্যেই "${dupEmail.name}" (${dupEmail.memberNumber})-এর সাথে যুক্ত আছে।`;
      }
    }
    if (!joinedDate) {
      nextErrors.joinedDate = 'অনুগ্রহ করে যোগদানের তারিখ নির্বাচন করুন।';
    }
    if (role === ClubRole.PRESIDENT && existingPresident) {
      nextErrors.role = 'সভাপতি ইতিমধ্যেই নির্ধারিত আছেন। পদবি হস্তান্তর অনুমোদন পাতা থেকে করুন।';
    }
    const nextSocialErrs = validateSocialLinksInput(socialLinks);
    setSocialErrors(nextSocialErrs);
    if (Object.keys(nextSocialErrs).length > 0) {
      const firstSocialErr = Object.values(nextSocialErrs)[0];
      if (firstSocialErr && !Object.keys(nextErrors).length) {
        setFormError(firstSocialErr);
        return;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstErr = Object.values(nextErrors)[0];
      setFormError(firstErr);
      const firstKey = Object.keys(nextErrors)[0];
      const targetId =
        firstKey === 'name'
          ? 'member-name'
          : firstKey === 'mobile'
            ? 'member-mobile'
            : firstKey === 'email'
              ? 'member-email'
              : firstKey === 'joinedDate'
                ? 'member-joined'
                : undefined;
      if (targetId) {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    setFieldErrors({});

    const dupEmail = email.trim() ? findDuplicateByEmail(email, editingMember?.id) : undefined;
    if (dupEmail) {
      setFieldErrors((prev) => ({
        ...prev,
        email: `এই ইমেইল দিয়ে ইতিমধ্যেই ${dupEmail.name} (${dupEmail.memberNumber}) নিবন্ধিত আছেন।`,
      }));
      document.getElementById('member-email')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const dup = findDuplicateByMobile(mobile, editingMember?.id);
    if (dup && (!duplicateMatch || duplicateMatch.id !== dup.id)) {
      setDuplicateMatch(dup);
      return;
    }

    setDuplicateMatch(null);
    await commitSave();
  };

  const handleConfirmDuplicate = async () => {
    setDuplicateMatch(null);
    await commitSave();
  };

  const previewPhoto = photoRemoved ? null : photoDataUrl;

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      size="lg"
      title={editingMember ? 'সদস্যের তথ্য সম্পাদনা' : 'নতুন সদস্য যুক্ত করুন'}
      subtitle={
        editingMember
          ? `সদস্য নম্বর: ${editingMember.memberNumber}`
          : 'সংরক্ষণের পর স্বয়ংক্রিয়ভাবে সদস্য নম্বর তৈরি হবে।'
      }
      footer={
        duplicateMatch ? (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDuplicateMatch(null)}
              disabled={saving}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDuplicate()}
              disabled={saving}
              className="tap-scale min-h-[50px] rounded-2xl bg-amber-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'তবুও সংরক্ষণ করুন'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving || photoBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="member-form"
              disabled={saving || photoBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white shadow-sm hover:bg-[#065F46] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        )
      }
    >
      <form id="member-form" onSubmit={handleSubmit} className="space-y-4 pb-2" noValidate>
        {formError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {formError}
          </div>
        )}

        {duplicateMatch && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">একই মোবাইল নম্বর পাওয়া গেছে</p>
              <p className="mt-0.5">
                এই নম্বরটি ইতিমধ্যে <strong>{duplicateMatch.name}</strong> (
                <span className="tabular-nums">{duplicateMatch.memberNumber}</span>)-এর
                নামে যুক্ত আছে। এটি যদি ভিন্ন ব্যক্তি হয় তবে নিচে থেকে সংরক্ষণ নিশ্চিত করুন।
              </p>
            </div>
          </div>
        )}

        {/* Photo Upload */}
        <div className="flex items-center gap-4 rounded-2xl border border-[#065F46]/15 bg-white/90 p-3.5">
          <MemberAvatar
            photoUrl={previewPhoto}
            name={name || 'স'}
            size="lg"
            tintClass="bg-emerald-100 text-[#065F46]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#10231C]">
              {previewPhoto ? 'ছবি আপলোড করা আছে' : 'সদস্যের ছবি (ঐচ্ছিক)'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handlePhotoPick}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={photoBusy || saving}
                className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3.5 text-xs font-semibold text-[#065F46] hover:bg-emerald-200"
              >
                <Camera className="h-4 w-4" />
                <span>
                  {photoBusy
                    ? 'প্রক্রিয়া হচ্ছে…'
                    : previewPhoto
                      ? 'ছবি পরিবর্তন করুন'
                      : 'ছবি বেছে নিন'}
                </span>
              </button>
              {previewPhoto && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoRemoved(true);
                    setPhotoChanged(false);
                  }}
                  disabled={photoBusy || saving}
                  className="tap-scale inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>মুছুন</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Name */}
        <div>
          <label htmlFor="member-name" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            পুরো নাম <span className="text-rose-600">*</span>
          </label>
          <input
            id="member-name"
            type="text"
            maxLength={MEMBER_FIELD_LIMITS.NAME_MAX}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
            }}
            placeholder="যেমন: মো. রাহিম উদ্দিন"
            className={`min-h-[50px] w-full rounded-2xl border bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
              fieldErrors.name
                ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
            }`}
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.name}</p>
          )}
        </div>

        {/* Mobile */}
        <div>
          <label htmlFor="member-mobile" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            মোবাইল নম্বর <span className="text-rose-600">*</span>
          </label>
          <input
            id="member-mobile"
            type="tel"
            inputMode="tel"
            maxLength={MEMBER_FIELD_LIMITS.MOBILE_MAX}
            value={mobile}
            onChange={(e) => {
              setMobile(e.target.value);
              if (duplicateMatch) setDuplicateMatch(null);
              if (fieldErrors.mobile) setFieldErrors((p) => ({ ...p, mobile: '' }));
            }}
            placeholder="যেমন: 01712345678"
            className={`min-h-[50px] w-full rounded-2xl border bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
              fieldErrors.mobile
                ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
            }`}
          />
          {fieldErrors.mobile && (
            <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.mobile}</p>
          )}
        </div>

        {/* Address */}
        <div>
          <label htmlFor="member-email" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            ইমেইল (ঐচ্ছিক)
          </label>
          <input
            id="member-email"
            type="email"
            inputMode="email"
            maxLength={MEMBER_FIELD_LIMITS.EMAIL_MAX}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
            }}
            placeholder="যেমন: rahim@gmail.com"
            className={`min-h-[50px] w-full rounded-2xl border bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
              fieldErrors.email
                ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
            }`}
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
          )}
        </div>
        </div>

        {/* Blood Group Tappable Chips */}
        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">রক্তের গ্রুপ</p>
          <div className="flex flex-wrap gap-2">
            {MEMBER_BLOOD_GROUPS.map((bg) => {
              const active = bloodGroup === bg.value;
              const isUnknown = bg.value === 'unknown';
              return (
                <button
                  key={bg.value}
                  type="button"
                  onClick={() => setBloodGroup(bg.value)}
                  className={`tap-scale min-h-[48px] rounded-2xl border px-3.5 text-sm font-semibold transition-colors ${
                    active
                      ? isUnknown
                        ? 'border-slate-500 bg-slate-600 text-white shadow-sm'
                        : 'border-rose-500 bg-rose-600 text-white shadow-sm'
                      : isUnknown
                        ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        : 'border-[#10231C]/12 bg-white text-[#10231C] hover:bg-rose-50'
                  }`}
                >
                  {bg.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Role Tappable Chips */}
        <div>
          <p className="mb-2 text-sm font-semibold text-[#10231C]">পদ / ভূমিকা</p>
          <div className="grid grid-cols-2 gap-2">
            {ROLE_ORDER.map((r) => {
              const meta = ROLE_META[r];
              const active = role === r;
              const isPresidentBlocked = r === ClubRole.PRESIDENT && Boolean(existingPresident);
              const Icon = meta.icon;
              return (
                <button
                  key={r}
                  type="button"
                  disabled={isPresidentBlocked}
                  onClick={() => {
                    if (isPresidentBlocked) return;
                    setRole(r);
                    if (fieldErrors.role) setFieldErrors((p) => ({ ...p, role: '' }));
                  }}
                  className={`tap-scale flex min-h-[48px] items-center gap-2 rounded-2xl border px-3 py-2 text-left text-sm font-semibold transition-colors ${
                    isPresidentBlocked
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-75'
                      : active
                        ? 'border-[#059669] bg-[#059669] text-white shadow-sm'
                        : 'border-[#10231C]/12 bg-white text-[#10231C] hover:bg-emerald-50/60'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      isPresidentBlocked
                        ? 'bg-slate-200 text-slate-500'
                        : active
                          ? 'bg-white/20 text-white'
                          : `${meta.circleBg} ${meta.circleText}`
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </div>
          {existingPresident && (
            <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-900">
              সভাপতি ইতিমধ্যেই নির্ধারিত আছেন ({existingPresident.name})। পদবি হস্তান্তর অনুমোদন পাতা থেকে করুন।
            </p>
          )}
          {fieldErrors.role && (
            <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.role}</p>
          )}
        </div>

        {/* Address */}
        <div>
          <label htmlFor="member-address" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            ঠিকানা (ঐচ্ছিক)
          </label>
          <input
            id="member-address"
            type="text"
            maxLength={MEMBER_FIELD_LIMITS.ADDRESS_MAX}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="যেমন: গ্রাম/এলাকা, উপজেলা, জেলা"
            className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
          />
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="member-dob" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              জন্ম তারিখ (ঐচ্ছিক)
            </label>
            <BanglaDateInput
              id="member-dob"
              value={dateOfBirth}
              onChange={(val) => setDateOfBirth(val)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>
          <div>
            <label htmlFor="member-joined" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              যোগদানের তারিখ
            </label>
            <BanglaDateInput
              id="member-joined"
              value={joinedDate}
              onChange={(val) => setJoinedDate(val)}
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>
        </div>

        {/* Committee-only note */}
        <div>
          <label htmlFor="member-note" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            নোট (শুধু সভাপতি ও সাধারণ সম্পাদক দেখতে পারবেন)
          </label>
          <textarea
            id="member-note"
            rows={3}
            maxLength={MEMBER_FIELD_LIMITS.NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: রক্তদানে নিয়মিত আগ্রহী, স্বেচ্ছাসেবী কাজে অভিজ্ঞ।"
            className="w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 py-3 text-base leading-relaxed text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
          />
        </div>

        {/* Social & Contact Links */}
        <div className="space-y-2.5 border-t border-[#065F46]/10 pt-4">
          <div>
            <h3 className="text-sm font-bold text-[#10231C]">সোশ্যাল ও যোগাযোগ লিংক (ঐচ্ছিক)</h3>
            <p className="text-xs text-[#47635A]">
              যে লিংকগুলো যুক্ত ও দৃশ্যমান থাকবে, শুধু সেগুলোর আইকন সদস্য তালিকায় দেখাবে।
            </p>
          </div>
          <MemberSocialLinksFields
            value={socialLinks}
            onChange={(next) => {
              setSocialLinks(next);
              setSocialErrors({});
            }}
            errors={socialErrors}
            disabled={saving}
          />
        </div>
      </form>
    </BottomSheet>
  );
}
