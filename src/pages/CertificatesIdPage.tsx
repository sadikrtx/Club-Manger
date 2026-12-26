import { useEffect, useMemo, useState } from 'react';
import { Award, CheckSquare, IdCard, Printer, Square } from 'lucide-react';
import QRCode from 'qrcode';
import { AccessDeniedPage } from '../components/AccessDeniedPage';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { useRoleView } from '../context/RoleViewContext';
import { formatDateUnified, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { canAccessRoute } from '../lib/rolePermissions';
import { ROLE_META } from '../lib/roles';
import { MemberStatus, OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';

type CertTemplateKey = 'membership' | 'best_player' | 'volunteer' | 'blood_donor';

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
  const { clubProfile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { members, photoMap } = useMembers();
  const canViewCertificates = canAccessRoute(effectiveRole, '/certificates');
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  const [tab, setTab] = useState<'certificate' | 'id_sheet'>('certificate');
  const [templateKey, setTemplateKey] = useState<CertTemplateKey>('membership');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [issueDate, setIssueDate] = useState(getLocalTodayIso());
  const [signPresident, setSignPresident] = useState('সভাপতি');
  const [signSecretary, setSignSecretary] = useState('সাধারণ সম্পাদক');

  // Bulk ID Sheet
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const tpl = CERT_TEMPLATES[templateKey];

  useEffect(() => {
    if (selectedMemberId) {
      const m = activeMembers.find((item) => item.id === selectedMemberId);
      if (m) setRecipientName(m.name);
    }
  }, [selectedMemberId, activeMembers]);

  useEffect(() => {
    if (tab !== 'id_sheet') return;
    const targets = selectedIds.length > 0 ? activeMembers.filter((m) => selectedIds.includes(m.id)) : activeMembers;
    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      for (const m of targets.slice(0, 60)) {
        try {
          const url = `${window.location.origin}/verify?member=${encodeURIComponent(m.memberNumber)}`;
          next[m.id] = await QRCode.toDataURL(url, { width: 128, margin: 1, color: { dark: '#065F46', light: '#FFFFFF' } });
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrMap(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, selectedIds, activeMembers]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const sheetMembers = useMemo(() => {
    if (selectedIds.length === 0) return activeMembers.slice(0, 60);
    return activeMembers.filter((m) => selectedIds.includes(m.id)).slice(0, 60);
  }, [activeMembers, selectedIds]);

  if (!canViewCertificates) {
    return <AccessDeniedPage pathname="/certificates" />;
  }

  return (
    <div className="space-y-4 pb-10">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1 sm:w-80">
          <button
            type="button"
            onClick={() => setTab('certificate')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${
              tab === 'certificate' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>সনদপত্র</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('id_sheet')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold ${
              tab === 'id_sheet' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
            }`}
          >
            <IdCard className="h-4 w-4" />
            <span>QR ID শিট</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46]"
        >
          <Printer className="h-4 w-4" />
          <span>প্রিন্ট / PDF সংরক্ষণ</span>
        </button>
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
          {/* Member Picker for QR Sheet */}
          <section className="no-print list-card rounded-[22px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#10231C]">
                সদস্য নির্বাচন ({selectedIds.length === 0 ? `সব সক্রিয়: ${toBanglaDigits(sheetMembers.length)}` : `${toBanglaDigits(selectedIds.length)} জন`})
              </p>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs font-bold text-[#059669]"
                >
                  নির্বাচন মুছুন (সবাই দেখান)
                </button>
              )}
            </div>
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {activeMembers.map((m) => {
                const checked = selectedIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleId(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                      checked
                        ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#10231C]/10 bg-white text-[#47635A]'
                    }`}
                  >
                    {checked ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Printable A4 QR ID Card Grid */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-3">
            {sheetMembers.map((m) => {
              const photoUrl = m.hasPhoto ? photoMap[m.id] : null;
              const qrUrl = qrMap[m.id];
              return (
                <article
                  key={m.id}
                  className="break-inside-avoid overflow-hidden rounded-[18px] border border-emerald-200 bg-white shadow-xs print:shadow-none"
                >
                  <div className="bg-[#065F46] px-4 py-2.5 text-white">
                    <p className="truncate text-xs font-bold">{clubNameBn}</p>
                    <p className="truncate text-[10px] text-emerald-100">{clubNameEn}</p>
                  </div>
                  <div className="flex items-center gap-3 p-3.5">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#ECFDF5] ring-1 ring-emerald-200">
                      {photoUrl ? (
                        <img src={photoUrl} alt={m.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[#065F46]">
                          {(m.name[0] || '?').toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#10231C]">{m.name}</p>
                      <p className="text-[11px] font-semibold text-[#059669]">
                        {ROLE_META[m.role]?.label || 'সদস্য'}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#47635A]">{toBanglaDigits(m.memberNumber)}</p>
                      {m.bloodGroup !== 'unknown' && (
                        <p className="text-[10px] font-bold text-rose-700">রক্ত: {m.bloodGroup}</p>
                      )}
                    </div>
                    {qrUrl && (
                      <img src={qrUrl} alt="QR" className="h-16 w-16 shrink-0 rounded-lg border border-slate-100 p-0.5" />
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}
