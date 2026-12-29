import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckSquare, IdCard, Printer, Search, Square, X } from 'lucide-react';
import QRCode from 'qrcode';
import { AccessDeniedPage } from '../components/AccessDeniedPage';
import { MemberIdCardFront } from '../components/MemberIdCard';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { useRoleView } from '../context/RoleViewContext';
import { formatDateUnified, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { useClubIdCardTheme } from '../lib/idCardTheme';
import { canAccessRoute } from '../lib/rolePermissions';
import { matchesAllWords } from '../lib/search';
import { MemberStatus, OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';
import { OWNER_CLUB_SLUG } from '../types/platform';

type CertTemplateKey = 'membership' | 'best_player' | 'volunteer' | 'blood_donor';
type SheetPrintSize = 'id' | 'a4';

const CERT_TEMPLATES: Record<CertTemplateKey, { label: string; title: string; subtitle: string; bodyPrefix: string; bodySuffix: string }> = {
  membership: {
    label: 'সদস্যপদ সনদ',
    title: 'সদস্যপদ সনদপত্র',
    subtitle: 'MEMBERSHIP CERTIFICATE',
    bodyPrefix: 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে,',
    bodySuffix: 'আমাদের ক্লাবের একজন নিবন্ধিত ও সম্মানিত সক্রিয় সদস্য হিসেবে ক্লাবের গঠনতন্ত্র মেনে সকল কার্যক্রমে অংশগ্রহণ করছেন।',
  },
  best_player: {
    label: 'সেরা খেলোয়াড়',
    title: 'সেরা খেলোয়াড় সম্মাননা',
    subtitle: 'PLAYER EXCELLENCE AWARD',
    bodyPrefix: 'গৌরবময় ক্রীড়া নৈপুণ্য ও দলীয় শৃঙ্খলার স্বীকৃতিস্বরূপ',
    bodySuffix: 'কে ক্লাবের পক্ষ থেকে এই বিশেষ সম্মাননা স্মারক ও প্রশংসাপত্র প্রদান করা হলো।',
  },
  volunteer: {
    label: 'স্বেচ্ছাসেবী সম্মাননা',
    title: 'স্বেচ্ছাসেবী প্রশংসাপত্র',
    subtitle: 'VOLUNTEER APPRECIATION',
    bodyPrefix: 'সামাজিক উন্নয়ন ও ক্লাবের মানবিক কর্মসূচিতে নিবেদিতপ্রাণ অবদানের জন্য',
    bodySuffix: 'কে আন্তরিক কৃতজ্ঞতা ও প্রশংসাপত্র প্রদান করা হলো।',
  },
  blood_donor: {
    label: 'রক্তদান সম্মাননা',
    title: 'মানবিক রক্তদান সম্মাননা',
    subtitle: 'BLOOD DONATION HONOR',
    bodyPrefix: 'জীবন বাঁচানোর মহান উদ্যোগে স্বেচ্ছায় রক্তদান করার জন্য',
    bodySuffix: 'কে আমাদের ক্লাবের পক্ষ থেকে সশ্রদ্ধ অভিবাদন ও সম্মাননা প্রদান করা হলো।',
  },
};

export function CertificatesIdPage() {
  const { clubProfile, clubLogoUrl } = useAuth();
  const { activeClub } = usePlatform();
  const { isDemo } = useDemoMode();
  const { effectiveRole } = useRoleView();
  const { members, photoMap } = useMembers();
  const canViewCertificates = canAccessRoute(effectiveRole, '/certificates');
  const cardTheme = useClubIdCardTheme(activeClub?.slug || OWNER_CLUB_SLUG, isDemo);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  const [tab, setTab] = useState<'certificate' | 'id_sheet'>('id_sheet');
  const [templateKey, setTemplateKey] = useState<CertTemplateKey>('membership');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [issueDate, setIssueDate] = useState(getLocalTodayIso());
  const [signPresident, setSignPresident] = useState('সভাপতি');
  const [signSecretary, setSignSecretary] = useState('সাধারণ সম্পাদক');

  // Bulk ID Sheet
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [printSize, setPrintSize] = useState<SheetPrintSize>('a4');
  const [visibleCards, setVisibleCards] = useState(12);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const qrRequestedRef = useRef<Set<string>>(new Set());

  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const hasLogo = Boolean(clubProfile?.hasLogo && clubLogoUrl);
  const clubCode = activeClub?.clubCode || '';
  const tpl = CERT_TEMPLATES[templateKey];

  useEffect(() => {
    if (selectedMemberId) {
      const m = activeMembers.find((item) => item.id === selectedMemberId);
      if (m) setRecipientName(m.name);
    }
  }, [selectedMemberId, activeMembers]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return activeMembers;
    return activeMembers.filter((m) =>
      matchesAllWords(
        [m.name, m.memberNumber, m.mobile, m.bloodGroup, m.address, m.role].filter(Boolean).join(' '),
        q,
      ),
    );
  }, [activeMembers, searchQuery]);

  const sheetMembers = useMemo(() => {
    const base =
      selectedIds.length === 0
        ? filteredMembers
        : filteredMembers.filter((m) => selectedIds.includes(m.id));
    return base.slice(0, 60);
  }, [filteredMembers, selectedIds]);

  const renderedSheetMembers = useMemo(
    () => (selectedIds.length > 0 ? sheetMembers : sheetMembers.slice(0, visibleCards)),
    [sheetMembers, selectedIds.length, visibleCards],
  );

  useEffect(() => {
    if (tab !== 'id_sheet') return;
    const missing = renderedSheetMembers.filter((m) => !qrRequestedRef.current.has(m.id));
    if (missing.length === 0) return;
    missing.forEach((m) => qrRequestedRef.current.add(m.id));
    let cancelled = false;
    void (async () => {
      for (let i = 0; i < missing.length; i += 6) {
        if (cancelled) {
          // Allow unstarted members to retry if the effect restarts (e.g. tab switch)
          missing.slice(i).forEach((m) => qrRequestedRef.current.delete(m.id));
          return;
        }
        const batch = missing.slice(i, i + 6);
        const entries = await Promise.all(
          batch.map(async (m) => {
            try {
              const url = `${window.location.origin}/verify?member=${encodeURIComponent(m.memberNumber)}`;
              const dataUrl = await QRCode.toDataURL(url, {
                width: 240,
                margin: 2,
                errorCorrectionLevel: 'M',
                color: { dark: '#0F172A', light: '#FFFFFF' },
              });
              return [m.id, dataUrl] as const;
            } catch {
              return null;
            }
          }),
        );
        if (cancelled) {
          missing.slice(i).forEach((m) => qrRequestedRef.current.delete(m.id));
          return;
        }
        const patch: Record<string, string> = {};
        for (const item of entries) {
          if (item) patch[item[0]] = item[1];
        }
        if (Object.keys(patch).length > 0) {
          setQrMap((prev) => ({ ...prev, ...patch }));
        }
        await new Promise((r) => window.setTimeout(r, 0));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, renderedSheetMembers]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (!canViewCertificates) {
    return <AccessDeniedPage pathname="/certificates" />;
  }

  return (
    <div className="space-y-4 pb-10">
      {tab === 'id_sheet' && (
        <style>{`
          @media print {
            ${
              printSize === 'id'
                ? `@page { size: 85mm 55mm; margin: 0; }`
                : `@page { size: A4 portrait; margin: 10mm; }`
            }
            .id-sheet-print-grid {
              ${
                printSize === 'id'
                  ? `display: block !important;`
                  : `display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 6mm !important;`
              }
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .id-sheet-print-item {
              ${
                printSize === 'id'
                  ? `width: 85mm !important; height: 55mm !important; page-break-after: always !important; break-after: page !important; overflow: hidden !important;`
                  : `break-inside: avoid !important; page-break-inside: avoid !important;`
              }
            }
            .id-sheet-print-item:last-child {
              page-break-after: auto !important;
              break-after: auto !important;
            }
            ${
              printSize === 'id'
                ? `.id-sheet-print-item > div { width: 85mm !important; height: 55mm !important; border-radius: 0 !important; box-shadow: none !important; }`
                : `.id-sheet-print-item > div { box-shadow: none !important; }`
            }
          }
        `}</style>
      )}

      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1 sm:w-72">
          <button
            type="button"
            onClick={() => setTab('id_sheet')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
              tab === 'id_sheet' ? 'bg-white text-[#064E3B] shadow-xs' : 'text-[#47635A]'
            }`}
          >
            <IdCard className="h-4 w-4" />
            <span>সদস্য ID কার্ড</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('certificate')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
              tab === 'certificate' ? 'bg-white text-[#064E3B] shadow-xs' : 'text-[#47635A]'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>সনদপত্র</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'id_sheet' && (
            <div className="inline-flex rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-0.5">
              <button
                type="button"
                onClick={() => setPrintSize('id')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                  printSize === 'id' ? 'bg-white text-[#064E3B] shadow-xs' : 'text-[#47635A]'
                }`}
              >
                ৮৫×৫৫ মিমি
              </button>
              <button
                type="button"
                onClick={() => setPrintSize('a4')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                  printSize === 'a4' ? 'bg-white text-[#064E3B] shadow-xs' : 'text-[#47635A]'
                }`}
              >
                A4
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#053D2E]"
          >
            <Printer className="h-4 w-4" />
            <span>প্রিন্ট / PDF</span>
          </button>
        </div>
      </div>

      {tab === 'certificate' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Controls */}
          <section className="no-print list-card rounded-[22px] p-4 space-y-3 lg:col-span-4">
            <h2 className="text-sm font-bold text-[#10231C]">সনদপত্র সেটিংস</h2>

            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(CERT_TEMPLATES) as CertTemplateKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTemplateKey(key)}
                  className={`min-h-[40px] rounded-xl border px-2 text-xs font-bold ${
                    templateKey === key
                      ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#10231C]/10 bg-white text-[#47635A]'
                  }`}
                >
                  {CERT_TEMPLATES[key].label}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">সদস্য বাছাই (ঐচ্ছিক)</label>
              <select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
              >
                <option value="">— কাস্টম নাম লিখুন —</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({toBanglaDigits(m.memberNumber)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">প্রাপকের নাম</label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="যেমন: মো. রাশেদুল ইসলাম"
                className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">বিশেষ মন্তব্য (ঐচ্ছিক)</label>
              <textarea
                rows={2}
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="যেমন: বার্ষিক ক্রীড়া প্রতিযোগিতা ২০২৬-এ অসাধারণ সাফল্য"
                className="w-full rounded-xl border border-[#10231C]/12 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">প্রদানের তারিখ</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">বাম স্বাক্ষর</label>
                <input
                  type="text"
                  value={signSecretary}
                  onChange={(e) => setSignSecretary(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">ডান স্বাক্ষর</label>
                <input
                  type="text"
                  value={signPresident}
                  onChange={(e) => setSignPresident(e.target.value)}
                  className="min-h-[40px] w-full rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs"
                />
              </div>
            </div>
          </section>

          {/* Print-Ready Certificate Preview */}
          <section className="lg:col-span-8">
            <div className="overflow-hidden rounded-[24px] border-[6px] border-double border-[#065F46] bg-[#FEFFFE] p-6 text-center shadow-sm sm:p-10 print:border-[#065F46] print:shadow-none">
              <div className="rounded-[16px] border border-emerald-200 px-4 py-8 sm:px-10 sm:py-12">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] ring-2 ring-emerald-200">
                  <Award className="h-7 w-7" />
                </div>
                <p className="mt-4 text-xs font-bold tracking-[0.2em] text-[#059669]">
                  {tpl.subtitle}
                </p>
                <h1 className="mt-1 text-2xl font-bold text-[#065F46] sm:text-4xl">
                  {tpl.title}
                </h1>
                <p className="mt-2 text-base font-bold text-[#10231C]">{clubNameBn}</p>
                <p className="text-xs text-[#47635A]">{clubNameEn}</p>

                <div className="mx-auto my-6 h-px w-36 bg-emerald-200" />

                <p className="text-sm text-[#47635A]">{tpl.bodyPrefix}</p>
                <p className="mt-3 text-2xl font-bold text-[#10231C] underline decoration-emerald-300 decoration-2 underline-offset-8 sm:text-3xl">
                  {recipientName.trim() || 'প্রাপকের নাম'}
                </p>
                <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-[#334B43]">
                  {customReason.trim() ? `${customReason.trim()}। ` : ''}
                  {tpl.bodySuffix}
                </p>

                <p className="mt-6 text-xs font-semibold text-[#47635A]">
                  তারিখ: {formatDateUnified(issueDate)}
                </p>

                <div className="mt-12 grid grid-cols-2 gap-8 text-center">
                  <div>
                    <div className="mx-auto w-36 border-t border-[#10231C]/35 pt-2 text-xs font-bold text-[#10231C]">
                      {signSecretary}
                    </div>
                  </div>
                  <div>
                    <div className="mx-auto w-36 border-t border-[#10231C]/35 pt-2 text-xs font-bold text-[#10231C]">
                      {signPresident}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Live Search + Member Picker */}
          <section className="no-print space-y-3 rounded-2xl border border-[#10231C]/10 bg-white p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="নাম, আইডি বা মোবাইল খুঁজুন…"
                  className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-9 text-sm text-[#10231C] placeholder:text-[#47635A]/60"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="খোঁজা মুছুন"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#47635A] hover:bg-[#F3F6F5]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-3 text-xs font-bold text-[#10231C]">
                <span className="tabular-nums">
                  {selectedIds.length === 0
                    ? `মোট: ${toBanglaDigits(sheetMembers.length)} জন`
                    : `নির্বাচিত: ${toBanglaDigits(selectedIds.length)} জন`}
                </span>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[#064E3B] hover:underline"
                  >
                    সবাই দেখান
                  </button>
                )}
              </div>
            </div>

            {filteredMembers.length > 0 && (
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pt-1">
                {filteredMembers.map((m) => {
                  const checked = selectedIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleId(m.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        checked
                          ? 'border-[#064E3B] bg-[#ECFDF5] text-[#064E3B]'
                          : 'border-[#10231C]/10 bg-white text-[#47635A]'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5" />
                      ) : (
                        <Square className="h-3.5 w-3.5" />
                      )}
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Rebuilt Premium Member ID Card Grid */}
          {sheetMembers.length === 0 ? (
            <div className="rounded-2xl border border-[#10231C]/10 bg-white p-8 text-center text-sm font-semibold text-[#47635A]">
              কোনো সদস্য পাওয়া যায়নি।
            </div>
          ) : (
            <>
              <section className="id-sheet-print-grid grid grid-cols-1 gap-4 md:grid-cols-2">
                {renderedSheetMembers.map((m) => {
                  const photoUrl = m.hasPhoto ? photoMap[m.id] || null : null;
                  return (
                    <Link
                      key={m.id}
                      to={`/members/${m.id}/card`}
                      className="id-sheet-print-item cv-row block transition-transform hover:-translate-y-0.5 print:hover:translate-y-0"
                    >
                      <MemberIdCardFront
                        member={m}
                        photoUrl={photoUrl}
                        clubNameBn={clubNameBn}
                        clubNameEn={clubNameEn}
                        clubLogoUrl={hasLogo ? clubLogoUrl : null}
                        clubCode={clubCode}
                        qrDataUrl={qrMap[m.id]}
                        theme={cardTheme}
                        compact
                      />
                    </Link>
                  );
                })}
              </section>
              {selectedIds.length === 0 && visibleCards < sheetMembers.length && (
                <div className="no-print flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleCards((v) => Math.min(sheetMembers.length, v + 12))}
                    className="tap-scale inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/12 bg-white px-5 text-sm font-bold text-[#065F46] hover:bg-[#ECFDF5]"
                  >
                    আরও দেখান ({toBanglaDigits(sheetMembers.length - visibleCards)}টি বাকি)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
