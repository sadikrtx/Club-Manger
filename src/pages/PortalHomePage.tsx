import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardList,
  Clock,
  LogOut,
  ShieldX,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { JoinClubPage } from './JoinClubPage';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { ROLE_META, isClubRole } from '../lib/roles';
import { AccountStatus, ClubRole } from '../types/club';

export function PortalHomePage() {
  const navigate = useNavigate();
  const { firebaseUser, profile, logout } = useAuth();
  const {
    memberships,
    pendingMemberships,
    platformSettings,
    platformLogoUrl,
  } = usePlatform();
  const [loggingOut, setLoggingOut] = useState(false);

  const displayName = profile?.name || firebaseUser?.displayName || 'ব্যবহারকারী';
  const displayEmail = profile?.email || firebaseUser?.email || '';
  const isAccountRejected = profile?.status === AccountStatus.REJECTED;

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F4F8F6] text-[#10231C] dark:bg-[#06130E] dark:text-emerald-50">
      {/* Top Portal Header */}
      <header className="sticky top-0 z-30 border-b border-[#10231C]/10 bg-white/90 backdrop-blur-md dark:border-emerald-200/12 dark:bg-[#091A14]/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark
              logoUrl={platformLogoUrl}
              monogram="CM"
              size="sm"
              className="!h-9 !w-9 shrink-0"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#065F46] dark:text-emerald-300">
                {platformSettings.appName}
              </p>
              <p className="truncate text-[11px] text-[#47635A] dark:text-emerald-100/70">
                ক্লাব পোর্টাল হোম
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-[#10231C] dark:text-white">{displayName}</p>
              <p className="max-w-[180px] truncate text-[11px] text-[#47635A] dark:text-emerald-100/65">
                {displayEmail}
              </p>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/25 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>{loggingOut ? 'লগআউট…' : 'লগআউট'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {/* Welcome Banner — Zero Club / Zero Banbaria */}
        <section className="overflow-hidden rounded-[26px] border border-emerald-500/20 bg-gradient-to-br from-[#065F46] via-[#059669] to-[#0D9488] p-5 text-white shadow-lg sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-emerald-50">
                <Sparkles className="h-3.5 w-3.5" />
                স্বাগতম, {displayName}
              </span>
              <h1 className="mt-2.5 text-xl font-bold text-white sm:text-2xl">
                আপনার ক্লাব যাত্রা শুরু করুন
              </h1>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-emerald-50/90 sm:text-sm">
                এখনো কোনো ক্লাবে সক্রিয় সদস্যপদ নেই। নিজের নতুন ক্লাব খুলুন অথবা নাম, কোড, QR বা ইনভাইট লিংক দিয়ে পছন্দের ক্লাবে যোগ দিন।
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link
                to="/create-club"
                className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-bold text-[#065F46] shadow-md transition hover:bg-emerald-50"
              >
                <Building2 className="h-4 w-4" />
                <span>নিজের ক্লাব খুলুন</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {memberships.length > 0 && (
                <Link
                  to="/club-app"
                  className="tap-scale inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/35 bg-white/15 px-4 text-sm font-bold text-white hover:bg-white/25"
                >
                  <span>আমার ক্লাবে যান</span>
                </Link>
              )}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.95fr]">
          {/* Left: Join a Club (Search / Code / Link / QR) */}
          <section className="rounded-[24px] border border-[#10231C]/10 bg-white p-4 shadow-sm sm:p-5 dark:border-emerald-200/12 dark:bg-[#0B1F17]">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#10231C] dark:text-white">
                  ক্লাবে যোগ দিন
                </h2>
                <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
                  নাম বা জেলা দিয়ে খুঁজুন, ক্লাব কোড, ইনভাইট লিংক বা QR স্ক্যান ব্যবহার করুন
                </p>
              </div>
            </div>

            <JoinClubPage embedded />
          </section>

          {/* Right: Create Own Club Card + My Applications Status */}
          <div className="space-y-5">
            <section className="rounded-[24px] border border-[#059669]/20 bg-white p-5 shadow-sm dark:border-emerald-400/20 dark:bg-[#0B1F17]">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#059669] to-[#047857] text-white shadow-sm">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-bold text-[#10231C] dark:text-white">
                    নিজের ক্লাব খুলুন
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#47635A] dark:text-emerald-100/75">
                    আপনি ক্লাবের প্রতিষ্ঠাতা বা সভাপতি হলে সম্পূর্ণ ফ্রি নিজের ক্লাব পোর্টাল খুলুন। সব সদস্য, হিসাব ও নোটিশ থাকবে সম্পূর্ণ আলাদা।
                  </p>
                  <Link
                    to="/create-club"
                    className="tap-scale mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#065F46]"
                  >
                    <Building2 className="h-4 w-4" />
                    <span>নতুন ক্লাব তৈরি করুন</span>
                  </Link>
                </div>
              </div>
            </section>

            {/* My Applications Status */}
            <section className="rounded-[24px] border border-[#10231C]/10 bg-white p-5 shadow-sm dark:border-emerald-200/12 dark:bg-[#0B1F17]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-[#059669] dark:text-emerald-400" />
                  <h2 className="text-base font-bold text-[#10231C] dark:text-white">
                    আমার আবেদনসমূহ
                  </h2>
                </div>
                {pendingMemberships.length > 0 && (
                  <Link
                    to="/pending"
                    className="text-xs font-semibold text-[#059669] hover:underline dark:text-emerald-400"
                  >
                    বিস্তারিত
                  </Link>
                )}
              </div>

              {pendingMemberships.length === 0 && !isAccountRejected ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[#10231C]/15 bg-[#F7FAF8] px-4 py-6 text-center dark:border-emerald-200/15 dark:bg-white/[0.03]">
                  <Clock className="mx-auto h-7 w-7 text-[#47635A]/60 dark:text-emerald-200/50" />
                  <p className="mt-2 text-xs font-semibold text-[#10231C] dark:text-white">
                    এখনো কোনো ক্লাবে আবেদন করা হয়নি
                  </p>
                  <p className="mt-1 text-[11px] text-[#47635A] dark:text-emerald-100/65">
                    পাশের তালিকা থেকে কোনো ক্লাবে আবেদন করলে এখানে তার অবস্থান ও অনুমোদন স্ট্যাটাস দেখা যাবে।
                  </p>
                </div>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {pendingMemberships.map((m) => {
                    const appliedRoleKey = isClubRole(m.appliedRole || m.role)
                      ? (m.appliedRole || m.role)
                      : ClubRole.MEMBER;
                    const appliedRoleLabel = ROLE_META[appliedRoleKey]?.label || 'সদস্য';
                    const rejected = m.status === 'rejected' || isAccountRejected;
                    return (
                      <div
                        key={m.id}
                        className="rounded-2xl border border-[#10231C]/10 bg-[#F7FAF8] p-3.5 dark:border-emerald-200/12 dark:bg-white/[0.04]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#10231C] dark:text-white">
                              {m.clubNameBn}
                            </p>
                            <p className="mt-1 text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                              আবেদিত পদ: {appliedRoleLabel}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#47635A] dark:text-emerald-100/70">
                              <UserCheck className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                              <span>অনুমোদনকারী: {m.approverName || 'ক্লাব সভাপতি'}</span>
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              rejected
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            }`}
                          >
                            {rejected ? (
                              <>
                                <ShieldX className="h-3 w-3" />
                                <span>প্রত্যাখ্যাত</span>
                              </>
                            ) : (
                              <>
                                <Clock className="h-3 w-3" />
                                <span>অপেক্ষমাণ</span>
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
