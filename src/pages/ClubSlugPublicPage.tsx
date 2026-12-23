import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { db } from '../lib/firebase';
import { MEMBER_BLOOD_GROUPS } from '../types/club';
import { CLUB_TYPE_LABELS, type ClubSlugRecord, OWNER_CLUB_SLUG } from '../types/platform';
import { PublicApplicationPage } from './PublicApplicationPage';

/**
 * Per-club public member application route (/c/:slug).
 * Never global — each club owns its own isolated application inbox.
 */
export function ClubSlugPublicPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const cleanSlug = slug.trim().toLowerCase();

  const [clubSlugInfo, setClubSlugInfo] = useState<ClubSlugRecord | null>(null);
  const [loading, setLoading] = useState(cleanSlug !== OWNER_CLUB_SLUG);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!cleanSlug || cleanSlug === OWNER_CLUB_SLUG) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    getDoc(doc(db, 'clubSlugs', cleanSlug))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setNotFound(true);
        } else {
          const data = snap.data() as ClubSlugRecord;
          if (!data.active) {
            setNotFound(true);
          } else {
            setClubSlugInfo(data);
          }
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cleanSlug]);

  // Preserve Banbaria's exact original application flow
  if (cleanSlug === OWNER_CLUB_SLUG) {
    return <PublicApplicationPage />;
  }

  if (loading) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-surface rounded-2xl px-6 py-5 text-sm font-semibold text-[#065F46]">
          ক্লাবের তথ্য লোড হচ্ছে…
        </div>
      </div>
    );
  }

  if (notFound || !clubSlugInfo) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4">
        <div className="glass-surface w-full max-w-md rounded-[24px] p-6 text-center">
          <h1 className="text-xl font-bold text-[#10231C]">ক্লাবটি পাওয়া যায়নি</h1>
          <p className="mt-2 text-sm text-[#47635A]">
            লিংকটি সঠিক নয় অথবা ক্লাবটি বর্তমানে বন্ধ আছে।
          </p>
          <Link
            to="/"
            className="tap-scale mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>হোমে ফিরে যান</span>
          </Link>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('আপনার পূর্ণ নাম লিখুন।');
      return;
    }
    if (mobile.replace(/[^0-9]/g, '').length < 10) {
      setError('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    if (!bloodGroup) {
      setError('রক্তের গ্রুপ নির্বাচন করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const appRef = doc(collection(db, 'clubs', clubSlugInfo.clubId, 'applications'));
      await setDoc(appRef, {
        id: appRef.id,
        clubId: clubSlugInfo.clubId,
        name: name.trim().slice(0, 100),
        mobile: mobile.trim().slice(0, 30),
        email: email.trim().toLowerCase().slice(0, 128),
        bloodGroup,
        address: address.trim().slice(0, 300),
        note: note.trim().slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmitted(true);
    } catch {
      setError('আবেদন জমা দেওয়া যায়নি। একটু পর আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthDesktopShell
      wideForm
      clubNameBn={clubSlugInfo.clubNameBn}
      clubNameEn={clubSlugInfo.clubNameEn}
      tagline={`${clubSlugInfo.district} · ${CLUB_TYPE_LABELS[clubSlugInfo.clubType] || 'ক্লাব'}`}
    >
      <div className="glass-surface mx-auto w-full rounded-[24px] p-5 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BrandMark size="md" />
          <h1 className="mt-3 text-xl font-bold text-[#065F46]">
            {clubSlugInfo.clubNameBn}
          </h1>
          <p className="text-xs text-[#47635A]">
            {clubSlugInfo.district} · নতুন সদস্য আবেদন ফর্ম
          </p>
        </div>

        {submitted ? (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-bold text-[#10231C]">আবেদন জমা হয়েছে</h2>
            <p className="text-sm text-[#47635A]">
              আপনার আবেদনটি <strong>{clubSlugInfo.clubNameBn}</strong>-এর কমিটির কাছে পৌঁছে গেছে। অনুমোদনের পর যোগাযোগ করা হবে।
            </p>
            <Link
              to="/"
              className="tap-scale inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
            >
              হোমে ফিরে যান
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">পূর্ণ নাম *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">মোবাইল নম্বর *</label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">ইমেইল (ঐচ্ছিক)</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">রক্তের গ্রুপ *</label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
                >
                  <option value="">নির্বাচন করুন</option>
                  {MEMBER_BLOOD_GROUPS.map((bg) => (
                    <option key={bg.value} value={bg.value}>
                      {bg.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">ঠিকানা</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#10231C]">কেন যোগ দিতে চান (ঐচ্ছিক)</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 py-3 text-base text-[#10231C]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md hover:bg-[#065F46] disabled:opacity-60"
            >
              <Send className="h-4.5 w-4.5" />
              <span>{submitting ? 'জমা হচ্ছে…' : 'আবেদন জমা দিন'}</span>
            </button>
          </form>
        )}
      </div>
    </AuthDesktopShell>
  );
}
