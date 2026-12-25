import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Calendar,
  Camera,
  Clock,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useSocial } from '../context/SocialContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { MemberStatus } from '../types/club';
import {
  ENTRY_TYPE_META,
  EXPENSE_REQUEST_STATUS_META,
  MoneyEntryType,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  formatNeededTimeDisplay,
  getLocalTodayIso,
  parseSocialActivityMeta,
  SOCIAL_ACTIVITY_STATUS_META,
  SOCIAL_ACTIVITY_TYPE_META,
  SOCIAL_LIMITS,
} from '../types/social';
import { SocialActivityFormSheet } from '../components/SocialFormSheets';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import {
  ExpenseRequestDetailSheet,
  ExpenseRequestFormSheet,
} from '../components/ExpenseRequestModals';
import { Toast, type ToastMessage } from '../components/Toast';

export function SocialActivityDetailPage() {
  const { activityId } = useParams<{ activityId: string }>();
  const { firebaseUser } = useAuth();
  const { members } = useMembers();
  const { canManageFinance, isPresident, getFundName } = useFinance();
  const {
    activities,
    canEditSocial,
    isCommittee,
    getActivityMoneySummary,
    getActivityVolunteers,
    getActivityPhotos,
    getActivityRecipients,
    joinActivityAsVolunteer,
    leaveActivityAsVolunteer,
    addMemberVolunteer,
    removeVolunteer,
    addActivityPhoto,
    deleteActivityPhoto,
    addActivityRecipient,
    deleteActivityRecipient,
  } = useSocial();

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [volBusy, setVolBusy] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoCaption, setPhotoCaption] = useState('');
  const [recName, setRecName] = useState('');
  const [recItem, setRecItem] = useState('');
  const [recBusy, setRecBusy] = useState(false);

  const [entrySheetOpen, setEntrySheetOpen] = useState(false);
  const [entryInitialType, setEntryInitialType] = useState<MoneyEntryType>(
    MoneyEntryType.EXPENSE,
  );
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceiptUrl, setEditingReceiptUrl] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [reqFormOpen, setReqFormOpen] = useState(false);
  const [resubmitFrom, setResubmitFrom] = useState<ExpenseRequestRecord | null>(null);
  const [selectedReq, setSelectedReq] = useState<ExpenseRequestRecord | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  const activity = activities.find((a) => a.id === activityId);
  if (!activity) {
    return (
      <div className="space-y-4 pb-6">
        <Link
          to="/social/activities"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-teal-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>কার্যক্রমের তালিকায় ফিরুন</span>
        </Link>
        <div className="rounded-[22px] border border-[#10231C]/8 bg-white/95 p-6 text-center shadow-sm">
          <p className="text-[15px] font-bold text-[#10231C]">কার্যক্রম পাওয়া যায়নি</p>
        </div>
      </div>
    );
  }

  const typeMeta = SOCIAL_ACTIVITY_TYPE_META[activity.type];
  const actMeta = parseSocialActivityMeta(activity);
  const actStatusMeta = SOCIAL_ACTIVITY_STATUS_META[actMeta.status];
  const actTimeDisplay = formatNeededTimeDisplay(actMeta.time);
  const money = getActivityMoneySummary(activity.id);
  const volunteers = getActivityVolunteers(activity.id);
  const photos = getActivityPhotos(activity.id);
  const recipients = isCommittee ? getActivityRecipients(activity.id) : [];

  const isUpcomingOrToday = actMeta.status !== 'completed' || activity.date >= getLocalTodayIso();
  const selfVol = volunteers.find(
    (v) => v.source === 'self' && v.uid === firebaseUser?.uid,
  );
  const canDirectFinance = canManageFinance || isPresident;

  const activeMembers = members.filter((m) => m.status === MemberStatus.ACTIVE);
  const existingMemberVolIds = new Set(
    volunteers.filter((v) => v.memberId).map((v) => v.memberId),
  );

  const handleSelfToggle = async () => {
    setVolBusy(true);
    try {
      if (selfVol) {
        await leaveActivityAsVolunteer(activity.id);
        showToast('success', 'স্বেচ্ছাসেবক তালিকা থেকে নাম সরানো হয়েছে।');
      } else {
        await joinActivityAsVolunteer(activity.id);
        showToast('success', 'স্বেচ্ছাসেবক হিসেবে নাম যুক্ত হয়েছে।');
      }
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setVolBusy(false);
    }
  };

  const handleAddMemberVol = async () => {
    const member = activeMembers.find((m) => m.id === selectedMemberId);
    if (!member) return;
    setVolBusy(true);
    try {
      await addMemberVolunteer(activity.id, member);
      setSelectedMemberId('');
      showToast('success', `${member.name}-কে স্বেচ্ছাসেবক হিসেবে যুক্ত করা হয়েছে।`);
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setVolBusy(false);
    }
  };

  const handleRemoveVol = async (volId: string) => {
    try {
      await removeVolunteer(volId);
      showToast('success', 'স্বেচ্ছাসেবক বাদ দেওয়া হয়েছে।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        SOCIAL_LIMITS.PHOTO_DATA_URL_MAX,
        720,
      );
      await addActivityPhoto(activity.id, dataUrl, photoCaption);
      setPhotoCaption('');
      showToast('success', 'ছবি যোগ হয়েছে।');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : getSaveErrorMessage(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    try {
      await deleteActivityPhoto(photoId);
      showToast('success', 'ছবি মুছে ফেলা হয়েছে।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    }
  };

  const handleAddRecipient = async (e: FormEvent) => {
    e.preventDefault();
    if (!recName.trim() || !recItem.trim()) {
      showToast('error', 'নাম ও কী পেয়েছেন তা লিখুন।');
      return;
    }
    setRecBusy(true);
    try {
      await addActivityRecipient(activity.id, recName, recItem);
      setRecName('');
      setRecItem('');
      showToast('success', 'উপকারভোগী তালিকা আপডেট হয়েছে।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setRecBusy(false);
    }
  };

  const handleDeleteRecipient = async (recId: string) => {
    try {
      await deleteActivityRecipient(recId);
      showToast('success', 'এন্ট্রি মুছে ফেলা হয়েছে।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex items-center justify-between gap-2">
        <Link
          to="/social/activities"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-teal-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        {canEditSocial && (
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3.5 text-[13px] font-bold text-teal-900 shadow-sm hover:bg-teal-50"
          >
            <Pencil className="h-4 w-4" />
            <span>সম্পাদনা</span>
          </button>
        )}
      </div>

      {/* Header Info */}
      <section className="rounded-[24px] border border-teal-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeBg} ${typeMeta.badgeText}`}
          >
            {typeMeta.label}
          </span>
          <span
            className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-bold ${actStatusMeta.badgeBg} ${actStatusMeta.badgeText}`}
          >
            {actStatusMeta.label}
          </span>
        </div>
        <h2 className="mt-2 break-words text-[20px] font-bold leading-snug text-[#10231C]">
          {activity.name}
        </h2>
        <div className="mt-2 space-y-1 text-[13px] text-[#5B7068]">
          <p className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-teal-700" />
            <span>{formatDateBnEn(activity.date)}</span>
            {actTimeDisplay && <span>· {actTimeDisplay}</span>}
          </p>
          {activity.place && (
            <p className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-teal-700" />
              <span>{activity.place}</span>
            </p>
          )}
          {actMeta.responsibleName && (
            <p className="flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-teal-700" />
              <span>দায়িত্বপ্রাপ্ত: {actMeta.responsibleName}</span>
            </p>
          )}
          <p>তহবিল: {getFundName(activity.fundId || 'social')}</p>
        </div>
        {activity.beneficiaryCount > 0 && (
          <div className="mt-3 rounded-2xl bg-teal-50 px-3.5 py-2.5 text-[14px] font-bold text-teal-900 tabular-nums">
            মোট উপকারভোগী: {toBanglaDigits(activity.beneficiaryCount)} {activity.beneficiaryLabel}
          </div>
        )}
        {actMeta.details && (
          <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-[#10231C]/90">
            {actMeta.details}
          </p>
        )}
      </section>

      {/* Money Summary */}
      <section className="space-y-3 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <h3 className="text-[15px] font-bold text-[#10231C]">কার্যক্রমের হিসাব</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-[#10231C]/5 px-3 py-2.5">
            <p className="text-[11px] text-[#5B7068]">বাজেট</p>
            <p className="text-[15px] font-bold text-[#10231C]">
              {activity.budget > 0 ? formatMoney(activity.budget) : '—'}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 px-3 py-2.5">
            <p className="text-[11px] text-emerald-700">আয় / অনুদান</p>
            <p className="text-[15px] font-bold text-emerald-800">
              {formatMoney(money.income)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 px-3 py-2.5">
            <p className="text-[11px] text-amber-800">খরচ</p>
            <p className="text-[15px] font-bold text-amber-900">
              {formatMoney(money.expense)}
            </p>
          </div>
          <div className="rounded-2xl bg-emerald-50 px-3 py-2.5">
            <p className="text-[11px] text-emerald-700">নিট</p>
            <p className="text-[15px] font-bold text-emerald-900">
              {formatMoney(money.net)}
            </p>
          </div>
        </div>

        {canDirectFinance && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingEntry(null);
                setEditingReceiptUrl(null);
                setEntryInitialType(MoneyEntryType.DONATION);
                setEntrySheetOpen(true);
              }}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 text-[13px] font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>আয় / অনুদান</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingEntry(null);
                setEditingReceiptUrl(null);
                setEntryInitialType(MoneyEntryType.EXPENSE);
                setEntrySheetOpen(true);
              }}
              className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-[13px] font-bold text-amber-900"
            >
              <Banknote className="h-4 w-4" />
              <span>খরচ যোগ করুন</span>
            </button>
          </div>
        )}

        {isCommittee && !canDirectFinance && (
          <button
            type="button"
            onClick={() => {
              setResubmitFrom(null);
              setReqFormOpen(true);
            }}
            className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-4 text-[13px] font-bold text-teal-900"
          >
            <Banknote className="h-4 w-4" />
            <span>খরচের আবেদন</span>
          </button>
        )}

        {money.entries.length > 0 && (
          <div className="space-y-2 pt-1">
            {money.entries.map((entry) => {
              const isExp = entry.type === MoneyEntryType.EXPENSE;
              const meta = ENTRY_TYPE_META[entry.type];
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white px-3.5 py-2.5 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-[#10231C]">
                      {entry.category || meta.label}
                    </p>
                    <p className="text-[11px] text-[#5B7068]">
                      {formatDateBnEn(entry.date)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[14px] font-bold ${
                      isExp ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {isExp ? '-' : '+'}
                    {formatMoney(entry.amount)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {money.pendingRequests.length > 0 && (
          <div className="space-y-2 rounded-2xl bg-amber-50/90 p-3">
            <p className="flex items-center gap-1 text-[12px] font-bold text-amber-900">
              <Clock className="h-3.5 w-3.5" />
              <span>অনুমোদনের অপেক্ষায় ({toBanglaDigits(money.pendingRequests.length)})</span>
            </p>
            {money.pendingRequests.map((req) => {
              const sm = EXPENSE_REQUEST_STATUS_META[req.status];
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedReq(req)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-[#10231C]">
                      {req.reason || req.category}
                    </p>
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${sm.badgeBg} ${sm.badgeText}`}
                    >
                      {sm.label}
                    </span>
                  </div>
                  <span className="shrink-0 text-[13px] font-bold text-[#10231C]">
                    {formatMoney(req.amount)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Volunteers */}
      <section className="space-y-3 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#10231C]">
            <Users className="h-4 w-4 text-teal-700" />
            <span>স্বেচ্ছাসেবক ({toBanglaDigits(volunteers.length)})</span>
          </h3>
        </div>

        {isUpcomingOrToday && (
          <button
            type="button"
            disabled={volBusy}
            onClick={handleSelfToggle}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold transition disabled:opacity-60 ${
              selfVol
                ? 'border border-teal-300 bg-teal-50 text-teal-900'
                : 'bg-teal-700 text-white shadow-sm'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>
              {selfVol ? 'আমি থাকছি না (বাদ দিন)' : 'আমি স্বেচ্ছাসেবক হতে চাই'}
            </span>
          </button>
        )}

        {canEditSocial && (
          <div className="flex gap-2">
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-[13px]"
            >
              <option value="">সদস্য যোগ করুন...</option>
              {activeMembers
                .filter((m) => !existingMemberVolIds.has(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!selectedMemberId || volBusy}
              onClick={handleAddMemberVol}
              className="min-h-[46px] shrink-0 rounded-xl bg-[#10231C] px-4 text-[13px] font-bold text-white disabled:opacity-50"
            >
              যোগ
            </button>
          </div>
        )}

        {volunteers.length === 0 ? (
          <p className="py-2 text-center text-[13px] text-[#5B7068]">
            এখনো কোনো স্বেচ্ছাসেবক যুক্ত হয়নি।
          </p>
        ) : (
          <div className="space-y-1.5">
            {volunteers.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-teal-50/50 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[#10231C]">
                    {v.name}
                  </p>
                  {v.mobile && <p className="text-[11px] text-[#5B7068]">{v.mobile}</p>}
                </div>
                {canEditSocial && (
                  <button
                    type="button"
                    onClick={() => handleRemoveVol(v.id)}
                    aria-label="বাদ দিন"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Photo Gallery */}
      <section className="space-y-3 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#10231C]">
          <Camera className="h-4 w-4 text-teal-700" />
          <span>ছবি ({toBanglaDigits(photos.length)})</span>
        </h3>

        {canEditSocial && (
          <div className="space-y-2">
            <input
              type="text"
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              placeholder="যেমন: কম্বল বিতরণের মুহূর্ত (ঐচ্ছিক)"
              className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-[13px]"
              maxLength={SOCIAL_LIMITS.CAPTION_MAX}
            />
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => photoInputRef.current?.click()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-teal-300 bg-teal-50/50 text-[13px] font-bold text-teal-900 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              <span>{photoBusy ? 'আপলোড হচ্ছে...' : 'ছবি যোগ করুন'}</span>
            </button>
          </div>
        )}

        {photos.length === 0 ? (
          <p className="py-2 text-center text-[13px] text-[#5B7068]">
            এখনো কোনো ছবি যোগ করা হয়নি।
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="relative overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white"
              >
                <img
                  src={photo.dataUrl}
                  alt={photo.caption || activity.name}
                  className="h-32 w-full object-cover"
                />
                {photo.caption && (
                  <p className="px-2 py-1.5 text-[11px] text-[#10231C]">{photo.caption}</p>
                )}
                {canEditSocial && (
                  <button
                    type="button"
                    onClick={() => handleDeletePhoto(photo.id)}
                    aria-label="ছবি মুছুন"
                    className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-rose-600/90 text-white shadow"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Distribution Recipients (committee-only names, members see total only) */}
      <section className="space-y-3 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#10231C]">
            <Lock className="h-4 w-4 text-amber-700" />
            <span>যাঁরা সহায়তা পেয়েছেন</span>
          </h3>
          {activity.beneficiaryCount > 0 && (
            <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
              মোট {toBanglaDigits(activity.beneficiaryCount)} {activity.beneficiaryLabel}
            </span>
          )}
        </div>

        {!isCommittee ? (
          <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-[13px] text-[#5B7068]">
            উপকারভোগীদের ব্যক্তিগত নাম ও তালিকা শুধু কমিটির জন্য সংরক্ষিত।
          </p>
        ) : (
          <>
            {canEditSocial && (
              <form onSubmit={handleAddRecipient} className="space-y-2 rounded-2xl bg-amber-50/60 p-3">
                <input
                  type="text"
                  value={recName}
                  onChange={(e) => setRecName(e.target.value)}
                  placeholder="যেমন: মো. জব্বার আলী"
                  className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-[13px]"
                  maxLength={SOCIAL_LIMITS.NAME_MAX}
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={recItem}
                    onChange={(e) => setRecItem(e.target.value)}
                    placeholder="যেমন: ১টি কম্বল"
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-[13px]"
                    maxLength={SOCIAL_LIMITS.ITEM_RECEIVED_MAX}
                  />
                  <button
                    type="submit"
                    disabled={recBusy}
                    className="min-h-[44px] shrink-0 rounded-xl bg-amber-600 px-4 text-[13px] font-bold text-white disabled:opacity-60"
                  >
                    যোগ
                  </button>
                </div>
              </form>
            )}

            {recipients.length === 0 ? (
              <p className="py-2 text-center text-[13px] text-[#5B7068]">
                এখনো কোনো নাম তালিকাভুক্ত হয়নি।
              </p>
            ) : (
              <div className="space-y-1.5">
                {recipients.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/8 bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-[#10231C]">
                        {r.name}
                      </p>
                      <p className="text-[12px] text-[#5B7068]">{r.itemReceived}</p>
                    </div>
                    {canEditSocial && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRecipient(r.id)}
                        aria-label="মুছুন"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* Sheets */}
      <SocialActivityFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingActivity={activity}
        onSaved={(msg) => showToast('success', msg)}
      />
      <EntryFormSheet
        open={entrySheetOpen}
        onClose={() => {
          setEntrySheetOpen(false);
          setEditingEntry(null);
          setEditingReceiptUrl(null);
        }}
        initialType={entryInitialType}
        editingEntry={editingEntry}
        initialReceiptUrl={editingReceiptUrl}
        defaultFundId={activity.fundId || 'social'}
        presetSocialActivityId={activity.id}
        presetSocialActivityName={activity.name}
        onSaved={(msg) => showToast('success', msg)}
      />
      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={(entry, receiptUrl) => {
          setSelectedEntry(null);
          setEditingEntry(entry);
          setEditingReceiptUrl(receiptUrl);
          setEntryInitialType(entry.type);
          setEntrySheetOpen(true);
        }}
        onToast={showToast}
      />
      <ExpenseRequestFormSheet
        open={reqFormOpen}
        onClose={() => {
          setReqFormOpen(false);
          setResubmitFrom(null);
        }}
        resubmitFrom={resubmitFrom}
        defaultFundId={activity.fundId || 'social'}
        presetSocialActivityId={activity.id}
        presetSocialActivityName={activity.name}
        onSaved={(msg) => showToast('success', msg)}
      />
      <ExpenseRequestDetailSheet
        request={selectedReq}
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        onResubmit={(req) => {
          setSelectedReq(null);
          setResubmitFrom(req);
          setReqFormOpen(true);
        }}
        onToast={showToast}
      />
    </div>
  );
}
