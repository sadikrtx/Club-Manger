import { useState } from 'react';
import {
  Clock,
  History,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import { formatTimeBnEn } from '../lib/datetime';
import { BANGLA_MONTHS, toBanglaDigits } from '../lib/format';
import type { SuperAdminAuditLog, SuperAdminSession } from '../types/platform';

interface SuperAdminSessionsSectionProps {
  sessions: SuperAdminSession[];
  currentSessionId: string;
  loadingSessions: boolean;
  loginLogs: SuperAdminAuditLog[];
  loadingLogs: boolean;
  onRevokeSession: (session: SuperAdminSession) => Promise<void>;
  onRefreshSessions: () => void;
}

function formatBnDateTime(ts?: Timestamp | null): string {
  if (!ts?.toDate) return '—';
  const d = ts.toDate();
  if (Number.isNaN(d.getTime())) return '—';
  const day = toBanglaDigits(d.getDate());
  const month = BANGLA_MONTHS[d.getMonth()] || '';
  const year = toBanglaDigits(d.getFullYear());
  return `${day} ${month} ${year}, ${formatTimeBnEn(d.getHours(), d.getMinutes())}`;
}

export function SuperAdminSessionsSection({
  sessions,
  currentSessionId,
  loadingSessions,
  loginLogs,
  loadingLogs,
  onRevokeSession,
  onRefreshSessions,
}: SuperAdminSessionsSectionProps) {
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const activeSessions = sessions.filter((s) => s.status === 'active');
  const revokedSessions = sessions.filter((s) => s.status === 'revoked');

  const handleRevoke = async (session: SuperAdminSession) => {
    setRevokingId(session.id);
    try {
      await onRevokeSession(session);
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Active Sessions */}
      <section className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] sm:p-5 dark:border-white/10 dark:bg-[#0B1722]/92">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
              <ShieldCheck className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
              <span>সক্রিয় সেশন ({toBanglaDigits(activeSessions.length)})</span>
            </h2>
            <p className="text-xs text-[#47635A] dark:text-slate-300/80">
              অন্য কোনো ডিভাইস বা ব্রাউজারে চালু সেশন এখান থেকে বন্ধ করতে পারবেন।
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshSessions}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#065F46] hover:bg-emerald-50 dark:border-white/12 dark:bg-white/[0.05] dark:text-emerald-300 dark:hover:bg-white/[0.09]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> রিফ্রেশ
          </button>
        </div>

        {loadingSessions ? (
          <div className="space-y-2.5" role="status" aria-label="সেশন তথ্য আসছে">
            {[0, 1].map((idx) => (
              <div key={idx} className="animate-pulse space-y-2 rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="h-4 w-40 rounded bg-emerald-100/80 dark:bg-emerald-500/20" />
                <div className="h-3 w-56 rounded bg-slate-200/70 dark:bg-white/10" />
              </div>
            ))}
          </div>
        ) : activeSessions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#065F46]/20 p-5 text-center text-xs text-[#47635A] dark:border-white/12 dark:text-slate-400">
            কোনো সক্রিয় সেশন রেকর্ড পাওয়া যায়নি।
          </p>
        ) : (
          <div className="space-y-2.5">
            {activeSessions.map((s) => {
              const isCurrent = s.id === currentSessionId;
              const isMobile = /Android|iPhone|iPad|Mobile/i.test(s.userAgent || '');
              const DeviceIcon = isMobile ? Smartphone : Laptop;
              return (
                <article
                  key={s.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs ${
                    isCurrent
                      ? 'border-emerald-200 bg-emerald-50/75 dark:border-emerald-400/30 dark:bg-emerald-500/12'
                      : 'border-[#10231C]/10 bg-white/85 dark:border-white/10 dark:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#065F46] ring-1 ring-[#065F46]/10 dark:bg-white/[0.06] dark:text-emerald-300 dark:ring-white/10">
                      <DeviceIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-[#10231C] dark:text-white">
                        {s.deviceLabel}
                        {isCurrent && (
                          <span className="ml-1.5 text-[11px] font-bold text-[#059669] dark:text-emerald-300">
                            · এই ডিভাইস
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[#47635A] dark:text-slate-300/80">
                        {s.authMethod === 'google' ? 'Google লগইন' : 'ইমেইল + পাসওয়ার্ড'} · লগইন: {formatBnDateTime(s.loginAt)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#47635A] tabular-nums dark:text-slate-400">
                        সর্বশেষ সক্রিয়: {formatBnDateTime(s.lastSeenAt)}
                      </p>
                    </div>
                  </div>
                  {!isCurrent && (
                    <button
                      type="button"
                      disabled={revokingId === s.id}
                      onClick={() => void handleRevoke(s)}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:bg-rose-500/25"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{revokingId === s.id ? 'বন্ধ হচ্ছে…' : 'সেশন বন্ধ করুন'}</span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {revokedSessions.length > 0 && (
          <div className="border-t border-[#10231C]/10 pt-3 dark:border-white/10">
            <p className="mb-2 text-[11px] font-semibold text-[#47635A] dark:text-slate-400">
              সম্প্রতি বন্ধ করা সেশন ({toBanglaDigits(revokedSessions.length)})
            </p>
            <div className="space-y-1.5">
              {revokedSessions.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-[#47635A] dark:bg-white/[0.03] dark:text-slate-400"
                >
                  <span className="font-semibold text-[#10231C] dark:text-slate-200">{s.deviceLabel}</span>
                  <span>বন্ধ: {formatBnDateTime(s.revokedAt || s.lastSeenAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Login History */}
      <section className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-white/95 p-4 shadow-[0_6px_24px_-12px_rgba(6,78,59,0.12)] sm:p-5 dark:border-white/10 dark:bg-[#0B1722]/92">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#072B22] dark:text-white">
            <History className="h-4.5 w-4.5 text-[#059669] dark:text-emerald-400" />
            <span>লগইন ইতিহাস ({toBanglaDigits(loginLogs.length)})</span>
          </h2>
          <p className="text-xs text-[#47635A] dark:text-slate-300/80">
            সুপার অ্যাডমিন প্যানেলে প্রতিটি প্রবেশের স্থায়ী সময় ও ডিভাইস রেকর্ড।
          </p>
        </div>

        {loadingLogs ? (
          <div className="space-y-2.5" role="status" aria-label="লগইন ইতিহাস আসছে">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="animate-pulse space-y-2 rounded-xl border border-slate-200/80 bg-white/80 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="h-3.5 w-36 rounded bg-emerald-100/80 dark:bg-emerald-500/20" />
                <div className="h-3 w-48 rounded bg-slate-200/70 dark:bg-white/10" />
              </div>
            ))}
          </div>
        ) : loginLogs.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#065F46]/20 p-5 text-center text-xs text-[#47635A] dark:border-white/12 dark:text-slate-400">
            এখনো কোনো লগইন ইতিহাস রেকর্ড হয়নি।
          </p>
        ) : (
          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {loginLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[#10231C]/8 bg-[#F7FAF8] p-3 text-xs dark:border-white/8 dark:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#10231C] dark:text-white">{log.action}</p>
                  <p className="mt-0.5 text-[#47635A] dark:text-slate-300/80">
                    {log.reason || 'অ্যাডমিন প্রবেশ'} · {log.adminEmail}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#47635A] tabular-nums dark:text-slate-400">
                  <Clock className="h-3 w-3 text-[#059669] dark:text-emerald-400" />
                  {formatBnDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
