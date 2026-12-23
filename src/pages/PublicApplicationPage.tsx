import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Send,
  Trash2,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/image';
import { normalizeMobile, toEnglishDigits } from '../lib/members';
import {
  MEMBER_BLOOD_GROUPS,
  type MemberBloodGroup,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import {
  ApplicationStatus,
  CARD_APP_LIMITS,
  DEFAULT_APPLICATION_INTRO,
  type PublicClubInfo,
} from '../types/cardApplication';

const inputCls =
  'w-full min-h-[48px] rounded-2xl border border-[#10231C]/12 bg-white px-4 py-2.5 text-[15px] text-[#10231C] placeholder:text-[#5B7068]/70 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';

const labelCls = 'mb-1.5 block text-[13px] font-semibold text-[#10231C]';

/**
 * PUBLIC new member application page (/apply) — NO login required.
 * Enforces 1 pending application per phone number atomically via applicationPhoneLocks.
 */
export function PublicApplicationPage() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [clubInfo, setClubInfo] = useState<PublicClubInfo | null>(null);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [bloodGroup, setBloodGroup] = useState<MemberBloodGroup>('O+');
  const [address, setAddress] = useState('');
  const [profession, setProfession] = useState('');
  const [reason, setReason] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    getDoc(doc(db, 'publicClubInfo', 'main'))
      .then((snap) => {
        if (snap.exists()) setClubInfo(snap.data() as PublicClubInfo);
      })
      .catch(() => {
        // Fallback to official defaults if not initialized yet
      });
  }, []);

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
    const cleanAddress = address.trim();

    if (!cleanName) {
      setError('আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (mobileNormalized.length < 6) {
      setError('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    if (!cleanAddress) {
      setError('ঠিকানা বা এলাকার নাম লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const appRef = doc(collection(db, 'memberApplications'));
      const lockRef = doc(db, 'applicationPhoneLocks', mobileNormalized);
      const hasPhoto = Boolean(photoDataUrl);

      const batch = writeBatch(db);
      batch.set(lockRef, {
        mobileNormalized,
        applicationId: appRef.id,
        createdAt: serverTimestamp(),
      });
      batch.set(appRef, {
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
        assignedRole: '',
        chandaStartMonth: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setSubmitted(true);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        setError(
          'এই মোবাইল নম্বর দিয়ে ইতিমধ্যেই একটি আবেদন অপেক্ষমাণ আছে। কমিটি যাচাই করে জানাবে।',
        );
      } else {
        setError('আবেদন পাঠানো যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const clubNameEn = clubInfo?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const clubNameBn = clubInfo?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const hasLogo = Boolean(clubInfo?.hasLogo && clubInfo?.logoDataUrl);
  const introText = clubInfo?.applicationIntro?.trim() || DEFAULT_APPLICATION_INTRO;

  return (
    <div className="relative z-10 min-h-dvh px-4 py-6">
      <div className="mx-auto w-full max-w-[440px] space-y-4">
        {/* Club Branding Header */}
        <header className="overflow-hidden rounded-[26px] bg-gradient-to-br from-[#0f2964] via-[#0b4f7a] to-[#057a55] p-5 text-center text-white shadow-lg">
          {hasLogo && clubInfo?.logoDataUrl && (
            <img
              src={clubInfo.logoDataUrl}
              alt={clubNameEn}
              className="mx-auto mb-3 h-16 w-16 rounded-full bg-white object-cover ring-4 ring-white/80"
            />
          )}
          <p className="text-base font-bold leading-snug text-white">{clubNameEn}</p>
          <p className="mt-0.5 text-sm font-semibold text-emerald-100">{clubNameBn}</p>
          <h1 className="mt-3 text-xl font-bold text-white">নতুন সদস্য আবেদন</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-blue-100">{introText}</p>
        </header>

        {submitted ? (
          <section className="rounded-[26px] border border-emerald-200 bg-white/95 p-6 text-center shadow-lg">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#10231C]">
              আবেদন পৌঁছেছে, কমিটি যাচাই করে জানাবে
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              ধন্যবাদ, <span className="font-bold text-[#10231C]">{name}</span>। আপনার আবেদনটি কমিটির কাছে পাঠানো হয়েছে। যাচাই সম্পন্ন হলে আপনার নম্বরে যোগাযোগ করা হবে।
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                to="/login"
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-blue-700 px-4 text-sm font-bold text-white"
              >
                লগইন পেজে যান
              </Link>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-[26px] border border-white bg-white/95 p-5 shadow-lg"
          >
            {/* Optional Photo */}
            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-blue-200 bg-blue-50">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="আবেদনকারীর ছবি"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-blue-400">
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
                    className="min-h-[42px] rounded-xl bg-blue-50 px-3.5 text-xs font-bold text-blue-800 border border-blue-200"
                  >
                    {photoDataUrl ? 'ছবি বদলান' : 'ছবি দিন'}
                  </button>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(null)}
                      className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-rose-50 px-3 text-xs font-bold text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>বাদ</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className={labelCls}>পূর্ণ নাম *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: মো. রাহিম আহমেদ"
                className={inputCls}
                maxLength={100}
              />
            </div>

            <div>
              <label className={labelCls}>মোবাইল নম্বর *</label>
              <input
                type="tel"
                inputMode="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="যেমন: 017XXXXXXXX"
                className={inputCls}
                maxLength={30}
              />
            </div>

            <div>
              <label className={labelCls}>রক্তের গ্রুপ *</label>
              <div className="grid grid-cols-3 gap-2">
                {MEMBER_BLOOD_GROUPS.map((bg) => (
                  <button
                    key={bg.value}
                    type="button"
                    onClick={() => setBloodGroup(bg.value)}
                    className={`min-h-[46px] rounded-2xl border text-sm font-bold transition ${
                      bloodGroup === bg.value
                        ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                        : 'border-[#10231C]/12 bg-white text-[#10231C]'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className={labelCls}>ঠিকানা / এলাকা *</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="যেমন: বানবাড়িয়া পূর্বপাড়া"
                className={inputCls}
                maxLength={300}
              />
            </div>

            <div>
              <label className={labelCls}>পেশা / শ্রেণি (ঐচ্ছিক)</label>
              <input
                type="text"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                placeholder="যেমন: একাদশ শ্রেণি / শিক্ষার্থী"
                className={inputCls}
                maxLength={CARD_APP_LIMITS.PROFESSION_MAX}
              />
            </div>

            <div>
              <label className={labelCls}>কেন সদস্য হতে চান (ঐচ্ছিক)</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="যেমন: এলাকার সামাজিক ও খেলাধুলার কাজে যুক্ত হতে চাই"
                className={`${inputCls} min-h-[88px]`}
                maxLength={CARD_APP_LIMITS.REASON_MAX}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 px-5 text-[15px] font-bold text-white shadow-sm disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'পাঠানো হচ্ছে…' : 'আবেদন জমা দিন'}</span>
            </button>

            <p className="text-center text-xs text-[#5B7068]">
              ইতিমধ্যে অ্যাকাউন্ট আছে?{' '}
              <Link to="/login" className="font-bold text-blue-700">
                লগইন করুন
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
