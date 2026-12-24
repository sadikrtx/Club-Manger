import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CalendarHeart,
  CheckCircle2,
  Copy,
  Download,
  Images,
  MessageCircle,
  QrCode,
  Send,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { collection, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { BottomSheet } from '../components/BottomSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import { db } from '../lib/firebase';
import { buildWhatsAppShareUrl } from '../lib/share';
import { MEMBER_BLOOD_GROUPS } from '../types/club';
import { CLUB_TYPE_LABELS, type ClubSlugRecord, OWNER_CLUB_SLUG } from '../types/platform';
import { PublicApplicationPage } from './PublicApplicationPage';

interface PublicClubSnapshot {
  clubNameBn: string;
  clubNameEn?: string;
  district?: string;
  about?: string;
  logoUrl?: string;
  coverUrl?: string;
  committee?: Array<{ name: string; roleLabel: string; photoUrl?: string }>;
  upcomingEvents?: Array<{ name: string; date: string; place?: string }>;
  gallery?: Array<{ title: string; imageUrl: string }>;
  achievements?: Array<{ title: string; recipientName: string; awardedDate: string }>;
  sponsors?: Array<{ name: string; logoDataUrl?: string }>;
}

/**
 * Per-club public showcase & member application route (/c/:slug).
 * Strictly zero private data (no mobile, email, address, money, chat, or notes).
 */
export function ClubSlugPublicPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const cleanSlug = slug.trim().toLowerCase();

  const [clubSlugInfo, setClubSlugInfo] = useState<ClubSlugRecord | null>(null);
  const [snapshot, setSnapshot] = useState<PublicClubSnapshot | null>(null);
  const [loading, setLoading] = useState(cleanSlug !== OWNER_CLUB_SLUG);
  const [notFound, setNotFound] = useState(false);

  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const pageUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/c/${cleanSlug}` : `/c/${cleanSlug}`;

  useEffect(() => {
    if (!cleanSlug || cleanSlug === OWNER_CLUB_SLUG) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    Promise.all([
      getDoc(doc(db, 'clubSlugs', cleanSlug)),
      getDoc(doc(db, 'publicClubPages', cleanSlug)).catch(() => null),
    ])
      .then(([slugSnap, pubSnap]) => {
        if (!active) return;
        if (pubSnap && pubSnap.exists()) {
          setSnapshot(pubSnap.data() as PublicClubSnapshot);
        }
        if (!slugSnap.exists()) {
          setNotFound(true);
        } else {
          const data = slugSnap.data() as ClubSlugRecord;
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

  useEffect(() => {
    if (!qrOpen || qrDataUrl) return;
    let active = true;
    void QRCode.toDataURL(pageUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#065F46', light: '#FFFFFF' },
    }).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [qrOpen, qrDataUrl, pageUrl]);

  // Preserve Banbaria's exact original application flow if not explicitly published snapshot
  if (cleanSlug === OWNER_CLUB_SLUG) {
    return <PublicApplicationPage />;
  }

  if (loading) {
    return (
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-lg items-center px-4 py-8">
        <div className="w-full">
          <SkeletonCards count={2} />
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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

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

  const titleBn = snapshot?.clubNameBn || clubSlugInfo.clubNameBn;
  const titleEn = snapshot?.clubNameEn || clubSlugInfo.clubNameEn;
  const district = snapshot?.district || clubSlugInfo.district;

  return (
    <AuthDesktopShell
      wideForm
      clubNameBn={titleBn}
      clubNameEn={titleEn}
      tagline={`${district} · ${CLUB_TYPE_LABELS[clubSlugInfo.clubType] || 'ক্লাব'}`}
    >
      <div className="space-y-5">
        {/* Club Hero & Share Controls */}
        <section className="glass-surface overflow-hidden rounded-[24px] text-center">
          {snapshot?.coverUrl && (
            <img src={snapshot.coverUrl} alt={titleBn} className="h-44 w-full object-cover" />
          )}
          <div className="space-y-4 p-5 sm:p-7">
            <div className="flex flex-col items-center">
              <BrandMark logoUrl={snapshot?.logoUrl} size="md" />
              <h1 className="mt-3 text-2xl font-bold text-[#065F46]">{titleBn}</h1>
              <p className="text-xs text-[#47635A]">{titleEn} · {district}</p>
              {snapshot?.about && (
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#10231C]">
                  {snapshot.about}
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <a
                href="#join-club-form"
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
              >
                <UserPlus className="h-4 w-4" />
                <span>সদস্য হিসেবে যোগ দিন</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-4 text-xs font-bold text-[#065F46]"
              >
                <Copy className="h-4 w-4" />
                <span>{copied ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
              </button>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#065F46]"
              >
                <QrCode className="h-4 w-4" />
                <span>QR কোড</span>
              </button>
              <a
                href={buildWhatsAppShareUrl(`${titleBn}-এর পাবলিক পেজ ও সদস্য আবেদন: ${pageUrl}`)}
                target="_blank"
                rel="noreferrer"
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#065F46]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </section>

        {/* Public Committee (Name, Role, Photo ONLY — ZERO private fields) */}
        {snapshot?.committee && snapshot.committee.length > 0 && (
          <section className="glass-surface rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">কমিটি পরিচিতি</h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {snapshot.committee.map((m, idx) => (
                <div
                  key={`${m.name}_${idx}`}
                  className="flex items-center gap-3 rounded-2xl border border-[#10231C]/8 bg-white/80 p-3"
                >
                  {m.photoUrl ? (
                    <img src={m.photoUrl} alt={m.name} className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-[#065F46]">
                      {(m.name[0] || '?').toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                    <p className="text-xs font-semibold text-[#065F46]">{m.roleLabel}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Upcoming Public Events */}
        {snapshot?.upcomingEvents && snapshot.upcomingEvents.length > 0 && (
          <section className="glass-surface rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CalendarHeart className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">আসন্ন অনুষ্ঠান</h2>
            </div>
            <div className="space-y-2">
              {snapshot.upcomingEvents.map((ev, idx) => (
                <div key={`${ev.name}_${idx}`} className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3.5">
                  <p className="text-sm font-bold text-[#10231C]">{ev.name}</p>
                  <p className="text-xs text-[#47635A]">
                    {ev.date}{ev.place ? ` · ${ev.place}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Public Gallery Highlights */}
        {snapshot?.gallery && snapshot.gallery.length > 0 && (
          <section className="glass-surface rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Images className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">গ্যালারি ঝলক</h2>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {snapshot.gallery.slice(0, 6).map((g, idx) => (
                <div key={`${g.title}_${idx}`} className="overflow-hidden rounded-2xl border border-[#10231C]/8 bg-white">
                  <img src={g.imageUrl} alt={g.title} className="h-28 w-full object-cover" />
                  {g.title && (
                    <p className="truncate px-2.5 py-1.5 text-[11px] font-semibold text-[#10231C]">
                      {g.title}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Public Achievements & Sponsors */}
        {snapshot?.achievements && snapshot.achievements.length > 0 && (
          <section className="glass-surface rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">অর্জন ও সম্মাননা</h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {snapshot.achievements.map((aw, idx) => (
                <div key={`${aw.title}_${idx}`} className="rounded-2xl border border-[#10231C]/8 bg-white/80 p-3">
                  <p className="text-sm font-bold text-[#10231C]">{aw.title}</p>
                  <p className="text-xs text-[#47635A]">
                    {aw.recipientName}{aw.awardedDate ? ` · ${aw.awardedDate}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {snapshot?.sponsors && snapshot.sponsors.length > 0 && (
          <section className="glass-surface rounded-[24px] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">সহযোগী স্পন্সর</h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {snapshot.sponsors.map((sp, idx) => (
                <div
                  key={`${sp.name}_${idx}`}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#10231C]/10 bg-white px-3.5 py-2 text-xs font-bold text-[#10231C]"
                >
                  {sp.logoDataUrl && (
                    <img src={sp.logoDataUrl} alt={sp.name} className="h-5 w-5 rounded object-cover" />
                  )}
                  <span>{sp.name}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Member Application Form */}
        <section id="join-club-form" className="glass-surface rounded-[24px] p-5 sm:p-8">
          <h2 className="text-center text-lg font-bold text-[#065F46]">
            নতুন সদস্য আবেদন ফর্ম
          </h2>
          {submitted ? (
            <div className="mt-6 space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[#059669]">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-[#10231C]">আবেদন জমা হয়েছে</h3>
              <p className="text-sm text-[#47635A]">
                আপনার আবেদনটি <strong>{titleBn}</strong>-এর কমিটির কাছে পৌঁছে গেছে।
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
        </section>
      </div>

      <BottomSheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="পাবলিক পেজ QR"
        subtitle={titleBn}
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto inline-flex flex-col items-center rounded-3xl border border-[#059669]/20 bg-white p-5">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="ক্লাব QR কোড" className="h-52 w-52 rounded-xl" />
            ) : (
              <p className="py-20 text-xs text-[#47635A]">QR তৈরি হচ্ছে…</p>
            )}
            <p className="mt-2 max-w-[240px] truncate text-xs text-[#47635A]">{pageUrl}</p>
          </div>
          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`${cleanSlug}-qr.png`}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white"
            >
              <Download className="h-4 w-4" />
              <span>QR ডাউনলোড</span>
            </a>
          )}
        </div>
      </BottomSheet>
    </AuthDesktopShell>
  );
}
