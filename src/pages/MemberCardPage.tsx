import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  Share2,
  ShieldAlert,
  UserCircle2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import { Toast, type ToastMessage } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useMembers } from '../context/MembersContext';
import { getSaveErrorMessage } from '../lib/errors';
import { renderMemberCardPngBlob } from '../lib/memberCardCanvas';
import { formatDateEn, getBloodGroupLabel } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import { copyTextSafe, withTimeout } from '../lib/share';
import {
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import { buildVerifyUrl } from '../types/cardApplication';

export function MemberCardPage({ ownOnly = false }: { ownOnly?: boolean }) {
  const { memberId } = useParams<{ memberId: string }>();
  const { clubProfile, clubLogoUrl } = useAuth();
  const { members, photoMap, loading } = useMembers();
  const {
    myMemberRecord,
    cardTokenMap,
    isManager,
    isCommittee,
    ensureMemberCard,
    regenerateMemberCard,
  } = useCardApplication();

  const [token, setToken] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [tokenLoading, setTokenLoading] = useState(true);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'share' | 'regen' | null>(null);
  const [regenConfirmOpen, setRegenConfirmOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  const targetMember = ownOnly
    ? myMemberRecord
    : members.find((m) => m.id === memberId) || null;

  const isOwnCard = Boolean(
    targetMember && myMemberRecord && targetMember.id === myMemberRecord.id,
  );
  const allowedToView = Boolean(targetMember && (isCommittee || isOwnCard));

  // Ensure / load token
  useEffect(() => {
    let active = true;
    if (!targetMember || !allowedToView) {
      setToken('');
      setTokenLoading(false);
      return;
    }

    const mapped = cardTokenMap[targetMember.id];
    if (mapped) {
      setToken(mapped);
      setTokenError(null);
      setTokenLoading(false);
      return;
    }

    setTokenLoading(true);
    setTokenError(null);
    ensureMemberCard(targetMember)
      .then((nextToken) => {
        if (active) setToken(nextToken);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && err.message === 'card_not_issued') {
          setTokenError(
            'আপনার QR কার্ডটি এখনো চালু হয়নি। সভাপতি বা সাধারণ সম্পাদককে কার্ডটি চালু করতে বলুন।',
          );
        } else {
          setTokenError(getSaveErrorMessage(err));
        }
      })
      .finally(() => {
        if (active) setTokenLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetMember, allowedToView, cardTokenMap, ensureMemberCard]);

  const verifyUrl = token ? buildVerifyUrl(token) : '';

  // Render crisp QR as PNG data URL (never uses inline pixel width/height styles that overflow)
  useEffect(() => {
    let active = true;
    if (!verifyUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(verifyUrl, {
      width: 512,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [verifyUrl]);

  if (loading && !targetMember) {
    return <SkeletonCards count={2} />;
  }

  if (!targetMember) {
    return (
      <div className="space-y-4">
        <Link
          to={ownOnly ? '/home' : '/members'}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-white/90 px-4 text-sm font-bold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        <div className="rounded-[24px] bg-white/95 p-6 text-center shadow-sm">
          <UserCircle2 className="mx-auto h-12 w-12 text-emerald-300" />
          <h2 className="mt-3 text-lg font-bold text-[#10231C]">
            {ownOnly
              ? 'আপনার সদস্য কার্ড এখনো যুক্ত হয়নি'
              : 'সদস্য পাওয়া যায়নি'}
          </h2>
          <p className="mt-1.5 text-sm text-[#47635A]">
            {ownOnly
              ? 'কমিটি সদস্য তালিকায় আপনার লগইন ইমেইল যুক্ত করলে এখানে আপনার ডিজিটাল QR কার্ড দেখা যাবে।'
              : 'সদস্য তালিকায় ফিরে গিয়ে সঠিক সদস্য নির্বাচন করুন।'}
          </p>
        </div>
      </div>
    );
  }

  if (!allowedToView) {
    return (
      <div className="space-y-4">
        <Link
          to="/home"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-white/90 px-4 text-sm font-bold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>হোমে ফিরুন</span>
        </Link>
        <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <p className="mt-3 text-base font-bold text-rose-900">
            আপনি শুধু নিজের সদস্য কার্ড দেখতে পারবেন।
          </p>
        </div>
      </div>
    );
  }

  const clubNameEn = clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN;
  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const hasLogo = Boolean(clubProfile?.hasLogo && clubLogoUrl);
  const photoUrl = targetMember.hasPhoto ? photoMap[targetMember.id] || null : null;
  const roleMeta = ROLE_META[targetMember.role] || ROLE_META.member;
  const isActive = targetMember.status === MemberStatus.ACTIVE;

  const handleDownloadPng = async () => {
    if (!verifyUrl) return;
    setBusyAction('download');
    try {
      const blob = await renderMemberCardPngBlob({
        member: targetMember,
        photoUrl,
        clubNameEn,
        clubNameBn,
        clubLogoUrl: hasLogo ? clubLogoUrl : null,
        verifyUrl,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${targetMember.memberNumber}-card.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('success', 'কার্ডটি ছবি হিসেবে ডাউনলোড হয়েছে।');
    } catch {
      showToast('error', 'কার্ডের ছবি তৈরি করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    if (!verifyUrl || busyAction !== null) return;
    setBusyAction('share');
    try {
      const canUseNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
      if (!canUseNativeShare) {
        const copied = await copyTextSafe(verifyUrl);
        showToast(
          copied ? 'success' : 'error',
          copied ? 'যাচাই লিংক কপি হয়েছে।' : 'শেয়ার বা কপি করা যায়নি।',
        );
        return;
      }

      if (typeof navigator.canShare === 'function') {
        try {
          const blob = await withTimeout(
            renderMemberCardPngBlob({
              member: targetMember,
              photoUrl,
              clubNameEn,
              clubNameBn,
              clubLogoUrl: hasLogo ? clubLogoUrl : null,
              verifyUrl,
            }),
            5500,
            'card_render_timeout',
          );
          const file = new File([blob], `${targetMember.memberNumber}-card.png`, {
            type: 'image/png',
          });
          if (navigator.canShare({ files: [file] })) {
            await withTimeout(
              navigator.share({
                title: `${targetMember.name} — সদস্য কার্ড`,
                text: `${clubNameBn} (${targetMember.memberNumber})`,
                files: [file],
              }),
              8000,
              'share_timeout',
            );
            showToast('success', 'কার্ড শেয়ার করা হয়েছে।');
            return;
          }
        } catch (fileErr) {
          if (fileErr instanceof Error && fileErr.name === 'AbortError') return;
          // Fall through to URL share or clipboard copy
        }
      }

      await withTimeout(
        navigator.share({
          title: `${targetMember.name} — সদস্য কার্ড`,
          text: `${clubNameBn} (${targetMember.memberNumber})`,
          url: verifyUrl,
        }),
        8000,
        'share_timeout',
      );
      showToast('success', 'কার্ডের লিংক শেয়ার করা হয়েছে।');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const copied = await copyTextSafe(verifyUrl);
      if (copied) {
        showToast(
          'success',
          err instanceof Error && err.message === 'share_timeout'
            ? 'শেয়ার ডায়ালগ সাড়া দেয়নি — যাচাই লিংক কপি হয়েছে।'
            : 'যাচাই লিংক কপি হয়েছে।',
        );
      } else {
        showToast('error', 'শেয়ার করা যায়নি।');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerate = async () => {
    setBusyAction('regen');
    try {
      const nextToken = await regenerateMemberCard(targetMember);
      setToken(nextToken);
      setRegenConfirmOpen(false);
      showToast('success', 'নতুন QR তৈরি হয়েছে। পুরনো QR আর কাজ করবে না।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="print:hidden">
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Print-only CSS */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #printable-member-card, #printable-member-card * { visibility: visible !important; }
          #printable-member-card {
            position: fixed !important;
            left: 50% !important;
            top: 50% !important;
            transform: translate(-50%, -50%) !important;
            width: 540px !important;
            max-width: 96vw !important;
            box-shadow: none !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link
          to={ownOnly ? '/home' : `/members/${targetMember.id}`}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-white/90 px-4 text-sm font-bold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        {verifyUrl && (
          <a
            href={verifyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-[#065F46]/20 bg-emerald-50 px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>যাচাই পেজ</span>
          </a>
        )}
      </div>

      {/* Fixed-ratio deep-blue -> emerald Member ID Card (matches PNG export 1080×680 exactly) */}
      <div className="mx-auto w-full max-w-[540px]">
        <article
          id="printable-member-card"
          data-card-ratio="1080/680"
          className="relative flex aspect-[1080/680] w-full flex-col overflow-hidden rounded-[22px] bg-gradient-to-br from-[#0f2964] via-[#0b4f7a] to-[#057a55] text-white shadow-[0_20px_48px_-14px_rgba(15,41,100,0.45)] sm:rounded-[26px]"
        >
          {/* Decorative light circles */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-[38%] w-[24%] rounded-full bg-white/8"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 -left-10 h-[34%] w-[22%] rounded-full bg-white/6"
          />

          {/* Card header band (~18.8% height) — Bangla club name first */}
          <div className="relative flex h-[18.8%] shrink-0 items-center justify-between gap-2 border-b border-white/20 bg-white/10 px-[4.1%]">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              {hasLogo && clubLogoUrl && (
                <img
                  src={clubLogoUrl}
                  alt={clubNameBn}
                  className="aspect-square h-[64%] max-h-11 shrink-0 rounded-full bg-white object-cover ring-2 ring-white/80"
                />
              )}
              <div className="min-w-0">
                <p className="truncate text-[clamp(10px,3vw,16px)] font-bold leading-tight text-white">
                  {clubNameBn}
                </p>
                <p className="truncate text-[clamp(8px,2.1vw,11px)] font-medium leading-tight text-emerald-100">
                  {clubNameEn}
                </p>
              </div>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-white/20 px-2 py-0.5 text-[clamp(8px,2vw,11px)] font-bold text-white sm:px-3 sm:py-1">
              সদস্য কার্ড
            </span>
          </div>

          {/* Card body (strict two-column layout: left info <=70%, right QR <=24.1% width) */}
          <div className="relative flex min-h-0 flex-1 items-stretch gap-[3.7%] px-[4.1%] pb-[4.8%] pt-[3.6%]">
            {/* Left Content Column */}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
              {/* Top: Avatar + Name + Role + Number + Blood pill */}
              <div className="flex min-w-0 items-start gap-2.5 sm:gap-3.5">
                <div className="aspect-square w-[21%] min-w-[46px] max-w-[82px] shrink-0 overflow-hidden rounded-full bg-emerald-100 ring-2 ring-white shadow-md sm:ring-4">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={targetMember.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[clamp(16px,5vw,30px)] font-bold text-emerald-900">
                      {(targetMember.name.trim()[0] || '?').toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-[clamp(12px,3.6vw,21px)] font-bold leading-snug text-white">
                    {targetMember.name}
                  </h1>
                  <span className="mt-0.5 inline-flex max-w-full items-center truncate rounded-full bg-amber-100 px-2 py-0.5 text-[clamp(8px,2.2vw,12px)] font-bold leading-tight text-amber-900 sm:px-2.5">
                    {roleMeta.label}
                  </span>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1 sm:gap-1.5">
                    <span className="whitespace-nowrap rounded-md bg-white/18 px-1.5 py-0.5 text-[clamp(8px,2.2vw,12px)] font-bold tracking-wide tabular-nums text-white sm:px-2">
                      {targetMember.memberNumber}
                    </span>
                    <span
                      data-testid="card-blood-pill"
                      className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[clamp(8px,2.2vw,11px)] font-bold text-white sm:px-2 ${
                        !targetMember.bloodGroup || targetMember.bloodGroup === 'unknown'
                          ? 'bg-slate-600'
                          : 'bg-rose-600'
                      }`}
                    >
                      {!targetMember.bloodGroup || targetMember.bloodGroup === 'unknown'
                        ? getBloodGroupLabel(targetMember.bloodGroup)
                        : `রক্ত: ${targetMember.bloodGroup}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom left meta panel: Joined Date + Status */}
              <div className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-xl bg-white/12 px-2.5 py-1.5 sm:rounded-2xl sm:px-3.5 sm:py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[clamp(7px,1.9vw,10px)] font-medium text-emerald-100">
                    যোগদানের তারিখ
                  </p>
                  <p className="truncate text-[clamp(9px,2.5vw,14px)] font-bold leading-tight tabular-nums text-white">
                    {formatDateEn(targetMember.joinedDate)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[clamp(7px,1.9vw,10px)] font-medium text-emerald-100">অবস্থা</p>
                  <span
                    className={`mt-0.5 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[clamp(8px,2vw,11px)] font-bold leading-tight text-white ${
                      isActive ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  >
                    {isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right QR Column: strictly <= 28% card width (26% column, QR white box fills column cleanly inside card) */}
            <div className="flex w-[26%] max-w-[136px] shrink-0 flex-col items-center justify-end">
              <p
                data-testid="card-scan-label"
                className="mb-1 w-full text-balance text-center text-[clamp(7px,1.8vw,10px)] font-semibold leading-tight text-emerald-100"
              >
                যাচাই করতে স্ক্যান করুন
              </p>
              <div
                data-testid="card-qr-box"
                className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-white p-[7.5%] shadow-lg sm:rounded-2xl"
              >
                {tokenLoading ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-200 border-t-[#059669]" />
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="সদস্য যাচাই QR কোড"
                    className="block h-full w-full object-contain"
                  />
                ) : (
                  <span className="px-1 text-center text-[clamp(7px,2vw,10px)] font-semibold text-slate-600">
                    QR নেই
                  </span>
                )}
              </div>
            </div>
          </div>
        </article>
      </div>

      {tokenError && (
        <div className="mx-auto max-w-[540px] rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900 print:hidden">
          {tokenError}
        </div>
      )}

      {/* Actions */}
      {verifyUrl && (
        <section className="mx-auto max-w-[540px] space-y-2.5 print:hidden">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleDownloadPng()}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-[15px] font-bold text-white shadow-sm hover:bg-[#065F46] disabled:opacity-60"
          >
            <Download className="h-5 w-5" />
            <span>
              {busyAction === 'download' ? 'ছবি তৈরি হচ্ছে…' : 'ছবি হিসেবে ডাউনলোড'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleShare()}
              className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#065F46]/20 bg-white px-4 text-[14px] font-bold text-[#065F46] shadow-sm hover:bg-emerald-50 disabled:opacity-60"
            >
              <Share2 className="h-4 w-4" />
              <span>{busyAction === 'share' ? 'শেয়ার হচ্ছে…' : 'শেয়ার করুন'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="tap-scale flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-4 text-[14px] font-bold text-[#10231C] shadow-sm"
            >
              <Printer className="h-4 w-4" />
              <span>প্রিন্ট</span>
            </button>
          </div>

          {isManager && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setRegenConfirmOpen(true)}
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 text-[14px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
            >
              <RefreshCw className="h-4 w-4" />
              <span>নতুন QR তৈরি করুন</span>
            </button>
          )}
        </section>
      )}

      {/* Confirm Regenerate QR Sheet */}
      <BottomSheet
        open={regenConfirmOpen}
        onClose={() => {
          if (busyAction !== 'regen') setRegenConfirmOpen(false);
        }}
        title="নতুন QR তৈরি করবেন?"
        subtitle={`${targetMember.name} (${targetMember.memberNumber})`}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busyAction === 'regen'}
              onClick={() => setRegenConfirmOpen(false)}
              className="min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-bold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={busyAction === 'regen'}
              onClick={() => void handleRegenerate()}
              className="min-h-[48px] rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {busyAction === 'regen' ? 'তৈরি হচ্ছে…' : 'হ্যাঁ, নতুন QR বানান'}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[#47635A]">
          নতুন QR তৈরি করলে আগের কার্ডের QR কোড সাথে সাথে অকার্যকর হয়ে যাবে (“এই কার্ডটি আর বৈধ নয়” দেখাবে)। শুধু নতুন QR কোডটি দিয়েই যাচাই করা যাবে।
        </p>
      </BottomSheet>
    </div>
  );
}
