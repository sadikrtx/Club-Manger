import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Hash,
  Link2,
  MapPin,
  QrCode,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { AuthDesktopShell } from '../components/AuthDesktopShell';
import { BrandMark } from '../components/BrandMark';
import { usePlatform } from '../context/PlatformContext';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { ALL_BD_DISTRICTS } from '../types/features2';
import {
  CLUB_TYPE_LABELS,
  parseClubJoinInput,
  type ClubCodeRecord,
  type ClubSlugRecord,
} from '../types/platform';

type JoinTab = 'search' | 'code' | 'link';

export function JoinClubPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { platformSettings, platformLogoUrl } = usePlatform();

  const initialCode = searchParams.get('code') || '';
  const initialSlug = searchParams.get('slug') || '';
  const initialInvite = searchParams.get('invite') || '';

  const [tab, setTab] = useState<JoinTab>(initialCode ? 'code' : initialInvite ? 'link' : 'search');
  const [clubs, setClubs] = useState<ClubSlugRecord[]>([]);
  const [loadingClubs, setLoadingClubs] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');

  const [codeInput, setCodeInput] = useState(initialCode);
  const [linkInput, setLinkInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [matchedClub, setMatchedClub] = useState<{
    slug: string;
    clubNameBn: string;
    clubNameEn: string;
    district: string;
    clubType?: string;
    memberCount?: number;
    clubCode?: string;
    inviteId?: string;
  } | null>(null);

  // Camera QR Scanner
  const [qrOpen, setQrOpen] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingClubs(true);
    getDocs(query(collection(db, 'clubSlugs'), where('active', '==', true), limit(100)))
      .then((snap) => {
        if (!active) return;
        const list = snap.docs.map((d) => d.data() as ClubSlugRecord);
        list.sort((a, b) => (a.clubNameBn || '').localeCompare(b.clubNameBn || '', 'bn'));
        setClubs(list);
      })
      .catch(() => {
        if (active) setClubs([]);
      })
      .finally(() => {
        if (active) setLoadingClubs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resolveCodeOrSlug = async (raw: string, explicitInvite?: string) => {
    setLookupError(null);
    setMatchedClub(null);
    const parsed = parseClubJoinInput(raw);
    const inviteId = explicitInvite || parsed.inviteId || '';

    if (!parsed.slug && !parsed.code) {
      setLookupError('সঠিক ক্লাব কোড অথবা ইনভাইট লিংক লিখুন (যেমন: KLR482 অথবা .../c/my-club)।');
      return;
    }

    setLookupBusy(true);
    try {
      if (parsed.code) {
        const codeSnap = await getDoc(doc(db, 'clubCodes', parsed.code)).catch(() => null);
        if (codeSnap?.exists()) {
          const data = codeSnap.data() as ClubCodeRecord;
          if (data.active) {
            setMatchedClub({
              slug: data.slug,
              clubNameBn: data.clubNameBn,
              clubNameEn: data.clubNameEn,
              district: data.district,
              clubType: data.clubType,
              memberCount: data.memberCount,
              clubCode: data.code,
              inviteId: inviteId || undefined,
            });
            return;
          }
        }
      }

      if (parsed.slug) {
        const slugSnap = await getDoc(doc(db, 'clubSlugs', parsed.slug)).catch(() => null);
        if (slugSnap?.exists()) {
          const data = slugSnap.data() as ClubSlugRecord;
          if (data.active) {
            setMatchedClub({
              slug: data.slug,
              clubNameBn: data.clubNameBn,
              clubNameEn: data.clubNameEn,
              district: data.district,
              clubType: data.clubType,
              memberCount: data.memberCount,
              clubCode: data.clubCode,
              inviteId: inviteId || undefined,
            });
            return;
          }
        }
      }

      setLookupError('এই কোড বা লিংকের কোনো সক্রিয় ক্লাব পাওয়া যায়নি। বানান ও লিংক যাচাই করুন।');
    } catch {
      setLookupError('ক্লাব খোঁজার সময় সমস্যা হয়েছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।');
    } finally {
      setLookupBusy(false);
    }
  };

  useEffect(() => {
    if (initialSlug) {
      void resolveCodeOrSlug(`/c/${initialSlug}`, initialInvite || undefined);
    } else if (initialCode) {
      void resolveCodeOrSlug(initialCode, initialInvite || undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!qrOpen) return;
    let cancelled = false;
    setQrError(null);
    const timer = window.setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('join-qr-reader');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decoded) => {
            if (cancelled) return;
            const parsed = parseClubJoinInput(decoded);
            if (parsed.slug) {
              const qs = parsed.inviteId ? `?invite=${encodeURIComponent(parsed.inviteId)}` : '';
              void scanner.stop().catch(() => {});
              setQrOpen(false);
              navigate(`/c/${parsed.slug}${qs}`);
            } else if (parsed.code) {
              void scanner.stop().catch(() => {});
              setQrOpen(false);
              setTab('code');
              setCodeInput(parsed.code);
              void resolveCodeOrSlug(parsed.code, parsed.inviteId);
            }
          },
          () => {
            // ignore scan frame misses
          },
        );
      } catch {
        if (!cancelled) {
          setQrError('ক্যামেরা চালু করা যায়নি। ব্রাউজার পারমিশন দিন অথবা কোড/নাম লিখে খুঁজুন।');
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        void s.stop().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrOpen]);

  const filteredClubs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return clubs.filter((c) => {
      if (districtFilter && (c.district || '').trim() !== districtFilter) return false;
      if (!q) return true;
      return (
        (c.clubNameBn || '').toLowerCase().includes(q) ||
        (c.clubNameEn || '').toLowerCase().includes(q) ||
        (c.district || '').toLowerCase().includes(q) ||
        (c.slug || '').toLowerCase().includes(q) ||
        (c.clubCode || '').toLowerCase().includes(q)
      );
    });
  }, [clubs, searchText, districtFilter]);

  const availableDistricts = useMemo(() => {
    const set = new Set<string>();
    for (const c of clubs) {
      if (c.district?.trim()) set.add(c.district.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'bn'));
  }, [clubs]);

  const handleCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    void resolveCodeOrSlug(codeInput);
  };

  const handleLinkSubmit = (e: FormEvent) => {
    e.preventDefault();
    void resolveCodeOrSlug(linkInput);
  };

  const content = (
    <div className={embedded ? 'space-y-4' : 'glass-surface mx-auto w-full max-w-3xl space-y-5 rounded-[24px] p-5 sm:p-7'}>
      {!embedded && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#47635A] hover:text-[#059669]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>হোমে ফিরুন</span>
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-[#10231C]">ক্লাবে যোগ দিন</h1>
            <p className="mt-1 text-sm text-[#47635A]">
              নাম/জেলা দিয়ে খুঁজুন, ক্লাব কোড দিন, ইনভাইট লিংক পেস্ট করুন অথবা QR স্ক্যান করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
          >
            <QrCode className="h-4 w-4" />
            <span>QR স্ক্যান করুন</span>
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F3F6F5] p-1">
        {(
          [
            ['search', 'খুঁজুন', Search],
            ['code', 'ক্লাব কোড', Hash],
            ['link', 'ইনভাইট লিংক', Link2],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setLookupError(null);
            }}
            className={`tap-scale flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition ${
              tab === key
                ? 'bg-white text-[#065F46] shadow-sm'
                : 'text-[#47635A] hover:text-[#10231C]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* Matched Club Preview (from code/link/QR) */}
      {matchedClub && (
        <div className="rounded-2xl border border-[#059669]/30 bg-[#ECFDF5]/80 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#059669]">ক্লাব পাওয়া গেছে</p>
              <h2 className="mt-0.5 text-lg font-bold text-[#065F46]">{matchedClub.clubNameBn}</h2>
              <p className="text-xs text-[#47635A]">
                {matchedClub.clubNameEn} · {matchedClub.district}
                {matchedClub.memberCount ? ` · ${toBanglaDigits(matchedClub.memberCount)} জন সদস্য` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMatchedClub(null)}
              className="rounded-lg p-1 text-[#47635A] hover:bg-white/80"
              aria-label="বন্ধ করুন"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/c/${matchedClub.slug}/apply${matchedClub.inviteId ? `?invite=${encodeURIComponent(matchedClub.inviteId)}` : ''}`}
              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46]"
            >
              <UserPlus className="h-4 w-4" />
              <span>সদস্য আবেদন করুন</span>
            </Link>
            <Link
              to={`/c/${matchedClub.slug}${matchedClub.inviteId ? `?invite=${encodeURIComponent(matchedClub.inviteId)}` : ''}`}
              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#059669]/25 bg-white px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-50"
            >
              <span>পাবলিক পেজ</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {tab === 'search' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="ক্লাবের নাম, এলাকা বা কোড লিখুন…"
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white pl-10 pr-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
              />
            </div>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
            >
              <option value="">সব জেলা</option>
              {(availableDistricts.length > 0 ? availableDistricts : ALL_BD_DISTRICTS).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {loadingClubs ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : filteredClubs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-white/60 p-6 text-center text-sm text-[#47635A]">
              এই নামে বা জেলায় কোনো ক্লাব পাওয়া যায়নি। ক্লাব কোড অথবা ইনভাইট লিংক দিয়ে চেষ্টা করুন।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredClubs.map((c) => (
                <article
                  key={c.slug}
                  className="list-card flex flex-col justify-between gap-3 rounded-[20px] p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-sm font-bold text-[#065F46]">
                      {(c.clubNameBn || 'ক').trim().charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-bold text-[#10231C]">{c.clubNameBn}</h3>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#47635A]">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>{c.district || 'বাংলাদেশ'}</span>
                        {c.clubType && (
                          <span>· {CLUB_TYPE_LABELS[c.clubType] || 'ক্লাব'}</span>
                        )}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#065F46]">
                        {typeof c.memberCount === 'number' && c.memberCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {toBanglaDigits(c.memberCount)} সদস্য
                          </span>
                        )}
                        {c.clubCode && (
                          <span className="rounded-md bg-[#F3F6F5] px-1.5 py-0.5 font-mono text-[10px] text-[#47635A]">
                            কোড: {c.clubCode}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/c/${c.slug}/apply`}
                      className="tap-scale inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
                    >
                      আবেদন করুন
                    </Link>
                    <Link
                      to={`/c/${c.slug}`}
                      className="tap-scale inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
                    >
                      বিস্তারিত
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'code' && (
        <form onSubmit={handleCodeSubmit} className="space-y-3">
          <div>
            <label htmlFor="join-club-code" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ক্লাব কোড লিখুন
            </label>
            <input
              id="join-club-code"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="যেমন: BAN482 বা ক্লাব স্লাগ"
              className="min-h-[50px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 font-mono text-base uppercase tracking-wider text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
            />
            <p className="mt-1 text-xs text-[#47635A]">
              ক্লাবের সভাপতি বা কমিটির কাছ থেকে পাওয়া ৬ অক্ষরের কোডটি এখানে লিখুন।
            </p>
          </div>
          {lookupError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{lookupError}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={lookupBusy}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>{lookupBusy ? 'খোঁজা হচ্ছে…' : 'ক্লাব খুঁজুন'}</span>
          </button>
        </form>
      )}

      {tab === 'link' && (
        <form onSubmit={handleLinkSubmit} className="space-y-3">
          <div>
            <label htmlFor="join-invite-link" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ইনভাইট লিংক পেস্ট করুন
            </label>
            <input
              id="join-invite-link"
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="https://clubmanager-bd.web.app/c/your-club"
              className="min-h-[50px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
            />
          </div>
          {lookupError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{lookupError}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={lookupBusy}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            <Link2 className="h-4 w-4" />
            <span>{lookupBusy ? 'যাচাই হচ্ছে…' : 'লিংক যাচাই করুন'}</span>
          </button>
        </form>
      )}

      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-4 text-xs text-[#47635A]">
          <span>আপনার ক্লাব এখনো এখানে নেই?</span>
          <Link
            to="/create-club"
            className="inline-flex items-center gap-1 font-bold text-[#059669] hover:underline"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>নতুন ক্লাব খুলুন</span>
          </Link>
        </div>
      )}

      {/* QR Scanner Modal */}
      {qrOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-3 rounded-[24px] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#10231C]">ক্লাব QR স্ক্যান করুন</h2>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
                aria-label="বন্ধ করুন"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div id="join-qr-reader" className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-slate-50" />
            {qrError && (
              <p className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-800">{qrError}</p>
            )}
            <p className="text-center text-xs text-[#47635A]">
              ক্লাবের QR পোস্টার ক্যামেরার সামনে ধরুন — সরাসরি সেই ক্লাবের পেজ খুলে যাবে।
            </p>
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <AuthDesktopShell
      wideForm
      clubNameBn={platformSettings.appName}
      clubNameEn="Join Your Club"
      logoUrl={platformLogoUrl}
      tagline="বাংলাদেশের যেকোনো ক্লাবে নাম, জেলা, কোড, ইনভাইট লিংক বা QR স্ক্যান করে সহজেই যোগ দিন।"
    >
      <div className="mb-3 flex items-center gap-2 lg:hidden">
        <BrandMark logoUrl={platformLogoUrl} size="sm" />
        <span className="text-sm font-bold text-[#065F46]">{platformSettings.appName}</span>
      </div>
      {content}
    </AuthDesktopShell>
  );
}
