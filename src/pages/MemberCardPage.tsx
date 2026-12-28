import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  RotateCw,
  Share2,
  ShieldAlert,
  UserCircle2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import {
  MemberIdCard,
  MemberIdCardBack,
  MemberIdCardFront,
} from '../components/MemberIdCard';
import { SkeletonCards } from '../components/SkeletonCards';
import { Toast, type ToastMessage } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { getSaveErrorMessage } from '../lib/errors';
import { useClubIdCardTheme } from '../lib/idCardTheme';
import { renderMemberCardPngBlob } from '../lib/memberCardCanvas';
import { copyTextSafe, withTimeout } from '../lib/share';
import {
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import { buildVerifyUrl } from '../types/cardApplication';
import { OWNER_CLUB_SLUG } from '../types/platform';

type CardPrintSize = 'id' | 'a4';

export function MemberCardPage({ ownOnly = false }: { ownOnly?: boolean }) {
  const { memberId } = useParams<{ memberId: string }>();
  const { clubProfile, clubLogoUrl } = useAuth();
  const { activeClub } = usePlatform();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const { members, photoMap, loading } = useMembers();
  const {
    myMemberRecord,
    cardTokenMap,
    isManager,
    isCommittee,
    ensureMemberCard,
    regenerateMemberCard,
  } = useCardApplication();

  const cardTheme = useClubIdCardTheme(activeClub?.slug || OWNER_CLUB_SLUG, isDemo);

  const [token, setToken] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [tokenLoading, setTokenLoading] = useState(true);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [printSize, setPrintSize] = useState<CardPrintSize>('id');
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

  useEffect(() => {
    setFlipped(false);
  }, [targetMember?.id]);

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
          setTokenError('আপনার QR কার্ডটি এখনো চালু হয়নি।');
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

  useEffect(() => {
    let active = true;
    if (!verifyUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(verifyUrl, {
      width: 512,
      margin: 2,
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
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-4 text-sm font-bold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        <div className="rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center">
          <UserCircle2 className="mx-auto h-12 w-12 text-[#064E3B]/40" />
          <h2 className="mt-3 text-lg font-bold text-[#10231C]">
            {ownOnly ? 'আপনার সদস্য কার্ড এখনো যুক্ত হয়নি' : 'সদস্য পাওয়া যায়নি'}
          </h2>
        </div>
      </div>
    );
  }

  if (!allowedToView) {
    return (
      <div className="space-y-4">
        <Link
          to="/home"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-4 text-sm font-bold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>হোমে ফিরুন</span>
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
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
  const clubAddress = clubProfile?.address || '';
  const emergencyContact = clubProfile?.bkashNumber || activeClub?.mobile || targetMember.mobile || '';
  const clubCode = activeClub?.clubCode || '';
  const websiteText = 'clubmanager-bd.web.app';

  const cardPngOptions = {
    member: targetMember,
    photoUrl,
    clubNameEn,
    clubNameBn,
    clubLogoUrl: hasLogo ? clubLogoUrl : null,
    clubAddress,
    emergencyContact,
    clubCode,
    websiteText,
    theme: cardTheme,
    verifyUrl,
    includeBack: true,
  };

  const handleDownloadPng = async () => {
    if (!verifyUrl) return;
    setBusyAction('download');
    try {
      const blob = await renderMemberCardPngBlob(cardPngOptions);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${targetMember.memberNumber}-card.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('success', 'কার্ড ডাউনলোড হয়েছে।');
    } catch {
      showToast('error', 'কার্ডের ছবি তৈরি করা যায়নি।');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    if (!verifyUrl || busyAction !== null) return;
    setBusyAction('share');
    try {
      const canUseNativeShare =
        typeof navigator !== 'undefined' && typeof navigator.share === 'function';
      if (!canUseNativeShare) {
        const copied = await copyTextSafe(verifyUrl);
        showToast(
          copied ? 'success' : 'error',
          copied ? 'যাচাই লিংক কপি হয়েছে।' : 'শেয়ার করা যায়নি।',
        );
        return;
      }

      if (typeof navigator.canShare === 'function') {
        try {
          const blob = await withTimeout(
            renderMemberCardPngBlob(cardPngOptions),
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
      showToast(
        copied ? 'success' : 'error',
        copied ? 'যাচাই লিংক কপি হয়েছে।' : 'শেয়ার করা যায়নি।',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerate = async () => {
    if (isDemo) {
      setRegenConfirmOpen(false);
      triggerReadOnly();
      return;
    }
    setBusyAction('regen');
    try {
      const nextToken = await regenerateMemberCard(targetMember);
      setToken(nextToken);
      setRegenConfirmOpen(false);
      showToast('success', 'নতুন QR তৈরি হয়েছে।');
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-[600px] space-y-4 pb-10">
      <div className="print:hidden">
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Exact front + back print CSS matching 85x55mm CR80 or A4 */}
      <style>{`
        @media print {
          ${
            printSize === 'id'
              ? `@page { size: 85mm 55mm; margin: 0; }`
              : `@page { size: A4 portrait; margin: 14mm; }`
          }
          body * { visibility: hidden !important; }
          #printable-member-card, #printable-member-card * { visibility: visible !important; }
          #printable-member-card {
            display: block !important;
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #FFFFFF !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          ${
            printSize === 'id'
              ? `
            #printable-member-card .print-card-face {
              width: 85mm !important;
              height: 55mm !important;
              margin: 0 !important;
              page-break-after: always !important;
              break-after: page !important;
              overflow: hidden !important;
            }
            #printable-member-card .print-card-face:last-child {
              page-break-after: auto !important;
              break-after: auto !important;
            }
            #printable-member-card .print-card-face > div {
              width: 85mm !important;
              height: 55mm !important;
              border-radius: 0 !important;
              box-shadow: none !important;
            }
          `
              : `
            #printable-member-card .print-a4-wrap {
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
              gap: 12mm !important;
              padding-top: 8mm !important;
            }
            #printable-member-card .print-card-face {
              width: 90mm !important;
              border: 1px dashed #94A3B8 !important;
              padding: 2mm !important;
              border-radius: 4mm !important;
              break-inside: avoid !important;
            }
            #printable-member-card .print-card-face > div {
              box-shadow: none !important;
            }
          `
          }
        }
      `}</style>

      {/* Top Navigation */}
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link
          to={ownOnly ? '/home' : `/members/${targetMember.id}`}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 text-sm font-bold text-[#10231C] hover:bg-[#F3F6F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        {verifyUrl && !isDemo && (
          <a
            href={verifyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#064E3B]/20 bg-white px-3.5 text-xs font-bold text-[#064E3B] hover:bg-[#F3F6F5]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>যাচাই পেজ</span>
          </a>
        )}
      </div>

      {/* Interactive Flip Card (Front + Back) */}
      <div className="print:hidden">
        <MemberIdCard
          member={targetMember}
          photoUrl={photoUrl}
          clubNameBn={clubNameBn}
          clubNameEn={clubNameEn}
          clubLogoUrl={hasLogo ? clubLogoUrl : null}
          clubAddress={clubAddress}
          emergencyContact={emergencyContact}
          clubCode={clubCode}
          websiteText={websiteText}
          qrDataUrl={qrDataUrl}
          qrLoading={tokenLoading}
          theme={cardTheme}
          flipped={flipped}
          onFlip={() => setFlipped((f) => !f)}
        />
      </div>

      {/* Dedicated Front + Back Print Output */}
      <div id="printable-member-card" className="hidden" aria-hidden="true">
        <div className="print-a4-wrap">
          <div className="print-card-face">
            <MemberIdCardFront
              member={targetMember}
              photoUrl={photoUrl}
              clubNameBn={clubNameBn}
              clubNameEn={clubNameEn}
              clubLogoUrl={hasLogo ? clubLogoUrl : null}
              clubCode={clubCode}
              websiteText={websiteText}
              qrDataUrl={qrDataUrl}
              theme={cardTheme}
            />
          </div>
          <div className="print-card-face">
            <MemberIdCardBack
              clubNameBn={clubNameBn}
              clubNameEn={clubNameEn}
              clubAddress={clubAddress}
              emergencyContact={emergencyContact}
              theme={cardTheme}
            />
          </div>
        </div>
      </div>

      {tokenError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm font-medium text-amber-900 print:hidden">
          {tokenError}
        </div>
      )}

      {/* 4 Primary Card Actions + Print Size Selector */}
      <section className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-white p-4 print:hidden">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            disabled={!verifyUrl || busyAction !== null}
            onClick={() => void handleDownloadPng()}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#064E3B] px-3 text-xs font-bold text-white hover:bg-[#053D2E] disabled:opacity-60"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{busyAction === 'download' ? 'তৈরি হচ্ছে…' : 'ডাউনলোড (PNG)'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>প্রিন্ট</span>
          </button>

          <button
            type="button"
            disabled={!verifyUrl || busyAction !== null}
            onClick={() => void handleShare()}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#064E3B] hover:bg-[#F3F6F5] disabled:opacity-60"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>{busyAction === 'share' ? 'শেয়ার…' : 'শেয়ার'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <RotateCw className="h-4 w-4 shrink-0" />
            <span>কার্ড উল্টান</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-3">
          <span className="text-xs font-semibold text-[#47635A]">প্রিন্ট মাপ</span>
          <div className="inline-flex rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-0.5">
            <button
              type="button"
              onClick={() => setPrintSize('id')}
              className={`min-h-[32px] rounded-lg px-3 text-xs font-bold transition-colors ${
                printSize === 'id'
                  ? 'bg-white text-[#064E3B] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              ৮৫×৫৫ মিমি
            </button>
            <button
              type="button"
              onClick={() => setPrintSize('a4')}
              className={`min-h-[32px] rounded-lg px-3 text-xs font-bold transition-colors ${
                printSize === 'a4'
                  ? 'bg-white text-[#064E3B] shadow-xs'
                  : 'text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              A4
            </button>
          </div>
        </div>

        {isManager && verifyUrl && (
          <div className="border-t border-[#10231C]/8 pt-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => {
                if (isDemo) {
                  triggerReadOnly();
                  return;
                }
                setRegenConfirmOpen(true);
              }}
              className="tap-scale inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/80 bg-white px-4 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>নতুন QR তৈরি করুন</span>
            </button>
          </div>
        )}
      </section>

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
              className="min-h-[46px] rounded-xl border border-[#10231C]/15 bg-white text-sm font-bold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={busyAction === 'regen'}
              onClick={() => void handleRegenerate()}
              className="min-h-[46px] rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#053D2E] disabled:opacity-60"
            >
              {busyAction === 'regen' ? 'তৈরি হচ্ছে…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[#47635A]">
          নতুন QR তৈরি করলে আগের QR কোডটি সাথে সাথে অকার্যকর হয়ে যাবে।
        </p>
      </BottomSheet>
    </div>
  );
}
