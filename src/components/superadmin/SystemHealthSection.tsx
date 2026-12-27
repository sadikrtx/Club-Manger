import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Database,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { formatTimeBnEn } from '../../lib/datetime';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';

// Deployed Firestore security rules budget & size
const RULES_LIMIT_BYTES = 256 * 1024;
const ESTIMATED_RULES_BYTES = 113855;

interface RuntimeErrorEntry {
  id: string;
  message: string;
  time: string;
}

interface Props {
  clubsCount: number;
  usersCount: number;
  paymentsCount: number;
  broadcastsCount: number;
  auditLogsCount: number;
}

export function SystemHealthSection({
  clubsCount,
  usersCount,
  paymentsCount,
  broadcastsCount,
  auditLogsCount,
}: Props) {
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [errors, setErrors] = useState<RuntimeErrorEntry[]>([]);

  const checkLatency = async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      await getDocs(query(collection(db, 'plans'), limit(1)));
      setLatencyMs(Math.round(performance.now() - t0));
    } catch {
      setLatencyMs(-1);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void checkLatency();
    const nowTimeBn = () => {
      const d = new Date();
      return formatTimeBnEn(d.getHours(), d.getMinutes());
    };
    const onErr = (ev: ErrorEvent) => {
      setErrors((prev) =>
        [
          {
            id: `${Date.now()}-${Math.random()}`,
            message: ev.message || 'অজানা ক্লায়েন্ট ত্রুটি',
            time: nowTimeBn(),
          },
          ...prev,
        ].slice(0, 15),
      );
    };
    const onRej = (ev: PromiseRejectionEvent) => {
      const msg =
        ev.reason instanceof Error ? ev.reason.message : String(ev.reason || 'অসমাপ্ত অনুরোধ ত্রুটি');
      setErrors((prev) =>
        [
          {
            id: `${Date.now()}-${Math.random()}`,
            message: msg.slice(0, 200),
            time: nowTimeBn(),
          },
          ...prev,
        ].slice(0, 15),
      );
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, []);

  const rulesPct = Math.min(100, Math.round((ESTIMATED_RULES_BYTES / RULES_LIMIT_BYTES) * 100));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#10231C] dark:text-white">সিস্টেম হেলথ ও ডায়াগনস্টিক</h2>
          <p className="text-xs text-[#47635A] dark:text-slate-400">
            ডেটাবেস সাড়ার সময়, নিরাপত্তা রুলস বাজেট ও রিয়েল-টাইম ত্রুটি পর্যবেক্ষণ
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkLatency()}
          disabled={checking}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#10231C] hover:bg-[#ECFDF5] dark:border-white/12 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          পুনরায় পরীক্ষা
        </button>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="h-fit rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_6px_24px_rgba(6,24,18,0.04)] dark:border-white/10 dark:bg-[#0B1722]/90">
          <div className="flex items-center gap-2 text-xs font-medium text-[#47635A] dark:text-slate-400">
            <Activity className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
            ডেটাবেস সাড়ার সময়
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              latencyMs !== null && latencyMs < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-[#064E3B] dark:text-emerald-300'
            }`}
          >
            {latencyMs === null
              ? '…'
              : latencyMs < 0
                ? 'সংযোগ ত্রুটি'
                : `${toBanglaDigits(latencyMs)} মি.সে.`}
          </p>
        </div>
        <div className="h-fit rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_6px_24px_rgba(6,24,18,0.04)] dark:border-white/10 dark:bg-[#0B1722]/90">
          <div className="flex items-center gap-2 text-xs font-medium text-[#47635A] dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
            রুলস সাইজ ব্যবহার
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#10231C] dark:text-white">
            {toBanglaDigits(rulesPct)}%
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-[#47635A] dark:text-slate-400">
            ~{toBanglaDigits(Math.round(ESTIMATED_RULES_BYTES / 1024))} কেবি / ২৫৬ কেবি
          </p>
        </div>
        <div className="h-fit rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_6px_24px_rgba(6,24,18,0.04)] dark:border-white/10 dark:bg-[#0B1722]/90">
          <div className="flex items-center gap-2 text-xs font-medium text-[#47635A] dark:text-slate-400">
            <Database className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
            লোড হওয়া রেকর্ড
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#10231C] dark:text-white">
            {toBanglaDigits(clubsCount + usersCount + paymentsCount + broadcastsCount + auditLogsCount)}
          </p>
        </div>
        <div className="h-fit rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_6px_24px_rgba(6,24,18,0.04)] dark:border-white/10 dark:bg-[#0B1722]/90">
          <div className="flex items-center gap-2 text-xs font-medium text-[#47635A] dark:text-slate-400">
            <AlertTriangle className={`h-4 w-4 ${errors.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#059669] dark:text-emerald-400'}`} />
            সেশন ত্রুটি
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              errors.length > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-[#065F46] dark:text-emerald-300'
            }`}
          >
            {toBanglaDigits(errors.length)} টি
          </p>
        </div>
      </div>

      {/* Rules size bar */}
      <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-3 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span className="text-[#10231C] dark:text-white">নিরাপত্তা রুলস বাজেট</span>
          <span className="tabular-nums text-[#065F46] dark:text-emerald-300">
            {toBanglaDigits(new Intl.NumberFormat('en-IN').format(ESTIMATED_RULES_BYTES))} বাইট / ২,৬২,১৪৪ বাইট
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-[#F4F7F6] dark:bg-white/10">
          <div
            className={`h-full rounded-full transition-all ${
              rulesPct > 85 ? 'bg-rose-600' : rulesPct > 65 ? 'bg-amber-500' : 'bg-gradient-to-r from-[#059669] to-emerald-400'
            }`}
            style={{ width: `${rulesPct}%` }}
          />
        </div>
        <p className="text-[11px] text-[#47635A] dark:text-slate-400">
          ক্লাব, ব্যবহারকারী, পেমেন্ট, সাপোর্ট, মডারেশন, রিভিউ/জিজ্ঞাসা ও কুপন — সব কালেকশনে কঠোর সুপার অ্যাডমিন রুলস সক্রিয় আছে।
        </p>
      </section>

      {/* Collection snapshot */}
      <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <h3 className="mb-3 text-sm font-bold text-[#10231C] dark:text-white">প্রধান কালেকশন পরিসংখ্যান</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {[
            { label: 'ক্লাব', count: clubsCount },
            { label: 'ব্যবহারকারী', count: usersCount },
            { label: 'পেমেন্ট', count: paymentsCount },
            { label: 'ব্রডকাস্ট', count: broadcastsCount },
            { label: 'অডিট লগ', count: auditLogsCount },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-[#10231C]/6 bg-[#F4F7F6] px-3.5 py-3 dark:border-white/8 dark:bg-white/[0.04]">
              <p className="text-[11px] text-[#47635A] dark:text-slate-400">{item.label}</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#10231C] dark:text-white">
                {toBanglaDigits(item.count)} টি
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Runtime error log */}
      <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#10231C] dark:text-white">এই সেশনের ব্রাউজার ত্রুটি লগ</h3>
          {errors.length > 0 && (
            <button
              type="button"
              onClick={() => setErrors([])}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#47635A] hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              পরিষ্কার করুন
            </button>
          )}
        </div>
        {errors.length === 0 ? (
          <p className="rounded-xl border border-emerald-200/70 bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#065F46] dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
            এই সেশনে কোনো রানটাইম ত্রুটি ধরা পড়েনি।
          </p>
        ) : (
          <div className="divide-y divide-[#10231C]/6 dark:divide-white/8">
            {errors.map((err) => (
              <div key={err.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                <p className="font-mono text-rose-700 break-all dark:text-rose-400">{err.message}</p>
                <span className="shrink-0 tabular-nums text-[#47635A] dark:text-slate-400">{err.time}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
