import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Droplet,
  Phone,
  Search,
  ShieldAlert,
  Wallet,
  XCircle,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useDemoMode } from '../context/DemoModeContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import {
  formatMoney,
  getChandaStatusForMonth,
  getCurrentMonth,
} from '../lib/finance';
import { formatMemberNumber, getBloodGroupLabel, toEnglishDigits } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import { MemberStatus, type MemberRecord } from '../types/club';
import {
  extractVerifyTokenFromScan,
  type MemberCardVerifyRecord,
} from '../types/cardApplication';

interface VerifyOutcome {
  kind: 'valid' | 'invalid';
  message?: string;
  publicRecord?: MemberCardVerifyRecord | null;
  member?: MemberRecord | null;
}

export function CardVerifyScannerPage() {
  const { isDemo } = useDemoMode();
  const { isCommittee } = useCardApplication();
  const { members, photoMap } = useMembers();
  const { chandaLedgers, chandaSettings } = useFinance();

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualNumber, setManualNumber] = useState('');
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<VerifyOutcome | null>(null);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // ignore stop errors
      }
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  if (!isCommittee) {
    return (
      <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">
          এই পেজটি শুধু কমিটির জন্য
        </h2>
        <p className="mt-1 text-sm text-rose-800/80">
          সদস্যরা কার্ড যাচাই ও চাঁদার অবস্থা দেখার স্ক্যানার ব্যবহার করতে পারবেন না।
        </p>
        <Link
          to="/home"
          className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-rose-600 px-5 text-sm font-bold text-white"
        >
          হোমে ফিরুন
        </Link>
      </div>
    );
  }

  const verifyByScannedText = async (rawText: string) => {
    const token = extractVerifyTokenFromScan(rawText);
    if (!token) {
      setOutcome({
        kind: 'invalid',
        message: 'এটি এই ক্লাবের বৈধ QR কোড নয়।',
      });
      return;
    }

    if (isDemo) {
      const matched =
        members.find((m) => token.includes(m.memberNumber) || token.includes(m.id)) ||
        members[0] ||
        null;
      if (matched) {
        setOutcome({ kind: 'valid', publicRecord: null, member: matched });
      } else {
        setOutcome({ kind: 'invalid', message: 'এই কার্ডটি আর বৈধ নয়' });
      }
      return;
    }
    setChecking(true);
    try {
      const snap = await getDoc(doc(db, 'memberCardVerify', token));
      if (!snap.exists()) {
        setOutcome({ kind: 'invalid', message: 'এই কার্ডটি আর বৈধ নয়' });
        return;
      }
      const pub = snap.data() as MemberCardVerifyRecord;
      if (!pub.valid) {
        setOutcome({ kind: 'invalid', message: 'এই কার্ডটি আর বৈধ নয়' });
        return;
      }
      const matched =
        members.find((m) => m.memberNumber === pub.memberNumber) || null;
      setOutcome({ kind: 'valid', publicRecord: pub, member: matched });
    } catch {
      setOutcome({ kind: 'invalid', message: 'কার্ড যাচাই করা যায়নি।' });
    } finally {
      setChecking(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setOutcome(null);
    await stopCamera();

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('bgsc-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void stopCamera();
          void verifyByScannedText(decodedText);
        },
        () => {
          // ignore per-frame scan misses
        },
      );
      setCameraActive(true);
    } catch {
      setCameraActive(false);
      setCameraError(
        'ক্যামেরা চালু করা যায়নি বা অনুমতি দেওয়া হয়নি। নিচে সদস্য নম্বর লিখে যাচাই করুন।',
      );
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = toEnglishDigits(manualNumber).trim().toUpperCase();
    if (!cleaned) return;
    let searchNum = cleaned;
    if (/^\d+$/.test(cleaned)) {
      searchNum = formatMemberNumber(Number(cleaned));
    }
    const matched = members.find((m) => m.memberNumber.toUpperCase() === searchNum);
    if (!matched) {
      setOutcome({
        kind: 'invalid',
        message: `${searchNum} নম্বরের কোনো সদস্য পাওয়া যায়নি।`,
      });
      return;
    }
    setOutcome({
      kind: 'valid',
      member: matched,
      publicRecord: null,
    });
  };

  const currentMonth = getCurrentMonth();
  const monthlyFee = chandaSettings?.amount ?? 0;
  const resolvedMember = outcome?.member || null;
  const ownChanda =
    resolvedMember && chandaLedgers[resolvedMember.id] && monthlyFee > 0
      ? getChandaStatusForMonth(
          chandaLedgers[resolvedMember.id],
          currentMonth,
          monthlyFee,
        )
      : null;

  const chandaBadge = (() => {
    if (!ownChanda) return { label: 'নির্ধারিত হয়নি', cls: 'bg-slate-100 text-slate-700' };
    switch (ownChanda.status) {
      case 'paid':
        return { label: 'পরিশোধিত', cls: 'bg-emerald-100 text-emerald-800' };
      case 'advance':
        return { label: 'অগ্রিম', cls: 'bg-emerald-100 text-emerald-800' };
      case 'partial':
        return {
          label: `আংশিক (বাকি ${formatMoney(ownChanda.due)})`,
          cls: 'bg-amber-100 text-amber-800',
        };
      case 'exempt':
        return { label: 'প্রযোজ্য নয়', cls: 'bg-slate-100 text-slate-700' };
      default:
        return {
          label: `বাকি (${formatMoney(ownChanda.due)})`,
          cls: 'bg-rose-100 text-rose-800',
        };
    }
  })();

  const displayName =
    outcome?.publicRecord?.name || resolvedMember?.name || '';
  const displayNumber =
    outcome?.publicRecord?.memberNumber || resolvedMember?.memberNumber || '';
  const displayRole =
    outcome?.publicRecord?.role || resolvedMember?.role || 'member';
  const displayBg =
    outcome?.publicRecord?.bloodGroup || resolvedMember?.bloodGroup || 'unknown';
  const displayStatus =
    outcome?.publicRecord?.status || resolvedMember?.status || MemberStatus.ACTIVE;
  const displayPhoto =
    (resolvedMember?.hasPhoto ? photoMap[resolvedMember.id] : null) ||
    (outcome?.publicRecord?.hasPhoto ? outcome.publicRecord.photoDataUrl : null);

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5">
        <h1 className="text-xl font-bold text-[#10231C]">কার্ড যাচাই (কমিটি)</h1>
        <p className="mt-1 text-sm text-[#47635A]">
          সদস্য কার্ডের QR কোড স্ক্যান করুন অথবা নিচে সদস্য নম্বর লিখে যাচাই করুন। এখানে শুধু দেখার জন্য (কোনো টাকার এন্ট্রি নেই)।
        </p>
      </section>

      {/* Camera Scanner Box */}
      <section className="rounded-[24px] border border-[#10231C]/10 bg-white/95 p-4 shadow-sm space-y-3">
        <div
          id="bgsc-qr-reader"
          className={`mx-auto w-full max-w-[320px] overflow-hidden rounded-2xl bg-slate-900 ${
            cameraActive ? 'min-h-[260px]' : 'h-0'
          }`}
        />

        {cameraActive ? (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 text-sm font-bold text-white"
          >
            <CameraOff className="h-5 w-5" />
            <span>ক্যামেরা বন্ধ করুন</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 text-sm font-bold text-white shadow-sm"
          >
            <Camera className="h-5 w-5" />
            <span>ক্যামেরা দিয়ে QR স্ক্যান করুন</span>
          </button>
        )}

        {cameraError && (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            {cameraError}
          </p>
        )}
      </section>

      {/* Manual Member Number Fallback */}
      <form
        onSubmit={handleManualSubmit}
        className="rounded-[24px] border border-[#10231C]/10 bg-white/95 p-4 shadow-sm space-y-2.5"
      >
        <label className="block text-sm font-bold text-[#10231C]">
          সদস্য নম্বর দিয়ে যাচাই (ম্যানুয়াল)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualNumber}
            onChange={(e) => setManualNumber(e.target.value)}
            placeholder="যেমন: MEM-001"
            className="min-h-[48px] min-w-0 flex-1 rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm text-[#10231C] focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
          <button
            type="submit"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#10231C] px-4 text-sm font-bold text-white"
          >
            <Search className="h-4 w-4" />
            <span>খুঁজুন</span>
          </button>
        </div>
      </form>

      {checking && (
        <div className="rounded-[22px] bg-white/95 p-6 text-center text-sm font-semibold text-[#47635A] shadow-sm">
          যাচাই করা হচ্ছে…
        </div>
      )}

      {/* Verify Outcome */}
      {outcome?.kind === 'invalid' && (
        <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-5 text-center shadow-sm">
          <XCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-2 text-lg font-bold text-rose-900">
            {outcome.message || 'এই কার্ডটি আর বৈধ নয়'}
          </h2>
        </div>
      )}

      {outcome?.kind === 'valid' && (
        <section className="overflow-hidden rounded-[24px] border border-emerald-200 bg-white shadow-md">
          <div className="bg-gradient-to-r from-[#0f2964] to-[#057a55] p-4 text-white">
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-emerald-100 ring-2 ring-white">
                {displayPhoto ? (
                  <img
                    src={displayPhoto}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-emerald-900">
                    {(displayName.trim()[0] || '?').toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-bold">{displayName}</h2>
                <p className="text-xs font-semibold text-emerald-100">
                  {ROLE_META[displayRole]?.label || 'সদস্য'} · {displayNumber}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                  displayStatus === MemberStatus.ACTIVE
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {displayStatus === MemberStatus.ACTIVE ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                <span>{displayStatus === MemberStatus.ACTIVE ? 'সক্রিয়' : 'নিষ্ক্রিয়'}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
                <Droplet className="h-3.5 w-3.5" />
                <span>{getBloodGroupLabel(displayBg)}</span>
              </span>
            </div>

            {/* Committee-only read-only info */}
            {resolvedMember && (
              <div className="space-y-2 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
                <p className="text-[11px] font-bold text-emerald-800">
                  শুধু কমিটির জন্য (শুধু দেখার জন্য)
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold tabular-nums text-[#10231C]">
                    {resolvedMember.mobile}
                  </span>
                  <a
                    href={`tel:${resolvedMember.mobile}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>কল করুন</span>
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-emerald-200/70 pt-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#47635A]">
                    <Wallet className="h-4 w-4 text-emerald-700" />
                    <span>এই মাসের চাঁদা</span>
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${chandaBadge.cls}`}>
                    {chandaBadge.label}
                  </span>
                </div>
              </div>
            )}

            {resolvedMember && (
              <Link
                to={`/members/${resolvedMember.id}`}
                className="flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white text-sm font-bold text-[#10231C]"
              >
                সদস্য প্রোফাইল দেখুন
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
