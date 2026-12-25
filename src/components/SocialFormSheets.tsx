import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Copy,
  Droplets,
  HandHeart,
  Lock,
  Phone,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useSocial } from '../context/SocialContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoney } from '../lib/finance';
import { compressImageToDataUrl } from '../lib/image';
import { toEnglishDigits } from '../lib/members';
import { ClubRole, MemberStatus } from '../types/club';
import {
  AID_CASE_TYPE_LIST,
  AID_CASE_TYPE_META,
  AidCaseStatus,
  AidCaseType,
  getLocalTodayIso,
  SOCIAL_ACTIVITY_TYPE_LIST,
  SOCIAL_ACTIVITY_TYPE_META,
  SOCIAL_BLOOD_GROUPS,
  SOCIAL_LIMITS,
  SocialActivityType,
  type AidCaseRecord,
  type BloodDonorRecord,
  type SocialActivityRecord,
  type SocialBloodGroup,
} from '../types/social';
import { BanglaDateInput } from './BanglaDateInput';

const inputCls =
  'w-full min-h-[48px] rounded-2xl border border-[#10231C]/12 bg-white px-4 py-2.5 text-[15px] text-[#10231C] placeholder:text-[#5B7068]/70 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20';

const labelCls = 'mb-1.5 block text-[13px] font-semibold text-[#10231C]';

