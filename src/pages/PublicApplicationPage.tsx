import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  LogIn,
  Send,
  Trash2,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { usePublicClubBrand } from '../hooks/usePublicClubBrand';
import { db } from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/image';
import { isValidBdMobile, normalizeMobile, toEnglishDigits } from '../lib/members';
import { deriveClubMonogram } from '../lib/clubBranding';
import { JoinClubPage } from './JoinClubPage';
import {
  AccountStatus,
  ClubRole,
  MEMBER_BLOOD_GROUPS,
  type MemberBloodGroup,
} from '../types/club';
import {
  ApplicationStatus,
  CARD_APP_LIMITS,
  DEFAULT_APPLICATION_INTRO,
  type PublicClubInfo,
} from '../types/cardApplication';
import { OWNER_CLUB_ID } from '../types/platform';

interface ApplyFieldErrors {
  name?: string;
  mobile?: string;
  email?: string;
  bloodGroup?: string;
  address?: string;
}

const labelCls = 'mb-1.5 block text-[13px] font-semibold text-[#10231C]';

/**
 * PUBLIC new member application page (/c/:slug/apply) — NO login required.
 * Plain /apply NEVER defaults to any club; it prompts user to pick/search/scan a club first.
 */
export function PublicApplicationPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteId = searchParams.get('invite') || '';
  const { firebaseUser, profile } = useAuth();
  const { memberships, switchClub } = usePlatform();
  const effectiveSlug = slug?.trim().toLowerCase() || (searchParams.get('slug') || '').trim().toLowerCase();
  const brand = usePublicClubBrand(effectiveSlug || undefined);
  const isTenantClub = Boolean(brand.slug && !brand.isOwnerClub && brand.clubId);
  const basePrefix = brand.slug ? `/c/${brand.slug}` : '';
  const targetClubIdResolved = isTenantClub && brand.clubId
    ? brand.clubId
    : brand.isOwnerClub
      ? OWNER_CLUB_ID
      : '';
  const hasApprovedOwnerClubProfile =
    Boolean(firebaseUser) &&
    profile?.status === AccountStatus.APPROVED &&
    Boolean(profile?.role);
  const isMemberOfThisClub = Boolean(
    firebaseUser &&
      ((brand.isOwnerClub && hasApprovedOwnerClubProfile) ||
        memberships.some(
          (m) =>
            m.status === 'active' &&
            ((targetClubIdResolved && m.clubId === targetClubIdResolved) ||
              (effectiveSlug && (m.clubSlug || '').trim().toLowerCase() === effectiveSlug)),
        )),
  );
  const handleEnterOwnClub = () => {
    const enterId =
      targetClubIdResolved ||
      memberships.find(
        (m) =>
          m.status === 'active' &&
          effectiveSlug &&
          (m.clubSlug || '').trim().toLowerCase() === effectiveSlug,
      )?.clubId ||
      (brand.isOwnerClub ? OWNER_CLUB_ID : '');
    if (enterId) {
      switchClub(enterId);
      navigate(enterId === OWNER_CLUB_ID ? '/home' : '/club-app');
    }
  };

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [clubInfo, setClubInfo] = useState<PublicClubInfo | null>(null);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState<MemberBloodGroup | ''>('');
  const [address, setAddress] = useState('');
  const [profession, setProfession] = useState('');
  const [reason, setReason] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<ApplyFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!effectiveSlug || !brand.isOwnerClub) return;
    getDoc(doc(db, 'publicClubInfo', 'main'))
      .then((snap) => {
        if (snap.exists()) setClubInfo(snap.data() as PublicClubInfo);
      })
      .catch(() => {
        // Fallback to resolved brand defaults
      });
  }, [effectiveSlug, brand.isOwnerClub]);

  const inputCls = (err?: string) =>
    `w-full min-h-[50px] rounded-2xl border bg-white/95 px-4 py-2.5 text-[15px] text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
      err
        ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200'
        : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
    }`;

  if (!effectiveSlug) {
    return (
      <AuthDesktopShell
        wideForm
        clubNameBn="ক্লাব বেছে নিন"
        clubNameEn="Club Selection Required"
        tagline="আবেদন জমা দেওয়ার আগে অবশ্যই যে ক্লাবে যোগ দিতে চান সেটি নির্বাচন করুন।"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">আগে একটি ক্লাব নির্বাচন করুন</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                আবেদন ফর্ম কোনো ক্লাবে স্বয়ংক্রিয়ভাবে পাঠানো হয় না। নিচে নাম/জেলা দিয়ে খুঁজুন, ক্লাব কোড দিন অথবা QR স্ক্যান করুন।
              </p>
            </div>
          </div>
          <JoinClubPage embedded />
        </div>
      </AuthDesktopShell>
    );
  }

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const url = await compressImageToDataUrl(
        file,
        CARD_APP_LIMITS.PHOTO_DATA_URL_MAX,
        360,
      );
      setPhotoDataUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি প্রক্রিয়া করা যায়নি।');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanMobile = toEnglishDigits(mobile).trim();
    const mobileNormalized = normalizeMobile(cleanMobile);
    const cleanEmail = email.trim().toLowerCase();
    const cleanAddress = address.trim();

    const errs: ApplyFieldErrors = {};
    if (!cleanName) errs.name = 'আপনার পূর্ণ নাম লিখুন।';
    if (!isValidBdMobile(cleanMobile)) {
      errs.mobile = 'সঠিক ১১ সংখ্যার মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।';
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errs.email = 'সঠিক ইমেইল ঠিকানা লিখুন অথবা ফাঁকা রাখুন।';
    }
    if (!bloodGroup) {
      errs.bloodGroup = 'রক্তের গ্রুপ বেছে নিন অথবা "জানা নেই" নির্বাচন করুন।';
    }
    if (!cleanAddress) errs.address = 'ঠিকানা বা এলাকার নাম লিখুন।';

    setFieldErrors(errs);
    const firstErrKey = Object.keys(errs)[0];
    if (firstErrKey) {
      document.getElementById(`apply-${firstErrKey}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      return;
    }

    setSubmitting(true);
    try {
      const targetClubId = isTenantClub && brand.clubId
        ? brand.clubId
        : brand.isOwnerClub
          ? OWNER_CLUB_ID
          : '';
      if (!targetClubId) {
        setError('ক্লাবটি সঠিকভাবে শনাক্ত করা যায়নি। পুনরায় ক্লাব নির্বাচন করুন।');
        setSubmitting(false);
        return;
      }

      // Live guard: prevent self-apply if already active member/owner of this club
      if (firebaseUser) {
        if (isMemberOfThisClub) {
          setError('আপনি ইতিমধ্যেই এই ক্লাবের সদস্য। নিজের ক্লাবে নতুন করে আবেদন করা যাবে না।');
          setSubmitting(false);
          return;
        }
        const existingMemSnap = await getDoc(
          doc(db, 'clubMemberships', `${firebaseUser.uid}_${targetClubId}`),
        ).catch(() => null);
        if (existingMemSnap?.exists() && existingMemSnap.data()?.status === 'active') {
          setError('আপনি ইতিমধ্যেই এই ক্লাবের সদস্য। নিজের ক্লাবে নতুন করে আবেদন করা যাবে না।');
          setSubmitting(false);
          return;
        }
      }

      const writePendingMembershipIfSignedIn = async () => {
        if (!firebaseUser) return;
        const memRef = doc(db, 'clubMemberships', `${firebaseUser.uid}_${targetClubId}`);
        const existingMem = await getDoc(memRef).catch(() => null);
        if (existingMem?.exists() && existingMem.data()?.status === 'active') {
          return;
        }
        await setDoc(
          memRef,
          {
            id: `${firebaseUser.uid}_${targetClubId}`,
            uid: firebaseUser.uid,
            clubId: targetClubId,
            clubNameBn: (brand.nameBn || 'ক্লাব').slice(0, 140),
            clubSlug: (brand.slug || effectiveSlug).slice(0, 80),
            role: 'member',
            appliedRole: 'member',
            status: 'pending',
            approverName: 'ক্লাব সভাপতি',
            ...(inviteId ? { inviteId: inviteId.slice(0, 128) } : {}),
            updatedAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          },
          { merge: true },
        ).catch(() => {
          // non-blocking if blocked by self-apply rule
        });
      };

      if (isTenantClub && brand.clubId) {
        const appRef = doc(collection(db, 'clubs', brand.clubId, 'applications'));
        await setDoc(appRef, {
          id: appRef.id,
          clubId: brand.clubId,
          name: cleanName.slice(0, 100),
          mobile: cleanMobile.slice(0, 30),
          email: cleanEmail.slice(0, 128),
          bloodGroup,
          address: cleanAddress.slice(0, 300),
          requestedRole: ClubRole.MEMBER,
          note: [profession.trim(), reason.trim(), inviteId ? `invite:${inviteId}` : '']
            .filter(Boolean)
            .join(' · ')
            .slice(0, 500),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await writePendingMembershipIfSignedIn();
        setSubmitted(true);
        return;
      }

      const appRef = doc(collection(db, 'memberApplications'));
      const lockRef = doc(db, 'applicationPhoneLocks', mobileNormalized);
      const hasPhoto = Boolean(photoDataUrl);

      const batch = writeBatch(db);
      batch.set(lockRef, {
        mobileNormalized,
        applicationId: appRef.id,
        createdAt: serverTimestamp(),
      });
      const payload: Record<string, unknown> = {
        id: appRef.id,
        name: cleanName.slice(0, 100),
        mobile: cleanMobile.slice(0, 30),
        mobileNormalized: mobileNormalized.slice(0, 30),
        bloodGroup,
        address: cleanAddress.slice(0, 300),
        profession: profession.trim().slice(0, CARD_APP_LIMITS.PROFESSION_MAX),
        reason: reason.trim().slice(0, CARD_APP_LIMITS.REASON_MAX),
        hasPhoto,
        photoDataUrl: hasPhoto ? photoDataUrl || '' : '',
        status: ApplicationStatus.PENDING,
        reviewedBy: '',
        reviewedByName: '',
        rejectReason: '',
        createdMemberId: '',
        createdMemberNumber: '',
        requestedRole: ClubRole.MEMBER,
        assignedRole: '',
        chandaStartMonth: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanEmail) {
        payload.email = cleanEmail.slice(0, 128);
      }
      batch.set(appRef, payload);

      await batch.commit();
      await writePendingMembershipIfSignedIn();
      setSubmitted(true);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        setError(
          isMemberOfThisClub
            ? 'আপনি ইতিমধ্যেই এই ক্লাবের সদস্য। নিজের ক্লাবে আবেদন করা যাবে না।'
            : 'এই আবেদনটি গ্রহণ করা যায়নি। আপনি ইতিমধ্যেই এই ক্লাবের সদস্য হতে পারেন অথবা একই মোবাইল নম্বরে একটি আবেদন অপেক্ষমাণ আছে।',
        );
      } else {
        setError('আবেদন পাঠানো যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (brand.slug && brand.notFound) {
    return (
      <AuthDesktopShell clubNameBn={brand.nameBn} clubNameEn={brand.nameEn}>
        <div className="glass-surface mx-auto max-w-md rounded-[26px] p-6 text-center">
          <h1 className="text-xl font-bold text-[#10231C]">ক্লাবটি পাওয়া যায়নি</h1>
          <p className="mt-2 text-sm text-[#47635A]">
            আবেদন লিংকটি সঠিক নয় অথবা ক্লাবটি বর্তমানে বন্ধ আছে।
          </p>
          <Link
            to="/join"
            className="tap-scale mt-5 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
          >
            ক্লাব খুঁজুন
          </Link>
        </div>
      </AuthDesktopShell>
    );
  }

  const clubNameEn = (brand.isOwnerClub && clubInfo?.nameEn) || brand.nameEn;
  const clubNameBn = (brand.isOwnerClub && clubInfo?.nameBn) || brand.nameBn;
  const logoUrl = (brand.isOwnerClub && clubInfo?.hasLogo ? clubInfo.logoDataUrl : null) || brand.logoUrl;
  const introText =
    (brand.isOwnerClub && clubInfo?.applicationIntro?.trim()) ||
    brand.tagline ||
    DEFAULT_APPLICATION_INTRO;

  if (isMemberOfThisClub) {
    return (
      <AuthDesktopShell
        clubNameBn={clubNameBn}
        clubNameEn={clubNameEn}
        logoUrl={logoUrl}
        tagline="আপনি ইতিমধ্যেই এই ক্লাবের সদস্য।"
      >
        <div className="glass-surface mx-auto max-w-md space-y-4 rounded-[26px] p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-[#059669]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">আপনি এই ক্লাবের সদস্য</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#47635A]">
              নিজের বা বর্তমান ক্লাবে (<span className="font-bold text-[#065F46]">{clubNameBn}</span>) নতুন করে আবেদন করার প্রয়োজন নেই।
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleEnterOwnClub}
              className="tap-scale inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <LogIn className="h-4 w-4" />
              <span>ঢুকুন</span>
            </button>
            <div className="flex gap-2">
              <Link
                to={basePrefix || '/join'}
                className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C]"
              >
                ক্লাব পেজ
              </Link>
              <Link
                to="/join"
                className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#47635A]"
              >
                অন্য ক্লাব খুঁজুন
              </Link>
            </div>
          </div>
        </div>
      </AuthDesktopShell>
    );
  }

  return (
    <AuthDesktopShell
      clubNameBn={clubNameBn}
      clubNameEn={clubNameEn}
      logoUrl={logoUrl}
      tagline={introText}
      wideForm
      bottomSlot={
        !submitted ? (
          <div className="glass-nav fixed inset-x-0 bottom-0 z-40 border-t border-white/80 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mt-4 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-filter-none lg:hidden">
            <div className="mx-auto w-full max-w-[460px]">
              <button
                type="submit"
                form="public-apply-form"
                disabled={submitting}
                className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-[15px] font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'পাঠানো হচ্ছে…' : 'আবেদন জমা দিন'}</span>
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="mx-auto w-full space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={basePrefix || '/join'}
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-white bg-white/85 px-3.5 text-sm font-semibold text-[#065F46] shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>ক্লাব পেজ</span>
          </Link>
          <Link
            to="/join"
            className="tap-scale inline-flex min-h-[44px] items-center rounded-2xl px-3 text-xs font-semibold text-[#47635A] hover:text-[#065F46]"
          >
            অন্য ক্লাব বেছে নিন
          </Link>
        </div>

        {/* Locked Club Indicator */}
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs text-[#065F46]">
          <BrandMark logoUrl={logoUrl} monogram={deriveClubMonogram(clubNameEn, clubNameBn)} size="sm" className="!h-9 !w-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-bold truncate">আবেদন যাচ্ছে:{' '}{clubNameBn}</p>
            <p className="text-[11px] text-[#47635A]">
              {inviteId
                ? `আমন্ত্রণ লিংক সক্রিয়${searchParams.get('token') ? ` · কোড: ${searchParams.get('token')}` : ''}`
                : 'অনুমোদন করবেন: ক্লাবের সভাপতি / কমিটি'}
            </p>
          </div>
        </div>

        {/* Glassy Emerald Club Branding Header (mobile only — desktop uses AuthDesktopShell left panel) */}
        <header className="glass-surface overflow-hidden rounded-[26px] lg:hidden">
          <div className="bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-center text-white">
            <h1 className="text-xl font-bold text-white">নতুন সদস্য আবেদন</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-50">{introText}</p>
          </div>
        </header>

        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold text-[#065F46]">নতুন সদস্য আবেদন</h1>
          <p className="mt-1 text-sm text-[#47635A]">{introText}</p>
        </div>

        {submitted ? (
          <section className="glass-surface rounded-[26px] p-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#10231C]">
              অনুমোদন অপেক্ষমাণ — আবেদন পৌঁছেছে
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              ধন্যবাদ, <span className="font-bold text-[#10231C]">{name}</span>। আপনার আবেদনটি{' '}
              <span className="font-bold text-[#065F46]">{clubNameBn}</span>-এর সভাপতির কাছে পাঠানো হয়েছে। অনুমোদন হলেই আপনি ক্লাবে প্রবেশ করতে পারবেন।
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              {firebaseUser ? (
                <Link
                  to="/pending"
                  className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
                >
                  আবেদনের স্ট্যাটাস দেখুন
                </Link>
              ) : (
                <Link
                  to={`${basePrefix}/signup${inviteId ? `?invite=${encodeURIComponent(inviteId)}` : ''}`}
                  className="tap-scale flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
                >
                  অ্যাকাউন্ট খুলে স্ট্যাটাস দেখুন
                </Link>
              )}
              <Link
                to={`${basePrefix}/login`}
                className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#47635A]"
              >
                লগইন পেজে যান
              </Link>
            </div>
          </section>
        ) : (
          <form
            id="public-apply-form"
            onSubmit={handleSubmit}
            className="glass-surface space-y-4 rounded-[26px] p-5 lg:p-7"
            noValidate
          >
            {/* Optional Photo */}
            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-emerald-200 bg-emerald-50">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="আবেদনকারীর ছবি"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-emerald-500">
                    <Camera className="h-7 w-7" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-bold text-[#10231C]">ছবি (ঐচ্ছিক)</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="tap-scale min-h-[48px] rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-[#065F46]"
                  >
                    {photoDataUrl ? 'ছবি বদলান' : 'ছবি দিন'}
                  </button>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(null)}
                      className="tap-scale inline-flex min-h-[48px] items-center gap-1 rounded-xl bg-rose-50 px-3.5 text-xs font-bold text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>বাদ</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-[#10231C]/8 pt-3">
              <p className="mb-3 text-xs font-bold text-[#065F46]">১. ব্যক্তিগত তথ্য</p>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="apply-name" className={labelCls}>
                পূর্ণ নাম <span className="text-rose-600">*</span>
              </label>
              <input
                id="apply-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                  if (error) setError(null);
                }}
                placeholder="আপনার পূর্ণ নাম লিখুন"
                className={inputCls(fieldErrors.name)}
                maxLength={100}
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="apply-mobile" className={labelCls}>
                মোবাইল নম্বর <span className="text-rose-600">*</span>
              </label>
              <input
                id="apply-mobile"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (fieldErrors.mobile) setFieldErrors((p) => ({ ...p, mobile: undefined }));
                  if (error) setError(null);
                }}
                placeholder="01XXXXXXXXX"
                className={`${inputCls(fieldErrors.mobile)} tabular-nums`}
                maxLength={30}
              />
              {fieldErrors.mobile && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.mobile}</p>
              )}
            </div>

            <div>
              <label htmlFor="apply-email" className={labelCls}>
                ইমেইল (ঐচ্ছিক)
              </label>
              <input
                id="apply-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  if (error) setError(null);
                }}
                placeholder="আপনার ইমেইল ঠিকানা"
                className={inputCls(fieldErrors.email)}
                maxLength={128}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.email}</p>
              )}
            </div>

            <div id="apply-bloodGroup" className="lg:col-span-2">
              <label className={labelCls}>
                রক্তের গ্রুপ <span className="text-rose-600">*</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {MEMBER_BLOOD_GROUPS.map((bg) => {
                  const active = bloodGroup === bg.value;
                  const isUnknown = bg.value === 'unknown';
                  return (
                    <button
                      key={bg.value}
                      type="button"
                      onClick={() => {
                        setBloodGroup(bg.value);
                        if (fieldErrors.bloodGroup) {
                          setFieldErrors((p) => ({ ...p, bloodGroup: undefined }));
                        }
                      }}
                      className={`tap-scale min-h-[48px] min-w-[56px] rounded-xl border px-3 text-xs font-bold transition ${
                        active
                          ? isUnknown
                            ? 'border-slate-600 bg-slate-600 text-white shadow-sm'
                            : 'border-[#059669] bg-[#059669] text-white shadow-sm'
                          : fieldErrors.bloodGroup
                            ? 'border-rose-300 bg-white text-[#10231C]'
                            : 'border-[#10231C]/12 bg-white text-[#10231C]'
                      }`}
                    >
                      {bg.label}
                    </button>
                  );
                })}
              </div>
              {fieldErrors.bloodGroup && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.bloodGroup}</p>
              )}
            </div>

            <div className="border-t border-[#10231C]/8 pt-3 lg:col-span-2">
              <p className="text-xs font-bold text-[#065F46]">২. ঠিকানা ও অতিরিক্ত তথ্য</p>
            </div>

            <div>
              <label htmlFor="apply-address" className={labelCls}>
                ঠিকানা / এলাকা <span className="text-rose-600">*</span>
              </label>
              <input
                id="apply-address"
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (fieldErrors.address) setFieldErrors((p) => ({ ...p, address: undefined }));
                  if (error) setError(null);
                }}
                placeholder="পাড়া / গ্রামের নাম লিখুন"
                className={inputCls(fieldErrors.address)}
                maxLength={300}
              />
              {fieldErrors.address && (
                <p className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.address}</p>
              )}
            </div>

            <div>
              <label htmlFor="apply-profession" className={labelCls}>
                পেশা / শ্রেণি (ঐচ্ছিক)
              </label>
              <input
                id="apply-profession"
                type="text"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                placeholder="শিক্ষার্থী / পেশা"
                className={inputCls()}
                maxLength={CARD_APP_LIMITS.PROFESSION_MAX}
              />
            </div>

            <div>
              <p className={labelCls}>আবেদনের ধরন</p>
              <div className="flex min-h-[48px] items-center rounded-2xl border border-emerald-200 bg-emerald-50/75 px-3.5 text-xs font-semibold text-[#065F46]">
                সাধারণ সদস্য — অনুমোদনের পর ক্লাব কর্তৃপক্ষ পদবি দেবেন
              </div>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="apply-reason" className={labelCls}>
                কেন সদস্য হতে চান (ঐচ্ছিক)
              </label>
              <textarea
                id="apply-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="সংক্ষেপে লিখুন"
                className={`${inputCls()} min-h-[88px]`}
                maxLength={CARD_APP_LIMITS.REASON_MAX}
              />
            </div>

            </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="hidden lg:block lg:pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-[15px] font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? 'পাঠানো হচ্ছে…' : 'আবেদন জমা দিন'}</span>
              </button>
            </div>

            <p className="text-center text-xs text-[#47635A]">
              ইতিমধ্যে অ্যাকাউন্ট আছে?{' '}
              <Link to={`${basePrefix}/login`} className="inline-flex min-h-[40px] items-center font-bold text-[#065F46] underline">
                লগইন করুন
              </Link>
            </p>
          </form>
        )}
      </div>
    </AuthDesktopShell>
  );
}
