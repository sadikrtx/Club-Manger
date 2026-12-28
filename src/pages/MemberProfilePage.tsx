import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  CalendarClock,
  CalendarPlus,
  CreditCard,
  Droplet,
  FileText,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  RotateCcw,
  Share2,
  Sparkles,
  UserX,
  Users,
  Wallet,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { BottomSheet } from '../components/BottomSheet';
import { MemberAvatar } from '../components/MemberAvatar';
import { MemberFormSheet } from '../components/MemberFormSheet';
import { MemberSocialLinksList } from '../components/MemberSocialIcons';
import { MemberSocialLinksFields } from '../components/MemberSocialLinksEditor';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useFinance } from '../context/FinanceContext';
import { useGallery } from '../context/GalleryContext';
import { useInventory } from '../context/InventoryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { usePlatform } from '../context/PlatformContext';
import { usePresence } from '../context/PresenceContext';
import { PresenceDot } from '../components/PresenceDot';
import { useSocial } from '../context/SocialContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getOverdueDays } from '../types/inventory';
import { getSaveErrorMessage, normalizeEmail } from '../lib/errors';
import {
  formatDateBnEn,
  formatMoney,
  formatMonthLabel,
  getChandaStatusForMonth,
  getCurrentMonth,
} from '../lib/finance';
import {
  formatDateEn,
  getBloodGroupLabel,
  isBirthdayToday,
} from '../lib/members';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  AccountStatus,
  ClubRole,
  type MemberSocialLinks,
  MemberStatus,
} from '../types/club';
import {
  resolveMemberSocialLinks,
  validateSocialLinksInput,
} from '../lib/socialLinks';
import {
  MoneyEntryStatus,
  MoneyEntryType,
  getPaymentMethodLabel,
} from '../types/finance';

