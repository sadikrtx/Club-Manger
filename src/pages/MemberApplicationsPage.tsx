import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Droplet,
  ExternalLink,
  MapPin,
  Pencil,
  Phone,
  QrCode,
  Share2,
  ShieldAlert,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { Toast, type ToastMessage } from '../components/Toast';
import { useCardApplication } from '../context/CardApplicationContext';
import { usePlatform } from '../context/PlatformContext';
import {
  formatDateBnEn,
  formatTimestampBnEn,
  getCurrentMonth,
} from '../lib/finance';
import { getBloodGroupLabel } from '../lib/members';
import { ROLE_META, isClubRole } from '../lib/roles';
import { copyTextSafe } from '../lib/share';
import { ClubRole, OFFICIAL_CLUB_NAME_BN } from '../types/club';
import { OWNER_CLUB_SLUG } from '../types/platform';
import {
  APPLICATION_STATUS_META,
  ApplicationStatus,
  CARD_APP_LIMITS,
  DEFAULT_APPLICATION_INTRO,
  type MemberApplicationRecord,
} from '../types/cardApplication';

const ROLE_OPTIONS: ClubRole[] = [
  ClubRole.MEMBER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.PRESIDENT,
];

function getDefaultApplicationRole(_app: MemberApplicationRecord): ClubRole {
  return ClubRole.MEMBER;
}

function toCleanActionError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  const trimmed = raw.trim();
  if (
    trimmed &&
    !trimmed.startsWith('{') &&
    !trimmed.includes('Missing or insufficient permissions') &&
    /[\u0980-\u09FF]/.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
}