export function DonorFormSheet({
  open,
  onClose,
  editingDonor = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingDonor?: BloodDonorRecord | null;
  onSaved: (message: string) => void;
}) {
  const { members } = useMembers();
  const { activeDonors, donorNoteMap, saveDonor } = useSocial();

  const [isMember, setIsMember] = useState(true);
  const [memberId, setMemberId] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [bloodGroup, setBloodGroup] = useState<SocialBloodGroup>('O+');
  const [area, setArea] = useState('');
  const [upazila, setUpazila] = useState('');
  const [lastDonationDate, setLastDonationDate] = useState('');
  const [willingToDonate, setWillingToDonate] = useState(true);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);
  const selectedMember = activeMembers.find((m) => m.id === memberId) || null;
  const linkedMemberIds = new Set(
    activeDonors
      .filter((d) => d.memberId && d.id !== editingDonor?.id)
      .map((d) => d.memberId),
  );

  useEffect(() => {
    if (!open) return;
    if (editingDonor) {
      setIsMember(editingDonor.isMember);
      setMemberId(editingDonor.memberId || '');
      setName(editingDonor.name);
      setMobile(editingDonor.mobile);
      setBloodGroup(editingDonor.bloodGroup);
      setArea(editingDonor.area);
      setUpazila(editingDonor.upazila || '');
      setLastDonationDate(editingDonor.lastDonationDate || '');
      setWillingToDonate(editingDonor.willingToDonate);
      setNote(donorNoteMap[editingDonor.id] || '');
    } else {
      setIsMember(true);
      setMemberId('');
      setName('');
      setMobile('');
      setBloodGroup('O+');
      setArea('');
      setUpazila('');
      setLastDonationDate('');
      setWillingToDonate(true);
      setNote('');
    }
    setSaving(false);
    setError(null);
  }, [open, editingDonor, donorNoteMap]);

  const handleSelectMember = (id: string) => {
    setMemberId(id);
    setError(null);
    const m = activeMembers.find((item) => item.id === id);
    if (!m) return;
    if (m.bloodGroup === 'unknown') {
      setError('এই সদস্যের প্রোফাইলে রক্তের গ্রুপ দেওয়া নেই। আগে সদস্য প্রোফাইলে রক্তের গ্রুপ আপডেট করুন।');
      return;
    }
    if (linkedMemberIds.has(m.id)) {
      setError('এই সদস্য ইতিমধ্যেই রক্তদাতা তালিকায় যুক্ত আছেন।');
      return;
    }
    setName(m.name);
    setMobile(m.mobile);
    setBloodGroup(m.bloodGroup);
    if (!area.trim()) setArea(m.address || '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isMember && !editingDonor) {
      if (!selectedMember) {
        setError('তালিকা থেকে একজন সদস্য নির্বাচন করুন।');
        return;
      }
      if (selectedMember.bloodGroup === 'unknown') {
        setError('এই সদস্যের প্রোফাইলে রক্তের গ্রুপ দেওয়া নেই। আগে প্রোফাইল আপডেট করুন।');
        return;
      }
      if (linkedMemberIds.has(selectedMember.id)) {
        setError('এই সদস্য ইতিমধ্যেই রক্তদাতা তালিকায় যুক্ত আছেন।');
        return;
      }
    } else {
      if (!name.trim()) {
        setError('রক্তদাতার নাম লিখুন।');
        return;
      }
      if (!mobile.trim()) {
        setError('মোবাইল নম্বর লিখুন।');
        return;
      }
    }

    setSaving(true);
    try {
      await saveDonor({
        id: editingDonor?.id,
        isMember,
        memberId: isMember ? memberId : '',
        name: name.trim(),
        mobile: mobile.trim(),
        bloodGroup,
        area: area.trim(),
        upazila: upazila.trim(),
        lastDonationDate,
        willingToDonate,
        note: note.trim(),
      });
      onSaved(editingDonor ? 'রক্তদাতার তথ্য আপডেট হয়েছে।' : 'নতুন রক্তদাতা যুক্ত হয়েছে।');
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingDonor ? 'রক্তদাতা সম্পাদনা' : 'নতুন রক্তদাতা'}
      subtitle="রক্তদাতা তালিকায় নাম যুক্ত বা আপডেট করুন"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editingDonor && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-rose-50 p-1">
            <button
              type="button"
              onClick={() => {
                setIsMember(true);
                setError(null);
              }}
              className={`min-h-[44px] rounded-xl text-[14px] font-semibold transition ${
                isMember ? 'bg-rose-600 text-white shadow-sm' : 'text-rose-800'
              }`}
            >
              ক্লাবের সদস্য
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMember(false);
                setMemberId('');
                setError(null);
              }}
              className={`min-h-[44px] rounded-xl text-[14px] font-semibold transition ${
                !isMember ? 'bg-rose-600 text-white shadow-sm' : 'text-rose-800'
              }`}
            >
              বাইরের দাতা
            </button>
          </div>
        )}

        {isMember && !editingDonor && (
          <div>
            <label className={labelCls}>সদস্য নির্বাচন করুন *</label>
            <select
              value={memberId}
              onChange={(e) => handleSelectMember(e.target.value)}
              className={inputCls}
            >
              <option value="">সদস্য বেছে নিন...</option>
              {activeMembers.map((m) => {
                const bgText = m.bloodGroup === 'unknown' ? 'গ্রুপ নেই' : m.bloodGroup;
                const already = linkedMemberIds.has(m.id) ? ' (যুক্ত)' : '';
                return (
                  <option key={m.id} value={m.id}>
                    {m.name} ({bgText}){already}
                  </option>
                );
              })}
            </select>
            {selectedMember && selectedMember.bloodGroup !== 'unknown' && (
              <div className="mt-2 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[14px] font-bold text-white">
                  {selectedMember.bloodGroup}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#10231C]">
                    {selectedMember.name}
                  </p>
                  <p className="text-[12px] text-[#5B7068]">
                    {selectedMember.mobile} · রক্তের গ্রুপ প্রোফাইল থেকে নেওয়া হয়েছে
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {(!isMember || editingDonor) && (
          <>
            <div>
              <label className={labelCls}>নাম *</label>
              <input
                type="text"
                value={name}
                disabled={Boolean(editingDonor?.isMember)}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: মো. রাশেদুল ইসলাম"
                className={`${inputCls} ${editingDonor?.isMember ? 'bg-slate-100 opacity-80' : ''}`}
                maxLength={SOCIAL_LIMITS.NAME_MAX}
              />
            </div>

            <div>
              <label className={labelCls}>মোবাইল নম্বর *</label>
              <input
                type="tel"
                inputMode="tel"
                value={mobile}
                disabled={Boolean(editingDonor?.isMember)}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="যেমন: 017XXXXXXXX"
                className={`${inputCls} ${editingDonor?.isMember ? 'bg-slate-100 opacity-80' : ''}`}
                maxLength={SOCIAL_LIMITS.MOBILE_MAX}
              />
            </div>

            <div>
              <label className={labelCls}>রক্তের গ্রুপ *</label>
              {editingDonor?.isMember ? (
                <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[14px] text-rose-900">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-600 text-[13px] font-bold text-white">
                    {bloodGroup}
                  </span>
                  <span>সদস্য প্রোফাইল থেকে স্বয়ংক্রিয়ভাবে নেওয়া</span>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {SOCIAL_BLOOD_GROUPS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setBloodGroup(bg)}
                      className={`min-h-[48px] rounded-2xl border text-[15px] font-bold transition ${
                        bloodGroup === bg
                          ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                          : 'border-[#10231C]/12 bg-white text-[#10231C]'
                      }`}
                    >
                      {bg}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div>
          <label className={labelCls}>এলাকা / গ্রাম</label>
          <input
            type="text"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="যেমন: বানবাড়িয়া পূর্বপাড়া"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.AREA_MAX}
          />
        </div>

        <div>
          <label className={labelCls}>উপজেলা / থানা</label>
          <input
            type="text"
            value={upazila}
            onChange={(e) => setUpazila(e.target.value)}
            placeholder="যেমন: সদর / কালীগঞ্জ"
            className={inputCls}
            maxLength={120}
          />
        </div>

        <div>
          <label className={labelCls}>শেষ রক্তদানের তারিখ (ঐচ্ছিক)</label>
          <BanglaDateInput
            value={lastDonationDate}
            max={getLocalTodayIso()}
            onChange={(val) => setLastDonationDate(val)}
            className={inputCls}
          />
        </div>

        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/50 px-4 py-2.5">
          <span className="text-[14px] font-semibold text-[#10231C]">
            রক্ত দিতে ইচ্ছুক আছেন
          </span>
          <input
            type="checkbox"
            checked={willingToDonate}
            onChange={(e) => setWillingToDonate(e.target.checked)}
            className="h-5 w-5 accent-rose-600"
          />
        </label>

        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#10231C]">
            <Lock className="h-3.5 w-3.5 text-rose-700" />
            <span>কমিটি নোট (শুধু কমিটি দেখবে)</span>
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: সন্ধ্যার পর কল দিলে ভালো হয়"
            className={`${inputCls} min-h-[76px]`}
            maxLength={SOCIAL_LIMITS.NOTE_MAX}
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-rose-600 px-5 text-[15px] font-bold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : editingDonor ? 'পরিবর্তন সংরক্ষণ করুন' : 'রক্তদাতা যুক্ত করুন'}
        </button>
      </form>
    </BottomSheet>
  );
}

export function RecordDonationSheet({
  open,
  onClose,
  donor,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  donor: BloodDonorRecord | null;
  onSaved: (message: string) => void;
}) {
  const { recordBloodDonation } = useSocial();
  const [date, setDate] = useState(getLocalTodayIso());
  const [placeOrFor, setPlaceOrFor] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDate(getLocalTodayIso());
      setPlaceOrFor('');
      setSaving(false);
      setError(null);
    }
  }, [open]);

  if (!donor) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!date) {
      setError('রক্তদানের তারিখ নির্বাচন করুন।');
      return;
    }
    setSaving(true);
    try {
      await recordBloodDonation(donor, date, placeOrFor);
      onSaved('রক্তদানের তথ্য সংরক্ষিত হয়েছে।');
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="রক্ত দিলেন"
      subtitle={`${donor.name} (${donor.bloodGroup})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>রক্তদানের তারিখ *</label>
          <BanglaDateInput
            value={date}
            max={getLocalTodayIso()}
            onChange={(val) => setDate(val)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>কোথায় বা কার জন্য (ঐচ্ছিক)</label>
          <input
            type="text"
            value={placeOrFor}
            onChange={(e) => setPlaceOrFor(e.target.value)}
            placeholder="যেমন: সদর হাসপাতাল, একজন রোগীর জন্য"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.PLACE_MAX}
          />
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 text-[15px] font-bold text-white shadow-sm disabled:opacity-60"
        >
          <Droplets className="h-5 w-5" />
          <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'রক্তদান নিশ্চিত করুন'}</span>
        </button>
      </form>
    </BottomSheet>
  );
}

export function BloodNeedFormSheet({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { createBloodNeed } = useSocial();
  const [bloodGroup, setBloodGroup] = useState<SocialBloodGroup>('O+');
  const [bagsStr, setBagsStr] = useState('1');
  const [hospital, setHospital] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [neededDate, setNeededDate] = useState(getLocalTodayIso());
  const [neededTime, setNeededTime] = useState('');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setBloodGroup('O+');
      setBagsStr('1');
      setHospital('');
      setContactPhone('');
      setNeededDate(getLocalTodayIso());
      setNeededTime('');
      setDetails('');
      setSaving(false);
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const bags = Math.max(1, Math.floor(Number(toEnglishDigits(bagsStr)) || 0));
    if (!bags || bags > 20) {
      setError('সঠিক ব্যাগের সংখ্যা লিখুন (1–20)।');
      return;
    }
    if (!hospital.trim()) {
      setError('হাসপাতাল বা স্থানের নাম লিখুন।');
      return;
    }
    if (!contactPhone.trim()) {
      setError('যোগাযোগের মোবাইল নম্বর লিখুন।');
      return;
    }
    if (!neededDate) {
      setError('কবে রক্ত লাগবে তা নির্বাচন করুন।');
      return;
    }

    setSaving(true);
    try {
      await createBloodNeed({
        bloodGroup,
        bags,
        hospital: hospital.trim(),
        contactPhone: contactPhone.trim(),
        neededDate,
        neededTime: neededTime.trim(),
        details: details.trim(),
      });
      onSaved('জরুরি রক্তের নোটিশ বোর্ডে পোস্ট হয়েছে।');
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="জরুরি রক্ত দরকার"
      subtitle="পোস্ট করলে স্বয়ংক্রিয়ভাবে নোটিশ বোর্ডেও ‘জরুরি’ নোটিশ যাবে"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>রক্তের গ্রুপ *</label>
          <div className="grid grid-cols-4 gap-2">
            {SOCIAL_BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => setBloodGroup(bg)}
                className={`min-h-[48px] rounded-2xl border text-[15px] font-bold transition ${
                  bloodGroup === bg
                    ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                {bg}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>কত ব্যাগ *</label>
            <input
              type="text"
              inputMode="numeric"
              value={bagsStr}
              onChange={(e) => setBagsStr(e.target.value)}
              placeholder="যেমন: 1"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>কবে লাগবে *</label>
            <BanglaDateInput
              value={neededDate}
              onChange={(val) => setNeededDate(val)}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>কখন লাগবে (ঐচ্ছিক)</label>
          <input
            type="text"
            value={neededTime}
            onChange={(e) => setNeededTime(e.target.value)}
            placeholder="যেমন: আজ বিকাল 4টার মধ্যে"
            className={inputCls}
            maxLength={60}
          />
        </div>

        <div>
          <label className={labelCls}>হাসপাতাল / স্থান *</label>
          <input
            type="text"
            value={hospital}
            onChange={(e) => setHospital(e.target.value)}
            placeholder="যেমন: জেলা সদর হাসপাতাল, ওয়ার্ড ৩"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.HOSPITAL_MAX}
          />
        </div>

        <div>
          <label className={labelCls}>যোগাযোগের নম্বর *</label>
          <input
            type="tel"
            inputMode="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="যেমন: 017XXXXXXXX"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.MOBILE_MAX}
          />
        </div>

        <div>
          <label className={labelCls}>বিস্তারিত (ঐচ্ছিক)</label>
          <textarea
            rows={2}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="যেমন: জরুরি অপারেশনের জন্য প্রয়োজন"
            className={`${inputCls} min-h-[76px]`}
            maxLength={SOCIAL_LIMITS.SHORT_DETAILS_MAX}
          />
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-rose-600 px-5 text-[15px] font-bold text-white shadow-sm disabled:opacity-60"
        >
          {saving ? 'পোস্ট হচ্ছে...' : 'জরুরি আবেদন পোস্ট করুন'}
        </button>
      </form>
    </BottomSheet>
  );
}

export function AidCaseFormSheet({
  open,
  onClose,
  editingCase = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingCase?: AidCaseRecord | null;
  onSaved: (message: string, saved?: AidCaseRecord) => void;
}) {
  const { funds } = useFinance();
  const { aidCasePrivateMap, aidCasePhotoMap, saveAidCase } = useSocial();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [isPrivate, setIsPrivate] = useState(true);
  const [publicTitle, setPublicTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [type, setType] = useState<AidCaseType>(AidCaseType.MEDICAL);
  const [description, setDescription] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [fundId, setFundId] = useState('social');
  const [contactPhone, setContactPhone] = useState('');
  const [address, setAddress] = useState('');
  const [privateDetails, setPrivateDetails] = useState('');
  const [photoConsent, setPhotoConsent] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [createLinkedNotice, setCreateLinkedNotice] = useState(true);
  const [urgentNotice, setUrgentNotice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingCase) {
      const priv = aidCasePrivateMap[editingCase.id];
      setIsPrivate(editingCase.isPrivate);
      setPublicTitle(editingCase.publicTitle);
      setRecipientName(priv?.recipientName || editingCase.publicTitle);
      setType(editingCase.type);
      setDescription(editingCase.description);
      setTargetStr(editingCase.targetAmount > 0 ? String(editingCase.targetAmount) : '');
      setFundId(editingCase.fundId || 'social');
      setContactPhone(priv?.contactPhone || '');
      setAddress(priv?.address || '');
      setPrivateDetails(priv?.privateDetails || '');
      setPhotoConsent(editingCase.photoConsent);
      setPhotoDataUrl(editingCase.hasPhoto ? aidCasePhotoMap[editingCase.id] || null : null);
      setPhotoChanged(false);
      setPhotoRemoved(false);
      setCreateLinkedNotice(false);
      setUrgentNotice(false);
    } else {
      setIsPrivate(true);
      setPublicTitle('');
      setRecipientName('');
      setType(AidCaseType.MEDICAL);
      setDescription('');
      setTargetStr('');
      setFundId(funds.some((f) => f.id === 'social') ? 'social' : funds[0]?.id || 'social');
      setContactPhone('');
      setAddress('');
      setPrivateDetails('');
      setPhotoConsent(false);
      setPhotoDataUrl(null);
      setPhotoChanged(false);
      setPhotoRemoved(false);
      setCreateLinkedNotice(true);
      setUrgentNotice(false);
    }
    setSaving(false);
    setError(null);
  }, [open, editingCase, aidCasePrivateMap, aidCasePhotoMap, funds]);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!photoConsent) {
      setError('ছবি আপলোড করার আগে “পরিবারের অনুমতি আছে” চেকবক্সটি টিক দিন।');
      return;
    }
    setError(null);
    try {
      const url = await compressImageToDataUrl(file, SOCIAL_LIMITS.PHOTO_DATA_URL_MAX, 720);
      setPhotoDataUrl(url);
      setPhotoChanged(true);
      setPhotoRemoved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি প্রক্রিয়া করা যায়নি।');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isPrivate && !publicTitle.trim()) {
      setError('সাধারণ সদস্যদের দেখানোর জন্য একটি সংক্ষিপ্ত শিরোনাম লিখুন।');
      return;
    }
    if (!recipientName.trim()) {
      setError(isPrivate ? 'আসল নাম লিখুন (শুধু কমিটি দেখবে)।' : 'যাঁকে সাহায্য করা হবে তাঁর নাম লিখুন।');
      return;
    }
    const cleanedTarget = toEnglishDigits(targetStr).replace(/,/g, '').trim();
    const targetAmount = cleanedTarget === '' ? 0 : Number(cleanedTarget);
    if (!Number.isFinite(targetAmount) || targetAmount < 0) {
      setError('সঠিক লক্ষ্য পরিমাণ লিখুন।');
      return;
    }
    if (photoChanged && photoDataUrl && !photoConsent) {
      setError('ছবি সংরক্ষণ করতে পরিবারের অনুমতি নিশ্চিত করুন।');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveAidCase({
        id: editingCase?.id,
        isPrivate,
        publicTitle: isPrivate ? publicTitle.trim() : recipientName.trim(),
        recipientName: recipientName.trim(),
        contactPhone: contactPhone.trim(),
        address: address.trim(),
        privateDetails: privateDetails.trim(),
        type,
        description: description.trim(),
        targetAmount,
        fundId,
        photoConsent,
        photoDataUrl,
        photoChanged,
        photoRemoved,
        createLinkedNotice: !editingCase && createLinkedNotice,
        urgentNotice,
      });
      onSaved(editingCase ? 'সাহায্যের কেস আপডেট হয়েছে।' : 'নতুন সাহায্যের কেস তৈরি হয়েছে।', saved);
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingCase ? 'সাহায্যের কেস সম্পাদনা' : 'নতুন সাহায্যের কেস'}
      subtitle="মর্যাদা ও গোপনীয়তা বজায় রেখে তথ্য যোগ করুন"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 py-2.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[14px] font-bold text-[#10231C]">
              <ShieldCheck className="h-4 w-4 text-rose-600" />
              <span>নাম সবার কাছে দেখাবেন না</span>
            </p>
            <p className="text-[12px] text-[#5B7068]">
              চালু থাকলে শুধু কমিটি আসল নাম ও যোগাযোগ দেখবে
            </p>
          </div>
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-rose-600"
          />
        </label>

        {isPrivate && (
          <div>
            <label className={labelCls}>সবার জন্য শিরোনাম *</label>
            <input
              type="text"
              value={publicTitle}
              onChange={(e) => setPublicTitle(e.target.value)}
              placeholder="যেমন: একজন অসুস্থ বয়স্ক ব্যক্তি"
              className={inputCls}
              maxLength={SOCIAL_LIMITS.TITLE_MAX}
            />
          </div>
        )}

        <div>
          <label className={labelCls}>
            {isPrivate ? 'আসল নাম (শুধু কমিটি দেখবে) *' : 'নাম *'}
          </label>
          <input
            type="text"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="যেমন: মো. করিম মিয়া"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.TITLE_MAX}
          />
        </div>

        <div>
          <label className={labelCls}>ধরন *</label>
          <div className="flex flex-wrap gap-2">
            {AID_CASE_TYPE_LIST.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setType(item)}
                className={`min-h-[44px] rounded-2xl border px-3.5 text-[13px] font-semibold transition ${
                  type === item
                    ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                {AID_CASE_TYPE_META[item].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>লক্ষ্য পরিমাণ (৳)</label>
            <input
              type="text"
              inputMode="decimal"
              value={targetStr}
              onChange={(e) => setTargetStr(e.target.value)}
              placeholder="যেমন: 15000"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>তহবিল</label>
            <select
              value={fundId}
              onChange={(e) => setFundId(e.target.value)}
              className={inputCls}
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>সংক্ষিপ্ত বিবরণ (সবাই দেখবে)</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="যেমন: জরুরি ওষুধ ও পরীক্ষার জন্য সাহায্যের প্রয়োজন"
            className={`${inputCls} min-h-[88px]`}
            maxLength={SOCIAL_LIMITS.DETAILS_MAX}
          />
        </div>

        <div className="space-y-3 rounded-2xl border border-rose-200/80 bg-rose-50/40 p-3.5">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-rose-900">
            <Lock className="h-4 w-4" />
            <span>ব্যক্তিগত তথ্য (শুধু কমিটি দেখবে)</span>
          </p>
          <div>
            <label className={labelCls}>যোগাযোগের মোবাইল নম্বর</label>
            <input
              type="tel"
              inputMode="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="যেমন: 017XXXXXXXX"
              className={inputCls}
              maxLength={40}
            />
          </div>
          <div>
            <label className={labelCls}>ঠিকানা</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="যেমন: বানবাড়িয়া মধ্যপাড়া"
              className={inputCls}
              maxLength={300}
            />
          </div>
          <div>
            <label className={labelCls}>অতিরিক্ত নোট</label>
            <textarea
              rows={2}
              value={privateDetails}
              onChange={(e) => setPrivateDetails(e.target.value)}
              placeholder="যেমন: যাচাইকারী সদস্যের নাম ও বিস্তারিত"
              className={`${inputCls} min-h-[72px]`}
              maxLength={SOCIAL_LIMITS.DETAILS_MAX}
            />
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-[#10231C]/10 bg-white/80 p-3.5">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={photoConsent}
              onChange={(e) => {
                const checked = e.target.checked;
                setPhotoConsent(checked);
                if (!checked && photoDataUrl) {
                  setPhotoDataUrl(null);
                  setPhotoChanged(false);
                  setPhotoRemoved(Boolean(editingCase?.hasPhoto));
                }
              }}
              className="h-5 w-5 accent-rose-600"
            />
            <span className="text-[13px] font-semibold text-[#10231C]">
              ছবি প্রকাশের জন্য পরিবারের অনুমতি আছে
            </span>
          </label>

          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoChange}
            className="hidden"
          />

          {photoDataUrl ? (
            <div className="relative overflow-hidden rounded-2xl border border-[#10231C]/10">
              <img
                src={photoDataUrl}
                alt="সাহায্যের কেসের ছবি"
                className="max-h-48 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setPhotoDataUrl(null);
                  setPhotoChanged(false);
                  setPhotoRemoved(true);
                }}
                className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-rose-600 text-white shadow"
                aria-label="ছবি মুছুন"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!photoConsent}
              onClick={() => fileRef.current?.click()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-rose-300 bg-rose-50/50 text-[14px] font-semibold text-rose-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Camera className="h-4 w-4" />
              <span>{photoConsent ? 'ছবি যোগ করুন (ঐচ্ছিক)' : 'আগে অনুমতি চেকবক্সে টিক দিন'}</span>
            </button>
          )}
        </div>

        {!editingCase && (
          <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-white/80 p-3.5">
            <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3">
              <span className="text-[14px] font-semibold text-[#10231C]">
                নোটিশ বোর্ডে পোস্ট করুন
              </span>
              <input
                type="checkbox"
                checked={createLinkedNotice}
                onChange={(e) => setCreateLinkedNotice(e.target.checked)}
                className="h-5 w-5 accent-rose-600"
              />
            </label>
            {createLinkedNotice && (
              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 border-t border-[#10231C]/8 pt-2">
                <span className="text-[13px] text-[#5B7068]">‘জরুরি’ হিসেবে পিন করুন</span>
                <input
                  type="checkbox"
                  checked={urgentNotice}
                  onChange={(e) => setUrgentNotice(e.target.checked)}
                  className="h-5 w-5 accent-rose-600"
                />
              </label>
            )}
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-rose-600 px-5 text-[15px] font-bold text-white shadow-sm disabled:opacity-60"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : editingCase ? 'পরিবর্তন সংরক্ষণ করুন' : 'কেস তৈরি করুন'}
        </button>
      </form>
    </BottomSheet>
  );
}

export function CloseAidCaseSheet({
  open,
  onClose,
  aidCase,
  defaultGiven,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  aidCase: AidCaseRecord | null;
  defaultGiven: number;
  onSaved: (message: string) => void;
}) {
  const { closeAidCase } = useSocial();
  const [status, setStatus] = useState<AidCaseStatus.COMPLETED | AidCaseStatus.CLOSED>(
    AidCaseStatus.COMPLETED,
  );
  const [amountStr, setAmountStr] = useState('');
  const [closingDate, setClosingDate] = useState(getLocalTodayIso());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStatus(AidCaseStatus.COMPLETED);
      setAmountStr(defaultGiven > 0 ? String(defaultGiven) : '');
      setClosingDate(getLocalTodayIso());
      setNote('');
      setSaving(false);
      setError(null);
    }
  }, [open, defaultGiven]);

  if (!aidCase) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = toEnglishDigits(amountStr).replace(/,/g, '').trim();
    const num = cleaned === '' ? 0 : Number(cleaned);
    if (!Number.isFinite(num) || num < 0) {
      setError('সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    setSaving(true);
    try {
      await closeAidCase(aidCase, status, num, closingDate, note);
      onSaved(status === AidCaseStatus.COMPLETED ? 'কেসটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।' : 'কেসটি বন্ধ করা হয়েছে।');
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="কেস সম্পন্ন / বন্ধ করুন"
      subtitle={aidCase.publicTitle}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setStatus(AidCaseStatus.COMPLETED)}
            className={`min-h-[48px] rounded-2xl border text-[14px] font-bold ${
              status === AidCaseStatus.COMPLETED
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-[#10231C]/12 bg-white text-[#10231C]'
            }`}
          >
            সম্পন্ন
          </button>
          <button
            type="button"
            onClick={() => setStatus(AidCaseStatus.CLOSED)}
            className={`min-h-[48px] rounded-2xl border text-[14px] font-bold ${
              status === AidCaseStatus.CLOSED
                ? 'border-slate-700 bg-slate-700 text-white'
                : 'border-[#10231C]/12 bg-white text-[#10231C]'
            }`}
          >
            বন্ধ
          </button>
        </div>

        <div>
          <label className={labelCls}>মোট কত টাকা দেওয়া হয়েছে (৳)</label>
          <input
            type="text"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="যেমন: 12000"
            className={inputCls}
          />
          {defaultGiven > 0 && (
            <p className="mt-1 text-[12px] text-[#5B7068]">
              হিসাব থেকে ইতিমধ্যে দেওয়া: {formatMoney(defaultGiven)}
            </p>
          )}
        </div>

        <div>
          <label className={labelCls}>তারিখ</label>
          <BanglaDateInput
            value={closingDate}
            onChange={(val) => setClosingDate(val)}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>সমাপনী নোট (সবাই দেখবে)</label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="যেমন: চিকিৎসা শেষে পরিবারকে মোট সাহায্য হস্তান্তর করা হয়েছে"
            className={`${inputCls} min-h-[84px]`}
            maxLength={SOCIAL_LIMITS.SHORT_DETAILS_MAX}
          />
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 text-[15px] font-bold text-white shadow-sm disabled:opacity-60"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'নিশ্চিত করুন'}
        </button>
      </form>
    </BottomSheet>
  );
}

export function HelpDonateSheet({
  open,
  onClose,
  aidCase,
  onCopied,
}: {
  open: boolean;
  onClose: () => void;
  aidCase: AidCaseRecord | null;
  onCopied: (text: string) => void;
}) {
  const { clubProfile } = useAuth();
  const { members } = useMembers();
  if (!aidCase) return null;

  const bkash = clubProfile?.bkashNumber?.trim() || '';
  const contactMembers = members.filter(
    (m) =>
      m.status === MemberStatus.ACTIVE &&
      (m.role === ClubRole.CASHIER ||
        m.role === ClubRole.SOCIAL_WELFARE_SECRETARY ||
        m.role === ClubRole.PRESIDENT),
  );

  const copyBkash = async () => {
    try {
      await navigator.clipboard.writeText(bkash);
      onCopied('bKash নম্বর কপি হয়েছে।');
    } catch {
      onCopied('নম্বর কপি করা যায়নি।');
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="সাহায্য করতে চাই"
      subtitle={aidCase.publicTitle}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <HandHeart className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
          <p className="text-[14px] leading-relaxed text-[#10231C]">
            অনুগ্রহ করে সরাসরি ক্লাবের <span className="font-bold">ক্যাশিয়ার</span> বা{' '}
            <span className="font-bold">সমাজকল্যাণ সম্পাদকের</span> কাছে নগদ অথবা নিচের
            bKash নম্বরে (যদি থাকে) পাঠান। ক্যাশিয়ার অনুদানটি অ্যাপে এন্ট্রি দিলে এখানে
            হিসাবে যুক্ত হবে।
          </p>
        </div>

        {bkash && (
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
            <p className="text-[12px] font-semibold text-emerald-700">ক্লাবের bKash নম্বর</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-[20px] font-bold tracking-wide text-[#10231C]">
                {bkash}
              </span>
              <button
                type="button"
                onClick={copyBkash}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-[13px] font-bold text-white"
              >
                <Copy className="h-4 w-4" />
                <span>কপি</span>
              </button>
            </div>
          </div>
        )}

        {contactMembers.length > 0 && (
          <div className="space-y-2">
            <p className="text-[13px] font-bold text-[#10231C]">যোগাযোগের দায়িত্বপ্রাপ্ত</p>
            {contactMembers.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#10231C]">{m.name}</p>
                  <p className="text-[12px] text-[#5B7068]">
                    {m.role === ClubRole.CASHIER
                      ? 'ক্যাশিয়ার'
                      : m.role === ClubRole.SOCIAL_WELFARE_SECRETARY
                        ? 'সমাজকল্যাণ সম্পাদক'
                        : 'সভাপতি'}
                  </p>
                </div>
                {m.mobile && (
                  <a
                    href={`tel:${m.mobile}`}
                    className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-[13px] font-bold text-white"
                  >
                    <Phone className="h-4 w-4" />
                    <span>কল</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] w-full rounded-2xl bg-[#10231C] text-[14px] font-bold text-white"
        >
          ঠিক আছে
        </button>
      </div>
    </BottomSheet>
  );
}

export function SocialActivityFormSheet({
  open,
  onClose,
  editingActivity = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingActivity?: SocialActivityRecord | null;
  onSaved: (message: string, saved?: SocialActivityRecord) => void;
}) {
  const { funds } = useFinance();
  const { saveSocialActivity } = useSocial();

  const [name, setName] = useState('');
  const [type, setType] = useState<SocialActivityType>(SocialActivityType.TREE_PLANTING);
  const [date, setDate] = useState(getLocalTodayIso());
  const [place, setPlace] = useState('');
  const [details, setDetails] = useState('');
  const [budgetStr, setBudgetStr] = useState('');
  const [fundId, setFundId] = useState('social');
  const [beneficiaryCountStr, setBeneficiaryCountStr] = useState('');
  const [beneficiaryLabel, setBeneficiaryLabel] = useState('পরিবার');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingActivity) {
      setName(editingActivity.name);
      setType(editingActivity.type);
      setDate(editingActivity.date);
      setPlace(editingActivity.place);
      setDetails(editingActivity.details);
      setBudgetStr(editingActivity.budget > 0 ? String(editingActivity.budget) : '');
      setFundId(editingActivity.fundId || 'social');
      setBeneficiaryCountStr(
        editingActivity.beneficiaryCount > 0 ? String(editingActivity.beneficiaryCount) : '',
      );
      setBeneficiaryLabel(editingActivity.beneficiaryLabel || 'পরিবার');
    } else {
      setName('');
      setType(SocialActivityType.TREE_PLANTING);
      setDate(getLocalTodayIso());
      setPlace('');
      setDetails('');
      setBudgetStr('');
      setFundId(funds.some((f) => f.id === 'social') ? 'social' : funds[0]?.id || 'social');
      setBeneficiaryCountStr('');
      setBeneficiaryLabel('পরিবার');
    }
    setSaving(false);
    setError(null);
  }, [open, editingActivity, funds]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('কার্যক্রমের নাম লিখুন।');
      return;
    }
    if (!date) {
      setError('তারিখ নির্বাচন করুন।');
      return;
    }
    const cleanBudget = toEnglishDigits(budgetStr).replace(/,/g, '').trim();
    const budget = cleanBudget === '' ? 0 : Number(cleanBudget);
    if (!Number.isFinite(budget) || budget < 0) {
      setError('সঠিক বাজেট পরিমাণ লিখুন।');
      return;
    }
    const cleanCount = toEnglishDigits(beneficiaryCountStr).replace(/,/g, '').trim();
    const beneficiaryCount = cleanCount === '' ? 0 : Math.floor(Number(cleanCount));
    if (!Number.isFinite(beneficiaryCount) || beneficiaryCount < 0) {
      setError('সঠিক সংখ্যা লিখুন।');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveSocialActivity({
        id: editingActivity?.id,
        name: name.trim(),
        type,
        date,
        place: place.trim(),
        details: details.trim(),
        budget,
        fundId,
        beneficiaryCount,
        beneficiaryLabel: beneficiaryLabel.trim() || 'পরিবার',
      });
      onSaved(editingActivity ? 'কার্যক্রম আপডেট হয়েছে।' : 'নতুন সামাজিক কার্যক্রম তৈরি হয়েছে।', saved);
      onClose();
    } catch (err) {
      setError(getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingActivity ? 'কার্যক্রম সম্পাদনা' : 'নতুন সামাজিক কার্যক্রম'}
      subtitle="গাছ লাগানো, শীতবস্ত্র বিতরণ বা অন্যান্য সামাজিক কাজ"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>কার্যক্রমের নাম *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="যেমন: শীতবস্ত্র বিতরণ ২০২৬"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.TITLE_MAX}
          />
        </div>

        <div>
          <label className={labelCls}>ধরন *</label>
          <div className="flex flex-wrap gap-2">
            {SOCIAL_ACTIVITY_TYPE_LIST.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setType(item)}
                className={`min-h-[42px] rounded-2xl border px-3 text-[13px] font-semibold transition ${
                  type === item
                    ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                    : 'border-[#10231C]/12 bg-white text-[#10231C]'
                }`}
              >
                {SOCIAL_ACTIVITY_TYPE_META[item].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>তারিখ *</label>
            <BanglaDateInput
              value={date}
              onChange={(val) => setDate(val)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>তহবিল</label>
            <select
              value={fundId}
              onChange={(e) => setFundId(e.target.value)}
              className={inputCls}
            >
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>স্থান (ঐচ্ছিক)</label>
          <input
            type="text"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="যেমন: বানবাড়িয়া সরকারি প্রাথমিক বিদ্যালয় মাঠ"
            className={inputCls}
            maxLength={SOCIAL_LIMITS.HOSPITAL_MAX}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>বাজেট (৳, ঐচ্ছিক)</label>
            <input
              type="text"
              inputMode="decimal"
              value={budgetStr}
              onChange={(e) => setBudgetStr(e.target.value)}
              placeholder="যেমন: 10000"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>উপকারভোগীর সংখ্যা</label>
            <input
              type="text"
              inputMode="numeric"
              value={beneficiaryCountStr}
              onChange={(e) => setBeneficiaryCountStr(e.target.value)}
              placeholder="যেমন: 40"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>উপকারভোগীর একক</label>
          <input
            type="text"
            value={beneficiaryLabel}
            onChange={(e) => setBeneficiaryLabel(e.target.value)}
            placeholder="যেমন: পরিবার / জন / শিক্ষার্থী"
            className={inputCls}
            maxLength={60}
          />
        </div>

        <div>
          <label className={labelCls}>বিস্তারিত (ঐচ্ছিক)</label>
          <textarea
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="যেমন: এলাকার অসহায় পরিবারের মাঝে কম্বল বিতরণ করা হবে"
            className={`${inputCls} min-h-[84px]`}
            maxLength={SOCIAL_LIMITS.DETAILS_MAX}
          />
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-rose-600 px-5 text-[15px] font-bold text-white shadow-sm disabled:opacity-60"
        >
          {saving ? 'সংরক্ষণ হচ্ছে...' : editingActivity ? 'পরিবর্তন সংরক্ষণ করুন' : 'কার্যক্রম তৈরি করুন'}
        </button>
      </form>
    </BottomSheet>
  );
}