interface MemberProfilePageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function MemberProfilePage({ onToast }: MemberProfilePageProps) {
  const { memberId } = useParams<{ memberId: string }>();
  const { profile, allUsers } = useAuth();
  const { isDemo } = useDemoMode();
  const demoRichData = useDemoRichData();
  const {
    members,
    photoMap,
    noteMap,
    loading,
    canManage,
    updateMemberSocialLinks,
    setMemberStatus,
  } = useMembers();
  const { entries, chandaLedgers, chandaSettings } = useFinance();
  const { getMemberOpenIssues } = useInventory();
  const { getMemberAttendanceStats } = useNoticeMeeting();
  const { getMemberDonationStats } = useSocial();
  const { getMemberAwards } = useGallery();
  const { isCommittee, myMemberRecord } = useCardApplication();
  const { activeClubId } = usePlatform();
  const { getMemberPresence } = usePresence();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);

  const [editOpen, setEditOpen] = useState(false);
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [socialDraft, setSocialDraft] = useState<MemberSocialLinks>({});
  const [socialErrors, setSocialErrors] = useState<
    Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>>
  >({});
  const [socialSaving, setSocialSaving] = useState(false);
  const [memberHonors, setMemberHonors] = useState<
    Array<{ id: string; month: string; category: string; reason: string }>
  >([]);

  useEffect(() => {
    if (!memberId) return;
    if (isDemo && demoRichData) {
      setMemberHonors(
        demoRichData.monthlyHonors
          .filter((h) => h.memberId === memberId)
          .map((h) => ({
            id: h.id,
            month: h.month,
            category: h.category,
            reason: h.reason || '',
          })),
      );
      return;
    }
    const qHon = query(
      collection(db, 'clubMonthlyHonors'),
      where('clubId', '==', effectiveClubId),
      where('memberId', '==', memberId),
    );
    const unsub = onSnapshot(
      qHon,
      (snap) => {
        setMemberHonors(
          snap.docs.map((d) => {
            const data = d.data() as {
              id: string;
              month: string;
              category: string;
              reason?: string;
            };
            return {
              id: data.id,
              month: data.month,
              category: data.category,
              reason: data.reason || '',
            };
          }),
        );
      },
      () => {},
    );
    return () => unsub();
  }, [effectiveClubId, memberId, isDemo, demoRichData]);

  const member = useMemo(
    () => members.find((m) => m.id === memberId) || null,
    [members, memberId],
  );

  // Check login-role mismatch without altering either side or leaking PII
  const loginRoleMismatch = useMemo(() => {
    if (!member || !member.email) return null;
    const memberEmail = normalizeEmail(member.email);
    if (!memberEmail) return null;

    if (profile?.role === ClubRole.PRESIDENT) {
      const matched = allUsers.find(
        (u) =>
          u.status === AccountStatus.APPROVED &&
          normalizeEmail(u.email) === memberEmail &&
          isClubRole(u.role),
      );
      if (matched && matched.role !== member.role && isClubRole(matched.role)) {
        return ROLE_META[matched.role].label;
      }
      return null;
    }

    if (
      profile &&
      profile.status === AccountStatus.APPROVED &&
      normalizeEmail(profile.email) === memberEmail &&
      isClubRole(profile.role) &&
      profile.role !== member.role
    ) {
      return ROLE_META[profile.role].label;
    }
    return null;
  }, [member, profile, allUsers]);

  if (loading && !member) {
    return <SkeletonCards count={4} />;
  }

  if (!member) {
    return (
      <div className="space-y-4">
        <Link
          to="/members"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সদস্য তালিকায় ফিরুন</span>
        </Link>

        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Users className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-[#10231C]">
            সদস্য পাওয়া যায়নি
          </h1>
          <p className="mt-1 text-sm text-[#47635A]">
            সদস্যটির তথ্য হয়তো খুঁজে পাওয়া যায়নি অথবা লিংকটি সঠিক নয়।
          </p>
        </div>
      </div>
    );
  }

  const roleMeta = ROLE_META[member.role] || ROLE_META[ClubRole.MEMBER];
  const RoleIcon = roleMeta.icon;
  const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
  const note = canManage ? noteMap[member.id] || '' : '';
  const isActive = member.status === MemberStatus.ACTIVE;
  const birthdayToday = isBirthdayToday(member.dateOfBirth);
  const isOwnMember = Boolean(
    (myMemberRecord && myMemberRecord.id === member.id) ||
      (profile?.email &&
        member.email &&
        normalizeEmail(profile.email) === normalizeEmail(member.email)),
  );
  const canEditSocial = canManage || isOwnMember;
  const canViewChanda = isCommittee || isOwnMember;
  const visibleSocialItems = resolveMemberSocialLinks(member.socialLinks, canEditSocial);

  const openSocialEditor = () => {
    setSocialDraft({
      whatsapp: member.socialLinks?.whatsapp || '',
      showWhatsapp: member.socialLinks?.showWhatsapp !== false,
      facebook: member.socialLinks?.facebook || '',
      showFacebook: member.socialLinks?.showFacebook !== false,
      instagram: member.socialLinks?.instagram || '',
      showInstagram: member.socialLinks?.showInstagram !== false,
      other: member.socialLinks?.other || '',
      showOther: member.socialLinks?.showOther !== false,
    });
    setSocialErrors({});
    setSocialModalOpen(true);
  };

  const handleSaveSocialLinks = async () => {
    const errs = validateSocialLinksInput(socialDraft);
    setSocialErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSocialSaving(true);
    try {
      await updateMemberSocialLinks(member, socialDraft);
      setSocialModalOpen(false);
      onToast('success', 'সোশ্যাল ও যোগাযোগ লিংক সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSocialSaving(false);
    }
  };

  const currentMonth = getCurrentMonth();
  const monthlyFee = chandaSettings?.amount ?? 0;
  const ledger = chandaLedgers[member.id];
  const thisMonthChanda =
    ledger && monthlyFee > 0
      ? getChandaStatusForMonth(ledger, currentMonth, monthlyFee)
      : null;
  const memberChandaHistory = entries
    .filter((e) => e.type === MoneyEntryType.CHANDA && e.memberId === member.id)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const chandaStatusMeta = (() => {
    if (!thisMonthChanda) {
      return {
        label: 'নির্ধারিত হয়নি',
        badgeClass: 'bg-slate-100 text-slate-700',
      };
    }
    switch (thisMonthChanda.status) {
      case 'paid':
        return {
          label: 'পরিশোধিত',
          badgeClass: 'bg-emerald-100 text-emerald-800',
        };
      case 'advance':
        return {
          label: 'অগ্রিম',
          badgeClass: 'bg-emerald-100 text-emerald-800',
        };
      case 'partial':
        return {
          label: 'আংশিক',
          badgeClass: 'bg-amber-100 text-amber-800',
        };
      case 'exempt':
        return {
          label: 'প্রযোজ্য নয়',
          badgeClass: 'bg-slate-100 text-slate-700',
        };
      case 'due':
      default:
        return {
          label: 'বাকি',
          badgeClass: 'bg-rose-100 text-rose-800',
        };
    }
  })();

  const handleToggleStatus = async () => {
    const nextStatus = isActive ? MemberStatus.INACTIVE : MemberStatus.ACTIVE;
    setStatusBusy(true);
    try {
      await setMemberStatus(member, nextStatus);
      setConfirmStatusOpen(false);
      onToast(
        'success',
        nextStatus === MemberStatus.INACTIVE
          ? `${member.name}-কে নিষ্ক্রিয় করা হয়েছে।`
          : `${member.name}-কে পুনরায় সক্রিয় করা হয়েছে।`,
      );
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/members"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>সদস্য তালিকা</span>
        </Link>

        {(isCommittee || myMemberRecord?.id === member.id) && (
          <Link
            to={`/members/${member.id}/card`}
            className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
          >
            <CreditCard className="h-4 w-4 shrink-0" />
            <span>সদস্য কার্ড</span>
          </Link>
        )}
      </div>

      {/* Header Glass Card */}
      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-br from-[#065F46] to-[#059669] px-5 pb-6 pt-7 text-center text-white">
          <div className="flex flex-col items-center">
            {(() => {
              const mp = getMemberPresence({ memberId: member.id });
              return (
                <>
                  <MemberAvatar
                    photoUrl={photoUrl}
                    name={member.name}
                    size="xl"
                    tintClass="bg-white/20 text-white"
                    presenceStatus={mp.online ? 'online' : 'offline'}
                  />

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <h1 className="break-words text-2xl font-bold leading-snug">
                      {member.name}
                    </h1>
                    {birthdayToday && (
                      <span title="আজ জন্মদিন" aria-label="আজ জন্মদিন" className="text-2xl">
                        🎂
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-sm font-semibold text-white">
                      <RoleIcon className="h-4 w-4 shrink-0" />
                      <span>{roleMeta.label}</span>
                    </span>
                    <span className="inline-flex items-center rounded-full bg-white/18 px-3 py-1 text-sm font-semibold tabular-nums text-white">
                      {member.memberNumber}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        mp.online
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-white/18 text-white/90'
                      }`}
                    >
                      <PresenceDot online={mp.online} size="xs" />
                      <span>{mp.online ? 'অনলাইন' : 'অফলাইন'}</span>
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                        isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </span>
                  </div>
                  {!mp.online && mp.lastActiveLabel && (
                    <p className="mt-2 text-xs font-medium text-emerald-100">
                      শেষ সক্রিয়: {mp.lastActiveLabel}
                    </p>
                  )}
                </>
              );
            })()}

            {canManage && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-[#065F46] shadow-sm hover:bg-emerald-50"
                >
                  <Pencil className="h-4 w-4" />
                  <span>সম্পাদনা করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmStatusOpen(true)}
                  className={`tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold ${
                    isActive
                      ? 'bg-white/18 text-white hover:bg-white/26'
                      : 'bg-emerald-500 text-white hover:bg-emerald-600'
                  }`}
                >
                  {isActive ? (
                    <>
                      <UserX className="h-4 w-4" />
                      <span>নিষ্ক্রিয় করুন</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-4 w-4" />
                      <span>সক্রিয় করুন</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {loginRoleMismatch && (
        <div className="flex items-start gap-2.5 rounded-[20px] border border-amber-200 bg-amber-50/95 px-4 py-3 text-sm leading-snug text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p>
            এই ইমেইলের সাথে যুক্ত লগইন অ্যাকাউন্টের ভূমিকা ভিন্ন (
            <strong>{loginRoleMismatch}</strong>)। লগইন ভূমিকা অনুমোদন অংশ থেকে আলাদাভাবে
            নিয়ন্ত্রিত হয়।
          </p>
        </div>
      )}

      {/* Detail Rows */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <a
          href={`tel:${member.mobile.replace(/[^\d+]/g, '')}`}
          className="list-card tap-scale flex items-start gap-3.5 rounded-[22px] p-4 hover:bg-white"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Phone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#47635A]">মোবাইল (কল করতে ট্যাপ করুন)</h2>
            <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-700">
              {member.mobile}
            </p>
          </div>
        </a>

        <article className="list-card flex items-start gap-3.5 rounded-[22px] p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Mail className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#47635A]">ইমেইল</h2>
            <p className="mt-0.5 break-all text-base font-semibold text-[#10231C]">
              {member.email ? member.email : 'এখনো যুক্ত করা হয়নি'}
            </p>
          </div>
        </article>

        <article className="list-card flex items-start gap-3.5 rounded-[22px] p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <Droplet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#47635A]">রক্তের গ্রুপ</h2>
            <p className="mt-0.5 text-base font-semibold text-[#10231C]">
              {getBloodGroupLabel(member.bloodGroup)}
            </p>
          </div>
        </article>

        <article className="list-card flex items-start gap-3.5 rounded-[22px] p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#47635A]">জন্ম তারিখ</h2>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-[#10231C]">
              {member.dateOfBirth
                ? formatDateEn(member.dateOfBirth)
                : 'এখনো যুক্ত করা হয়নি'}
            </p>
          </div>
        </article>

        <article className="list-card flex items-start gap-3.5 rounded-[22px] p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CalendarPlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#47635A]">যোগদানের তারিখ</h2>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-[#10231C]">
              {formatDateEn(member.joinedDate)}
            </p>
          </div>
        </article>

        <article className="list-card flex items-start gap-3.5 rounded-[22px] p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-[#47635A]">ঠিকানা</h2>
            <p className="mt-0.5 break-words text-base font-semibold leading-snug text-[#10231C]">
              {member.address ? member.address : 'এখনো যুক্ত করা হয়নি'}
            </p>
          </div>
        </article>
      </section>

      {/* Social & Contact Links Section */}
      {(visibleSocialItems.length > 0 || canEditSocial) && (
        <section className="list-card rounded-[22px] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Share2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#10231C]">সোশ্যাল ও যোগাযোগ লিংক</h2>
                <p className="text-xs text-[#47635A]">
                  {canEditSocial
                    ? 'প্রতিটি লিংক আলাদাভাবে দেখাতে বা লুকাতে পারবেন'
                    : 'সরাসরি যোগাযোগ করতে ট্যাপ করুন'}
                </p>
              </div>
            </div>
            {canEditSocial && (
              <button
                type="button"
                onClick={openSocialEditor}
                className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{visibleSocialItems.length > 0 ? 'সম্পাদনা / লুকান' : 'লিংক যোগ করুন'}</span>
              </button>
            )}
          </div>
          {visibleSocialItems.length > 0 ? (
            <MemberSocialLinksList socialLinks={member.socialLinks} includeHidden={canEditSocial} />
          ) : (
            <p className="rounded-2xl bg-[#F8FAF9] px-4 py-3 text-xs text-[#47635A]">
              এখনো কোনো WhatsApp, Facebook, Instagram বা অন্যান্য লিংক যুক্ত করা হয়নি।
            </p>
          )}
        </section>
      )}

      {/* Member Chanda Section (committee or own member only) */}
      {canViewChanda && (
      <section className="list-card rounded-[22px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#10231C]">চাঁদা</h2>
              <p className="text-xs text-[#47635A]">
                {formatMonthLabel(currentMonth)}-এর অবস্থা ও পরিশোধের ইতিহাস
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${chandaStatusMeta.badgeClass}`}
          >
            {chandaStatusMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-emerald-50/80 p-3.5 border border-emerald-100">
            <p className="text-xs font-semibold text-[#47635A]">এই বছর জমা</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-emerald-800">
              {formatMoney(ledger?.paidThisYear ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50/80 p-3.5 border border-amber-100">
            <p className="text-xs font-semibold text-[#47635A]">মোট বকেয়া</p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                (ledger?.totalDue ?? 0) > 0 ? 'text-amber-800' : 'text-[#10231C]'
              }`}
            >
              {formatMoney(ledger?.totalDue ?? 0)}
            </p>
          </div>
        </div>

        {thisMonthChanda && thisMonthChanda.advanceOut > 0 && (
          <p className="rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            পরবর্তী মাসের জন্য অগ্রিম জমা আছে: {formatMoney(thisMonthChanda.advanceOut)}
          </p>
        )}

        <div>
          <h3 className="mb-2 text-sm font-bold text-[#10231C]">
            চাঁদা পরিশোধের ইতিহাস
          </h3>
          {memberChandaHistory.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
              এখনো কোনো চাঁদা পরিশোধের এন্ট্রি নেই।
            </p>
          ) : (
            <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/75">
              {memberChandaHistory.map((item) => {
                const isVoided = item.status === MoneyEntryStatus.VOIDED;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`text-sm font-semibold text-[#10231C] ${
                            isVoided ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {item.chandaMonth
                            ? formatMonthLabel(item.chandaMonth)
                            : formatDateBnEn(item.date)}
                        </p>
                        {isVoided && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                            বাতিল
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#47635A] tabular-nums">
                        {formatDateBnEn(item.date)}
                        {item.paymentMethod
                          ? ` • ${getPaymentMethodLabel(item.paymentMethod)}`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-base font-bold tabular-nums ${
                        isVoided
                          ? 'text-slate-400 line-through'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatMoney(item.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      )}

      {/* Meeting Attendance History */}
      {(() => {
        const stats = getMemberAttendanceStats(member.id);
        return (
          <section className="list-card rounded-[22px] p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#10231C]">সভায় উপস্থিতি</h2>
                  <p className="text-xs text-[#47635A]">
                    মোট রেকর্ডকৃত সভার মধ্যে উপস্থিতির সংখ্যা
                  </p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold tabular-nums text-emerald-800">
                {stats.presentCount} / {stats.totalMeetings}
              </span>
            </div>
            {stats.totalMeetings === 0 ? (
              <p className="mt-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
                এখনো কোনো সভার হাজিরা রেকর্ড করা হয়নি।
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 p-3 text-center">
                  <p className="text-xs font-semibold text-emerald-800">উপস্থিত</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-800">
                    {stats.presentCount}টি সভা
                  </p>
                </div>
                <div className="rounded-2xl border border-rose-100 bg-rose-50/80 p-3 text-center">
                  <p className="text-xs font-semibold text-rose-800">অনুপস্থিত</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-800">
                    {stats.absentCount}টি সভা
                  </p>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* Blood Donation Summary (shown when linked donor exists or donations recorded) */}
      {(() => {
        const bloodStats = getMemberDonationStats(member.id);
        if (!bloodStats.donorId && bloodStats.count === 0) return null;
        const inner = (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <Droplet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#10231C]">রক্তদান</h2>
                <p className="text-xs text-[#47635A] tabular-nums">
                  রক্তদান: {bloodStats.count} বার
                  {bloodStats.lastDonationDate
                    ? `, শেষ তারিখ: ${formatDateBnEn(bloodStats.lastDonationDate)}`
                    : ''}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold tabular-nums text-white">
              {bloodStats.count} বার
            </span>
          </div>
        );
        return bloodStats.donorId ? (
          <Link
            to={`/social/donors/${bloodStats.donorId}`}
            className="list-card tap-scale block rounded-[22px] p-5 hover:bg-rose-50/40"
          >
            {inner}
          </Link>
        ) : (
          <section className="list-card rounded-[22px] p-5">{inner}</section>
        );
      })()}

      {/* Club Inventory Items Currently Held (only shown when member holds something) */}
      {(() => {
        const heldItems = getMemberOpenIssues(member.id);
        if (heldItems.length === 0) return null;
        return (
          <section className="list-card rounded-[22px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <Package className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#10231C]">ক্লাবের জিনিস আছে</h2>
                  <p className="text-xs text-[#47635A]">
                    বর্তমানে এই সদস্যের কাছে থাকা খেলার জিনিসপত্র
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold tabular-nums text-emerald-800">
                {heldItems.reduce((s, it) => s + it.qtyOpen, 0)}টি
              </span>
            </div>
            <div className="space-y-2">
              {heldItems.map((iss) => {
                const overdueDays = getOverdueDays(iss.dueDate);
                return (
                  <Link
                    key={iss.id}
                    to={`/sports/inventory/${iss.itemId}`}
                    className={`tap-scale flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                      overdueDays > 0
                        ? 'border-rose-200 bg-rose-50/70'
                        : 'border-[#10231C]/8 bg-white/85'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#10231C]">
                        {iss.itemName} × {iss.qtyOpen}টি
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#47635A] tabular-nums">
                        নিয়েছেন: {formatDateBnEn(iss.issuedDate)}
                        {iss.dueDate ? ` · ফেরত: ${formatDateBnEn(iss.dueDate)}` : ''}
                      </p>
                    </div>
                    {overdueDays > 0 && (
                      <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        মেয়াদ পেরিয়েছে
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Member Awards & Monthly Honours */}
      {(() => {
        const memberAwards = getMemberAwards(member.id);
        if (memberAwards.length === 0 && memberHonors.length === 0) return null;
        const honorLabel = (cat: string) =>
          cat === 'best_player'
            ? 'মাসের সেরা খেলোয়াড়'
            : cat === 'top_contributor'
              ? 'মাসের সেরা অবদানকারী'
              : 'মাসের সেরা সদস্য';
        return (
          <section className="list-card rounded-[22px] border border-emerald-200 bg-[#ECFDF5]/60 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#059669] text-white">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#10231C]">পুরস্কার ও সম্মাননা</h2>
                  <p className="text-xs text-[#47635A]">ক্লাব থেকে প্রাপ্ত অর্জন ও মাসিক ব্যাজ</p>
                </div>
              </div>
              <Link
                to="/achievements"
                className="text-xs font-bold text-[#065F46] underline underline-offset-2"
              >
                সব দেখুন
              </Link>
            </div>
            {memberHonors.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {memberHonors.map((h) => (
                  <span
                    key={h.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#059669] px-3 py-1 text-xs font-bold text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {honorLabel(h.category)} ({formatMonthLabel(h.month)})
                  </span>
                ))}
              </div>
            )}
            <div className="space-y-2">
              {memberAwards.map((aw) => (
                <div
                  key={aw.id}
                  className="rounded-2xl border border-[#10231C]/10 bg-white px-3.5 py-2.5"
                >
                  <p className="text-sm font-bold text-[#10231C]">{aw.title}</p>
                  <p className="mt-0.5 text-[11px] text-[#47635A] tabular-nums">
                    {aw.awardedDate}
                    {aw.sourceLabel ? ` · ${aw.sourceLabel}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Committee-only Private Note (NEVER visible or fetched for other roles) */}
      {canManage && (
        <article className="list-card rounded-[22px] p-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-[#47635A]">
                কমিটির নোট (শুধু সভাপতি ও সাধারণ সম্পাদক)
              </h2>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-base leading-relaxed text-[#10231C]">
                {note ? note : 'কোনো নোট যুক্ত করা হয়নি।'}
              </p>
            </div>
          </div>
        </article>
      )}

      {/* Edit Bottom Sheet */}
      {canManage && (
        <MemberFormSheet
          open={editOpen}
          onClose={() => setEditOpen(false)}
          editingMember={member}
          initialPhotoUrl={photoUrl}
          initialNote={note}
          onSaved={(msg) => onToast('success', msg)}
        />
      )}

      {/* Deactivate / Reactivate Confirm Dialog */}
      <BottomSheet
        open={confirmStatusOpen}
        onClose={() => {
          if (!statusBusy) setConfirmStatusOpen(false);
        }}
        title={isActive ? 'সদস্য নিষ্ক্রিয় করবেন?' : 'সদস্য সক্রিয় করবেন?'}
        subtitle={
          isActive
            ? `${member.name} (${member.memberNumber})-কে মূল তালিকা থেকে সরিয়ে নিষ্ক্রিয় তালিকায় রাখা হবে। তার কোনো তথ্য মুছে যাবে না এবং পরে আবার সক্রিয় করা যাবে।`
            : `${member.name} (${member.memberNumber})-কে পুনরায় মূল সক্রিয় তালিকায় ফিরিয়ে আনা হবে।`
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setConfirmStatusOpen(false)}
              disabled={statusBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => void handleToggleStatus()}
              disabled={statusBusy}
              className={`tap-scale min-h-[50px] rounded-2xl px-4 text-base font-bold text-white shadow-sm disabled:opacity-60 ${
                isActive
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-[#059669] hover:bg-[#065F46]'
              }`}
            >
              {statusBusy
                ? 'আপডেট হচ্ছে…'
                : isActive
                  ? 'হ্যাঁ, নিষ্ক্রিয় করুন'
                  : 'হ্যাঁ, সক্রিয় করুন'}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[#47635A]">
          {isActive
            ? 'এই পরিবর্তনটি যেকোনো সময় নিষ্ক্রিয় ফিল্টার থেকে গিয়ে বাতিল করে আবার সক্রিয় করা যাবে।'
            : 'সদস্যের পূর্বের সদস্য নম্বর, ছবি ও সব তথ্য আগের মতোই সংরক্ষিত থাকবে।'}
        </p>
      </BottomSheet>

      {/* Social Links Editor Sheet */}
      {canEditSocial && (
        <BottomSheet
          open={socialModalOpen}
          onClose={() => {
            if (!socialSaving) setSocialModalOpen(false);
          }}
          title="সোশ্যাল ও যোগাযোগ লিংক"
          subtitle="যে লিংকগুলো 'দেখান' অবস্থায় থাকবে, শুধু সেগুলো অন্য সদস্যরা দেখবেন।"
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