export function MemberApplicationsPage() {
  const {
    canViewApplications,
    canApproveApplications,
    applications,
    pendingApplicationsCount,
    publicClubInfo,
    saveApplicationIntro,
    approveApplication,
    rejectApplication,
  } = useCardApplication();

  const [filter, setFilter] = useState<'all' | ApplicationStatus>(
    ApplicationStatus.PENDING,
  );
  const [selected, setSelected] = useState<MemberApplicationRecord | null>(null);
  const [approveMode, setApproveMode] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [assignedRole, setAssignedRole] = useState<ClubRole>(ClubRole.MEMBER);
  const [chandaStartMonth, setChandaStartMonth] = useState(getCurrentMonth());
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [introOpen, setIntroOpen] = useState(false);
  const [introDraft, setIntroDraft] = useState('');
  const [introBusy, setIntroBusy] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const { activeClub, isOwnerClubActive } = usePlatform();
  const clubSlug = activeClub?.slug || (isOwnerClubActive ? OWNER_CLUB_SLUG : '');
  const clubDisplayName =
    activeClub?.nameBn || publicClubInfo?.nameBn || (isOwnerClubActive ? OFFICIAL_CLUB_NAME_BN : 'আপনার ক্লাব');
  const publicApplyPath = clubSlug ? `/c/${clubSlug}/apply` : '/join';
  const publicApplyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${publicApplyPath}`
      : publicApplyPath;

  useEffect(() => {
    if (!qrOpen || qrDataUrl) return;
    let active = true;
    setQrError(false);
    void QRCode.toDataURL(publicApplyUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#065F46', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError(true);
      });
    return () => {
      active = false;
    };
  }, [qrOpen, qrDataUrl, publicApplyUrl]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  if (!canViewApplications) {
    return (
      <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">
          এই পাতাটি দেখার অনুমতি নেই
        </h2>
        <Link
          to="/home"
          className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-rose-600 px-5 text-sm font-bold text-white"
        >
          হোমে ফিরুন
        </Link>
      </div>
    );
  }

  const filtered = applications.filter((a) =>
    filter === 'all' ? true : a.status === filter,
  );
  const pendingFiltered = filtered.filter(
    (a) => a.status === ApplicationStatus.PENDING,
  );
  const activeSelectedIds = selectedIds.filter((id) =>
    pendingFiltered.some((a) => a.id === id),
  );
  const allPendingSelected =
    pendingFiltered.length > 0 &&
    pendingFiltered.every((a) => activeSelectedIds.includes(a.id));

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingFiltered.map((a) => a.id));
    }
  };

  const openDetail = (app: MemberApplicationRecord) => {
    setSelected(app);
    setApproveMode(false);
    setRejectMode(false);
    setAssignedRole(getDefaultApplicationRole(app));
    setChandaStartMonth(getCurrentMonth());
    setRejectReason('');
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(publicApplyUrl);
    if (ok) {
      showToast('success', 'আবেদন লিংক কপি হয়েছে।');
    } else {
      showToast('error', 'লিংক কপি করা যায়নি।');
    }
  };

  const handleSaveIntro = async (e: FormEvent) => {
    e.preventDefault();
    setIntroBusy(true);
    try {
      await saveApplicationIntro(introDraft);
      setIntroOpen(false);
      showToast('success', 'আবেদন পেজের পরিচিতি লেখা আপডেট হয়েছে।');
    } catch (err) {
      showToast('error', toCleanActionError(err, 'সংরক্ষণ করা যায়নি, আবার চেষ্টা করুন'));
    } finally {
      setIntroBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!selected || busy || !canApproveApplications) return;
    if (!/^\d{4}-\d{2}$/.test(chandaStartMonth)) {
      showToast('error', 'চাঁদা শুরুর সঠিক মাস নির্বাচন করুন।');
      return;
    }
    setBusy(true);
    try {
      const created = await approveApplication(selected, {
        role: assignedRole,
        chandaStartMonth,
      });
      setSelectedIds((prev) => prev.filter((id) => id !== selected.id));
      setSelected(null);
      showToast(
        'success',
        `${created.name} অনুমোদিত হয়েছে! সদস্য নম্বর: ${created.memberNumber}`,
      );
    } catch (err) {
      showToast('error', toCleanActionError(err, 'অনুমোদন করা যায়নি, আবার চেষ্টা করুন'));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selected || busy || !canApproveApplications) return;
    setBusy(true);
    try {
      await rejectApplication(selected, rejectReason.trim() || undefined);
      setSelectedIds((prev) => prev.filter((id) => id !== selected.id));
      setSelected(null);
      showToast('success', 'আবেদনটি বাতিল করা হয়েছে।');
    } catch (err) {
      showToast('error', toCleanActionError(err, 'বাতিল করা যায়নি, আবার চেষ্টা করুন'));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkApprove = async () => {
    if (!canApproveApplications || bulkBusy || activeSelectedIds.length === 0) return;
    const targets = pendingFiltered.filter((a) => activeSelectedIds.includes(a.id));
    setBulkBusy(true);
    let ok = 0;
    let fail = 0;
    for (const app of targets) {
      try {
        await approveApplication(app, {
          role: ClubRole.MEMBER,
          chandaStartMonth: getCurrentMonth(),
        });
        ok += 1;
      } catch {
        fail += 1;
      }
    }
    setSelectedIds([]);
    setBulkBusy(false);
    if (fail === 0) {
      showToast('success', `${ok}টি আবেদন অনুমোদিত হয়েছে।`);
    } else if (ok > 0) {
      showToast('error', `${ok}টি অনুমোদিত, ${fail}টি অনুমোদন করা যায়নি।`);
    } else {
      showToast('error', 'অনুমোদন করা যায়নি, আবার চেষ্টা করুন');
    }
  };

  const handleBulkReject = async () => {
    if (!canApproveApplications || bulkBusy || activeSelectedIds.length === 0) return;
    const targets = pendingFiltered.filter((a) => activeSelectedIds.includes(a.id));
    setBulkBusy(true);
    let ok = 0;
    let fail = 0;
    for (const app of targets) {
      try {
        await rejectApplication(app);
        ok += 1;
      } catch {
        fail += 1;
      }
    }
    setSelectedIds([]);
    setBulkBusy(false);
    if (fail === 0) {
      showToast('success', `${ok}টি আবেদন বাতিল করা হয়েছে।`);
    } else if (ok > 0) {
      showToast('error', `${ok}টি বাতিল, ${fail}টি বাতিল করা যায়নি।`);
    } else {
      showToast('error', 'বাতিল করা যায়নি, আবার চেষ্টা করুন');
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Public Link & Actions Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
        >
          <Copy className="h-3.5 w-3.5" />
          <span>লিংক কপি</span>
        </button>
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
        >
          <QrCode className="h-3.5 w-3.5" />
          <span>QR পোস্টার</span>
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`আমাদের ক্লাবে সদস্য হতে আবেদন করুন: ${publicApplyUrl}`)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>WhatsApp শেয়ার</span>
        </a>
        <a
          href={publicApplyPath}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#47635A] hover:bg-[#F3F6F5]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>ফর্ম দেখুন</span>
        </a>
        <button
          type="button"
          onClick={() => {
            setIntroDraft(
              publicClubInfo?.applicationIntro || DEFAULT_APPLICATION_INTRO,
            );
            setIntroOpen(true);
          }}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#47635A] hover:bg-[#F3F6F5]"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>পরিচিতি</span>
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex max-w-full gap-1 overflow-x-auto no-scrollbar rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1">
          {[
            { key: ApplicationStatus.PENDING, label: `অপেক্ষমাণ (${pendingApplicationsCount})` },
            { key: ApplicationStatus.APPROVED, label: 'অনুমোদিত' },
            { key: ApplicationStatus.REJECTED, label: 'বাতিল' },
            { key: 'all', label: 'সব' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setFilter(item.key as 'all' | ApplicationStatus);
                setSelectedIds([]);
              }}
              className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-bold transition ${
                filter === item.key
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {canApproveApplications && pendingFiltered.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#47635A]">
              <input
                type="checkbox"
                checked={allPendingSelected}
                onChange={toggleSelectAllPending}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>সব নির্বাচন</span>
            </label>
            {activeSelectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkApprove()}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{bulkBusy ? 'হচ্ছে…' : `অনুমোদন (${activeSelectedIds.length})`}</span>
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkReject()}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white disabled:opacity-60"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{bulkBusy ? 'হচ্ছে…' : `বাতিল (${activeSelectedIds.length})`}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Applications List */}
      {filtered.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-[#10231C]/10 bg-white px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#065F46]">
            <UserPlus className="h-4 w-4" />
          </div>
          <p className="text-sm font-bold text-[#10231C]">
            {applications.length === 0
              ? 'কোনো সদস্য আবেদন নেই'
              : 'এই তালিকায় কোনো আবেদন নেই'}
          </p>
        </div>
      ) : (
        <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0 xl:grid-cols-3">
          {filtered.map((app) => {
            const sm = APPLICATION_STATUS_META[app.status];
            const dateStr = app.createdAt?.toDate
              ? app.createdAt.toDate().toISOString().slice(0, 10)
              : '';
            return (
              <div
                key={app.id}
                className="card-hover flex h-full flex-col justify-between rounded-2xl border border-[#10231C]/8 bg-white p-4"
              >
                <div className="flex items-start gap-3">
                  {canApproveApplications && app.status === ApplicationStatus.PENDING && (
                    <input
                      type="checkbox"
                      checked={activeSelectedIds.includes(app.id)}
                      onChange={() => toggleSelectId(app.id)}
                      aria-label={`${app.name} নির্বাচন করুন`}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#059669]"
                    />
                  )}
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-[#ECFDF5]">
                    {app.hasPhoto && app.photoDataUrl ? (
                      <img
                        src={app.photoDataUrl}
                        alt={app.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[#065F46]">
                        {(app.name.trim()[0] || '?').toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${sm.badgeBg} ${sm.badgeText}`}
                      >
                        {sm.label}
                      </span>
                      <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                        {getBloodGroupLabel(app.bloodGroup)}
                      </span>
                      {app.requestedRole && isClubRole(app.requestedRole) && app.requestedRole !== ClubRole.PRESIDENT && (
                        <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[11px] font-bold text-[#47635A]">
                          আবেদিত: {ROLE_META[app.requestedRole].label}
                        </span>
                      )}
                      {app.createdMemberNumber && (
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-800">
                          {app.createdMemberNumber}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 truncate text-base font-bold text-[#10231C]">
                      {app.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#47635A]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                      <span className="truncate">{app.address}</span>
                    </p>
                    {dateStr && (
                      <p className="mt-0.5 text-[11px] text-[#5B7068]">
                        আবেদন: {formatDateBnEn(dateStr)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <a
                    href={`tel:${app.mobile}`}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-3 text-sm font-bold text-[#065F46]"
                  >
                    <Phone className="h-4 w-4" />
                    <span>{app.mobile}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => openDetail(app)}
                    className="min-h-[48px] shrink-0 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
                  >
                    বিস্তারিত
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Application Detail & Approve/Reject Bottom Sheet */}
      <BottomSheet
        open={Boolean(selected)}
        size="lg"
        onClose={() => {
          if (!busy) setSelected(null);
        }}
        title={selected?.name || 'আবেদনের বিস্তারিত'}
        subtitle={
          selected ? APPLICATION_STATUS_META[selected.status].label : undefined
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-emerald-100 ring-2 ring-emerald-200">
                {selected.hasPhoto && selected.photoDataUrl ? (
                  <img
                    src={selected.photoDataUrl}
                    alt={selected.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-[#065F46]">
                    {(selected.name.trim()[0] || '?').toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">{selected.name}</p>
                <a
                  href={`tel:${selected.mobile}`}
                  className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-[#065F46]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{selected.mobile}</span>
                </a>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 text-sm text-[#10231C]">
              <p className="flex items-center gap-2">
                <Droplet className="h-4 w-4 text-rose-600" />
                <span>রক্তের গ্রুপ: <strong>{getBloodGroupLabel(selected.bloodGroup)}</strong></span>
              </p>
              <p>
                <span className="text-[#5B7068]">ঠিকানা: </span>
                <strong>{selected.address}</strong>
              </p>
              {selected.email && (
                <p>
                  <span className="text-[#5B7068]">ইমেইল: </span>
                  <strong className="break-all">{selected.email}</strong>
                </p>
              )}
              <p>
                <span className="text-[#5B7068]">আবেদিত পদ: </span>
                <strong className="text-[#065F46]">
                  {ROLE_META[getDefaultApplicationRole(selected)].label}
                </strong>
              </p>
              {selected.profession && (
                <p>
                  <span className="text-[#5B7068]">পেশা / শ্রেণি: </span>
                  <strong>{selected.profession}</strong>
                </p>
              )}
              {selected.reason && (
                <p className="whitespace-pre-wrap">
                  <span className="text-[#5B7068]">কেন সদস্য হতে চান: </span>
                  {selected.reason}
                </p>
              )}
            </div>

            {canApproveApplications && selected.status === ApplicationStatus.PENDING && !approveMode && !rejectMode && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setApproveMode(true);
                    setRejectMode(false);
                  }}
                  className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 text-sm font-bold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>অনুমোদন</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectMode(true);
                    setApproveMode(false);
                  }}
                  className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-rose-600 text-sm font-bold text-white"
                >
                  <XCircle className="h-4 w-4" />
                  <span>বাতিল</span>
                </button>
              </div>
            )}

            {canApproveApplications && selected.status === ApplicationStatus.PENDING && approveMode && (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="text-sm font-bold text-emerald-900">
                  অনুমোদন ও সদস্য তৈরি করুন
                </p>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#10231C]">
                    শুরুর পদ
                  </label>
                  <select
                    value={assignedRole}
                    onChange={(e) => setAssignedRole(e.target.value as ClubRole)}
                    className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
                  >
                    {ROLE_OPTIONS.filter((r) => r !== ClubRole.PRESIDENT).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#10231C]">
                    চাঁদা শুরুর মাস
                  </label>
                  <input
                    type="month"
                    value={chandaStartMonth}
                    onChange={(e) => setChandaStartMonth(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setApproveMode(false)}
                    className="min-h-[46px] rounded-xl border border-[#10231C]/15 bg-white text-sm font-bold text-[#47635A]"
                  >
                    ফিরুন
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove()}
                    className="min-h-[46px] rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
                  >
                    {busy ? 'তৈরি হচ্ছে…' : 'নিশ্চিত করুন'}
                  </button>
                </div>
              </div>
            )}

            {canApproveApplications && selected.status === ApplicationStatus.PENDING && rejectMode && (
              <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4">
                <p className="text-sm font-bold text-rose-900">আবেদন বাতিল করুন</p>
                <textarea
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="কারণ (ঐচ্ছিক)"
                  className="min-h-[76px] w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm"
                  maxLength={CARD_APP_LIMITS.REJECT_REASON_MAX}
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRejectMode(false)}
                    className="min-h-[46px] rounded-xl border border-[#10231C]/15 bg-white text-sm font-bold text-[#47635A]"
                  >
                    ফিরুন
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReject()}
                    className="min-h-[46px] rounded-xl bg-rose-600 text-sm font-bold text-white disabled:opacity-60"
                  >
                    {busy ? 'বাতিল হচ্ছে…' : 'বাতিল নিশ্চিত'}
                  </button>
                </div>
              </div>
            )}

            {selected.status !== ApplicationStatus.PENDING && (
              <div className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-white p-3.5 text-sm">
                <p>
                  <span className="text-[#5B7068]">সিদ্ধান্তকারী: </span>
                  <strong>{selected.reviewedByName}</strong>
                </p>
                {selected.reviewedAt && (
                  <p>
                    <span className="text-[#5B7068]">সময়: </span>
                    <span className="tabular-nums">
                      {formatTimestampBnEn(selected.reviewedAt)}
                    </span>
                  </p>
                )}
                {selected.status === ApplicationStatus.APPROVED && selected.createdMemberId && (
                  <div className="space-y-2 pt-2">
                    <p className="font-bold text-emerald-700">
                      সদস্য নম্বর: {selected.createdMemberNumber}
                    </p>
                    <Link
                      to={`/members/${selected.createdMemberId}/card`}
                      onClick={() => setSelected(null)}
                      className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46]"
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>QR সদস্য কার্ড দেখুন</span>
                    </Link>
                  </div>
                )}
                {selected.status === ApplicationStatus.REJECTED && selected.rejectReason && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-rose-800">
                    কারণ: {selected.rejectReason}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* QR Poster Sheet */}
      <BottomSheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="আবেদন QR পোস্টার"
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex w-full max-w-[296px] flex-col items-center rounded-3xl border border-[#059669]/20 bg-white p-4 shadow-sm sm:p-5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="সদস্য আবেদন QR কোড"
                className="aspect-square w-full max-w-[220px] rounded-xl object-contain"
              />
            ) : qrError ? (
              <div className="flex aspect-square w-full max-w-[220px] flex-col items-center justify-center gap-2 rounded-xl bg-rose-50 p-4 text-xs text-rose-700">
                <span>QR তৈরি করা যায়নি।</span>
                <button
                  type="button"
                  onClick={() => {
                    setQrError(false);
                    setQrDataUrl('');
                  }}
                  className="rounded-lg bg-white px-3 py-1.5 font-bold text-rose-800 shadow-xs"
                >
                  আবার চেষ্টা করুন
                </button>
              </div>
            ) : (
              <div className="flex aspect-square w-full max-w-[220px] items-center justify-center rounded-xl bg-emerald-50 text-xs text-[#47635A]">
                QR তৈরি হচ্ছে…
              </div>
            )}
            <p className="mt-3 max-w-full truncate text-sm font-bold text-[#065F46]">{clubDisplayName}</p>
            <p className="mt-0.5 text-xs font-semibold text-[#10231C]">সদস্য হতে স্ক্যান করুন</p>
            <p className="mt-0.5 w-full truncate text-[11px] text-[#47635A]">{publicApplyUrl}</p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`${clubSlug}-application-qr.png`}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46]"
              >
                <Download className="h-4 w-4" />
                <span>QR ডাউনলোড করুন</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/12 bg-white px-5 text-sm font-bold text-[#10231C] hover:bg-emerald-50"
            >
              <Copy className="h-4 w-4 text-[#059669]" />
              <span>লিংক কপি</span>
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`আমাদের ক্লাবে সদস্য হতে আবেদন করুন: ${publicApplyUrl}`)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#059669]/25 bg-emerald-50 px-5 text-sm font-bold text-[#065F46]"
            >
              <Share2 className="h-4 w-4" />
              <span>WhatsApp-এ পাঠান</span>
            </a>
          </div>
        </div>
      </BottomSheet>

      {/* Edit Intro Sheet */}
      <BottomSheet
        open={introOpen}
        onClose={() => setIntroOpen(false)}
        title="আবেদন পেজের পরিচিতি লেখা"
      >
        <form onSubmit={handleSaveIntro} className="space-y-4">
          <textarea
            rows={4}
            value={introDraft}
            onChange={(e) => setIntroDraft(e.target.value)}
            placeholder="যেমন: আমাদের ক্লাবে যোগ দিতে ফর্মটি পূরণ করুন।"
            className="min-h-[110px] w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm"
            maxLength={CARD_APP_LIMITS.INTRO_MAX}
          />
          <button
            type="submit"
            disabled={introBusy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {introBusy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
