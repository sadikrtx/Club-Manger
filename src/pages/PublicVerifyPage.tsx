import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Droplet,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { XadikFooter } from '../components/XadikFooter';
import { db } from '../lib/firebase';
import { getBloodGroupLabel } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import { MemberStatus } from '../types/club';
import type { MemberCardVerifyRecord } from '../types/cardApplication';

/**
 * PUBLIC scan-to-verify page (/verify/:token) — NO login required.
 * Reads ONLY /memberCardVerify/{token}, which strictly contains public fields:
 * club name/logo, photo, name, role, memberNumber, bloodGroup, status, joinedDate.
 * NEVER fetches or displays phone, address, email, dues, money, or chat.
 */
export function PublicVerifyPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<MemberCardVerifyRecord | null>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    let active = true;
    const clean = (token || '').trim();
    if (!/^[a-zA-Z0-9]{24,80}$/.test(clean)) {
      setInvalid(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setInvalid(false);
    getDoc(doc(db, 'memberCardVerify', clean))
      .then((snap) => {
        if (!active) return;
        if (!snap.exists()) {
          setInvalid(true);
          setRecord(null);
          return;
        }
        const data = snap.data() as MemberCardVerifyRecord;
        if (!data.valid) {
          setInvalid(true);
          setRecord(null);
          return;
        }
        setRecord(data);
      })
      .catch(() => {
        if (!active) return;
        setInvalid(true);
        setRecord(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-[400px] space-y-4">
        {loading ? (
          <div className="rounded-[26px] border border-white bg-white/95 p-8 text-center shadow-lg">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-3 border-emerald-200 border-t-blue-700" />
            <p className="mt-3 text-sm font-semibold text-[#47635A]">
              কার্ড যাচাই করা হচ্ছে…
            </p>
          </div>
        ) : invalid || !record ? (
          <div className="rounded-[26px] border border-rose-200 bg-white/95 p-6 text-center shadow-xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-9 w-9" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-rose-800">
              এই কার্ডটি আর বৈধ নয়
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              এই QR কোডটি বাতিল করা হয়েছে অথবা ভুল। অনুগ্রহ করে ক্লাবের নতুন বৈধ সদস্য কার্ড স্ক্যান করুন।
            </p>
            <Link
              to="/apply"
              className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-700 px-4 text-sm font-bold text-white"
            >
              নতুন সদস্য আবেদন
            </Link>
          </div>
        ) : (
          <article className="overflow-hidden rounded-[26px] border border-white bg-white shadow-xl">
            {/* Solid Deep-Blue -> Emerald Banner */}
            <div className="bg-gradient-to-br from-[#0f2964] via-[#0b4f7a] to-[#057a55] px-5 pb-6 pt-5 text-center text-white">
              <div className="flex items-center justify-center gap-2.5">
                {record.hasClubLogo && record.clubLogoDataUrl && (
                  <img
                    src={record.clubLogoDataUrl}
                    alt={record.clubNameEn}
                    className="h-10 w-10 rounded-full bg-white object-cover ring-2 ring-white/80"
                  />
                )}
                <div className="text-left">
                  <p className="text-sm font-bold leading-tight text-white">
                    {record.clubNameEn}
                  </p>
                  <p className="text-xs font-semibold leading-tight text-emerald-100">
                    {record.clubNameBn}
                  </p>
                </div>
              </div>

              <div className="mx-auto mt-5 h-24 w-24 overflow-hidden rounded-full bg-emerald-100 ring-4 ring-white shadow-md">
                {record.hasPhoto && record.photoDataUrl ? (
                  <img
                    src={record.photoDataUrl}
                    alt={record.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-emerald-900">
                    {(record.name.trim()[0] || '?').toUpperCase()}
                  </div>
                )}
              </div>

              <h1 className="mt-3 break-words text-2xl font-bold text-white">
                {record.name}
              </h1>
              <span className="mt-1.5 inline-flex items-center rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold text-amber-900">
                {ROLE_META[record.role]?.label || 'সদস্য'}
              </span>
            </div>

            {/* Public Verify Details ONLY */}
            <div className="space-y-3 p-5">
              <div
                className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-base font-bold ${
                  record.status === MemberStatus.ACTIVE
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {record.status === MemberStatus.ACTIVE ? (
                  <>
                    <CheckCircle2 className="h-5 w-5" />
                    <span>অবস্থা: সক্রিয়</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5" />
                    <span>অবস্থা: নিষ্ক্রিয়</span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-slate-50 px-3.5 py-3 text-center">
                  <p className="text-[11px] font-semibold text-[#5B7068]">সদস্য নম্বর</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[#10231C]">
                    {record.memberNumber}
                  </p>
                </div>
                <div className="rounded-2xl bg-rose-50 px-3.5 py-3 text-center">
                  <p className="flex items-center justify-center gap-1 text-[11px] font-semibold text-rose-700">
                    <Droplet className="h-3 w-3" />
                    <span>রক্তের গ্রুপ</span>
                  </p>
                  <p className="mt-0.5 text-base font-bold text-rose-800">
                    {getBloodGroupLabel(record.bloodGroup)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 pt-1 text-xs font-semibold text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                <span>ক্লাবের অফিসিয়াল যাচাইকৃত সদস্য কার্ড</span>
              </div>
            </div>
          </article>
        )}
      </div>
      <XadikFooter className="mt-8" />
    </div>
  );
}
