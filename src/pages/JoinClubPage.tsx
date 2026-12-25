import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  ArrowRight,
  Hash,
  Link2,
  QrCode,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
} from '../components/AuthDesktopShell';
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

type JoinTab = 'search' | 'code' | 'link' | 'qr';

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

  const [qrActive, setQrActive] = useState(false);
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
      setLookupError('সঠিক ক্লাব কোড বা ইনভাইট লিংক লিখুন।');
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

      setLookupError('এই কোড বা লিংকের কোনো ক্লাব পাওয়া যায়নি।');
    } catch {
      setLookupError('ক্লাব খোঁজা যায়নি। আবার চেষ্টা করুন।');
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
    if (tab !== 'qr' || !qrActive) return;
    let cancelled = false;
    setQrError(null);
    const timer = window.setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('join-qr-reader');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 210, height: 210 } },
          (decoded) => {
            if (cancelled) return;
            const parsed = parseClubJoinInput(decoded);
            if (parsed.slug) {
              const qs = parsed.inviteId ? `?invite=${encodeURIComponent(parsed.inviteId)}` : '';
              void scanner.stop().catch(() => {});
              setQrActive(false);
              navigate(`/c/${parsed.slug}${qs}`);
            } else if (parsed.code) {
              void scanner.stop().catch(() => {});
              setQrActive(false);
              setTab('code');
              setCodeInput(parsed.code);
              void resolveCodeOrSlug(parsed.code, parsed.inviteId);
            }
          },
          () => {},
        );
      } catch {
        if (!cancelled) {
          setQrError('ক্যামেরা চালু করা যায়নি। কোড বা নাম দিয়ে খুঁজুন।');
          setQrActive(false);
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
  }, [tab, qrActive]);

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

  const body = (
    <div className="space-y-4">
      {!embedded && (
        <AuthGateHeader
          role="join"
          title="ক্লাবে যোগ দিন"
          subtitle="নাম, কোড, লিংক বা QR দিয়ে খুঁজুন"
          brandName={platformSettings.appName}
          logoUrl={platformLogoUrl}
        />
      )}

      {/* ONE 4-way Segmented Control: Search / Code / Invite / QR */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F3F6F5] p-1" role="tablist">
        {(
          [
            ['search', 'খুঁজুন', Search],
            ['code', 'কোড', Hash],
            ['link', 'লিংক', Link2],
            ['qr', 'QR', QrCode],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(key);
                setLookupError(null);
                if (key !== 'qr') setQrActive(false);
              }}
              className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {matchedClub && (
        <div className="rounded-xl border border-[#059669]/30 bg-emerald-50/75 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-[#065F46]">{matchedClub.clubNameBn}</h2>
              <p className="mt-0.5 text-xs text-[#47635A]">
                {matchedClub.district}
                {matchedClub.memberCount ? ` · ${toBanglaDigits(matchedClub.memberCount)} সদস্য` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMatchedClub(null)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-white/80"
              aria-label="বন্ধ করুন"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-2">
            <Link
              to={`/c/${matchedClub.slug}/apply${matchedClub.inviteId ? `?invite=${encodeURIComponent(matchedClub.inviteId)}` : ''}`}
              className="tap-scale inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
            >
              <UserPlus className="h-4 w-4" />
              <span>আবেদন করুন</span>
            </Link>
            <Link
              to={`/c/${matchedClub.slug}${matchedClub.inviteId ? `?invite=${encodeURIComponent(matchedClub.inviteId)}` : ''}`}
              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <span>দেখুন</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {tab === 'search' && (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="ক্লাবের নাম বা জেলা লিখুন…"
                className="min-h-[44px] w-full rounded-xl border border-[#10231C]/15 bg-white pl-10 pr-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
              />
            </div>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label="জেলা"
              className="min-h-[44px] rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none sm:w-36"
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
            <div className="divide-y divide-[#10231C]/8 rounded-xl border border-[#10231C]/10 bg-white">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 animate-pulse rounded-lg bg-slate-100" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200" />
                      <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
                    </div>
                  </div>
                  <div className="h-8 w-16 animate-pulse rounded-lg bg-slate-100" />
                </div>
              ))}
            </div>
          ) : filteredClubs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#10231C]/15 px-4 py-6 text-center text-xs text-[#47635A]">
              কোনো ক্লাব পাওয়া যায়নি।
            </p>
          ) : (
            <div className="max-h-[300px] divide-y divide-[#10231C]/8 overflow-y-auto rounded-xl border border-[#10231C]/10 bg-white">
              {filteredClubs.map((c) => (
                <div
                  key={c.slug}
                  className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-[#F8FAF9]"
                >
                  <Link to={`/c/${c.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-sm font-bold text-[#065F46]">
                      {(c.clubNameBn || 'ক').trim().charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C]">{c.clubNameBn}</p>
                      <p className="truncate text-xs text-[#47635A]">
                        {c.district || 'বাংলাদেশ'}
                        {c.clubType ? ` · ${CLUB_TYPE_LABELS[c.clubType] || 'ক্লাব'}` : ''}
                      </p>
                    </div>
                  </Link>
                  <Link
                    to={`/c/${c.slug}/apply`}
                    className="inline-flex min-h-[36px] shrink-0 items-center rounded-lg bg-[#059669] px-3 text-xs font-semibold text-white hover:bg-[#065F46]"
                  >
                    আবেদন
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'code' && (
        <form onSubmit={handleCodeSubmit} className="space-y-3">
          <div>
            <label htmlFor="join-club-code" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ক্লাব কোড
            </label>
            <input
              id="join-club-code"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="যেমন: KLR482"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 font-mono text-sm uppercase tracking-wider text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
            />
          </div>
          {lookupError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{lookupError}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={lookupBusy}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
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
              ইনভাইট লিংক
            </label>
            <input
              id="join-invite-link"
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="https://clubmanager-bd.web.app/c/club-name"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
            />
          </div>
          {lookupError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{lookupError}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={lookupBusy}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            <Link2 className="h-4 w-4" />
            <span>{lookupBusy ? 'যাচাই হচ্ছে…' : 'লিংক যাচাই করুন'}</span>
          </button>
        </form>
      )}

      {tab === 'qr' && (
        <div className="space-y-3">
          {qrActive ? (
            <div className="space-y-2.5">
              <div
                id="join-qr-reader"
                className="overflow-hidden rounded-xl border border-[#10231C]/10 bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setQrActive(false)}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#10231C]/15 bg-white text-xs font-semibold text-[#47635A] hover:bg-[#F3F6F5]"
              >
                স্ক্যান বন্ধ করুন
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] p-5 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-[#065F46]">
                <QrCode className="h-6 w-6" />
              </div>
              <p className="text-xs text-[#47635A]">ক্লাবের QR কোড ক্যামেরা দিয়ে স্ক্যান করুন।</p>
              <button
                type="button"
                onClick={() => setQrActive(true)}
                className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-semibold text-white hover:bg-[#065F46]"
              >
                <QrCode className="h-4 w-4" />
                <span>ক্যামেরা চালু করুন</span>
              </button>
            </div>
          )}
          {qrError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {qrError}
            </p>
          )}
        </div>
      )}

      {!embedded && (
        <div className="border-t border-[#10231C]/10 pt-4 text-center text-xs text-[#47635A]">
          নতুন ক্লাব খুলবেন?{' '}
          <Link to="/create-club" className="font-semibold text-[#059669] hover:underline">
            ক্লাব তৈরি করুন
          </Link>
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <AuthDesktopShell
      variant="join"
      clubNameBn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline="নাম, কোড, লিংক বা QR দিয়ে সরাসরি ক্লাবে যুক্ত হন।"
    >
      <AuthGateCard variant="join">{body}</AuthGateCard>
    </AuthDesktopShell>
  );
}
