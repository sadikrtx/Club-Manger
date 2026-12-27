import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Clock,
  Home,
  LogOut,
  ShieldX,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
  AuthPrimaryButton,
} from '../components/AuthDesktopShell';
import { markCleanLogout, useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { useSettings } from '../context/SettingsContext';
import { db } from '../lib/firebase';
import { ROLE_META, isClubRole } from '../lib/roles';
import { AccountStatus, ClubRole } from '../types/club';

export function PendingApprovalPage() {
  const navigate = useNavigate();
  const { profile, firebaseUser, logout } = useAuth();
  const { pendingMemberships, platformSettings, platformLogoUrl } = usePlatform();
  const { t } = useSettings();
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelFeedback, setCancelFeedback] = useState<string | null>(null);

  const isRejected = profile?.status === AccountStatus.REJECTED;
  const isRootClubPending =
    profile?.status === AccountStatus.PENDING && Boolean(profile?.requestedRole);
  const displayName = profile?.name || firebaseUser?.displayName || t('ব্যবহারকারী', 'User');
  const displayEmail = profile?.email || firebaseUser?.email || '';

  const hasPendingRequests = pendingMemberships.length > 0 || isRootClubPending;

  const handleCancelApplication = async (membershipId: string) => {
    setCancellingId(membershipId);
    setCancelFeedback(null);
    try {
      await updateDoc(doc(db, 'clubMemberships', membershipId), {
        status: 'left',
        updatedAt: serverTimestamp(),
      });
      setConfirmCancelId(null);
      setCancelFeedback(t('আবেদনটি সফলভাবে বাতিল করা হয়েছে।', 'Application cancelled successfully.'));
    } catch {
      setCancelFeedback(
        t('আবেদন বাতিল করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', 'Could not cancel application. Please try again.'),
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    markCleanLogout();
    navigate('/login', { replace: true });
    try {
      await logout();
    } catch {
      // already navigated to /login
    } finally {
      setLoggingOut(false);
    }
  };

  if (!hasPendingRequests && !isRejected) {
    return (
      <AuthDesktopShell
        variant="signup"
        clubNameBn={platformSettings.appName}
        logoUrl={platformLogoUrl}
        tagline="অ্যাকাউন্ট তৈরি হয়েছে। এখন আপনার ক্লাব বাছুন বা নতুন ক্লাব খুলুন।"
      >
        <AuthGateCard variant="signup">
          <AuthGateHeader
            role="signup"
            title={`স্বাগতম, ${displayName}`}
            subtitle="পরবর্তী ধাপ বেছে নিন"
            brandName={platformSettings.appName}
            logoUrl={platformLogoUrl}
          />

          <div className="mt-5 space-y-3">
            <Link
              to="/portal"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-[#059669]/30 bg-emerald-50/80 p-4 transition-all hover:-translate-y-0.5 hover:border-[#059669] hover:shadow-md dark:border-emerald-400/25 dark:bg-emerald-950/55"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#059669] to-[#047857] text-white shadow-sm">
                  <Home className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#065F46] dark:text-emerald-200">পোর্টাল হোমে যান</p>
                  <p className="text-xs text-[#47635A] dark:text-emerald-100/70">ক্লাব খুলুন, খুঁজুন বা আবেদন দেখুন</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#059669] transition-transform group-hover:translate-x-0.5 dark:text-emerald-400" />
            </Link>

            <Link
              to="/join"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/12 bg-white/95 p-4 transition-all hover:-translate-y-0.5 hover:border-[#059669]/40 hover:shadow-md dark:border-emerald-200/15 dark:bg-white/6 dark:hover:border-emerald-400/35"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                  <Users className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#10231C] dark:text-white">ক্লাবে যোগ দিন</p>
                  <p className="text-xs text-[#47635A] dark:text-emerald-100/70">বিদ্যমান ক্লাব খুঁজে আবেদন করুন</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#47635A] transition-transform group-hover:translate-x-0.5 dark:text-emerald-200/70" />
            </Link>

            <Link
              to="/create-club"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-[#10231C]/12 bg-white/95 p-4 transition-all hover:-translate-y-0.5 hover:border-[#059669]/40 hover:shadow-md dark:border-emerald-200/15 dark:bg-white/6 dark:hover:border-emerald-400/35"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#10231C] dark:text-white">নিজের ক্লাব খুলুন</p>
                  <p className="text-xs text-[#47635A] dark:text-emerald-100/70">নিজস্ব ক্লাবের পোর্টাল শুরু করুন</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#47635A] transition-transform group-hover:translate-x-0.5 dark:text-emerald-200/70" />
            </Link>
          </div>

          <div className="mt-6 flex items-center justify-between gap-2 border-t border-[#10231C]/10 pt-4 text-xs text-[#47635A] dark:border-emerald-200/12 dark:text-emerald-100/70">
            <span className="truncate">{displayEmail}</span>
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{loggingOut ? 'লগআউট…' : 'লগআউট'}</span>
            </button>
          </div>
        </AuthGateCard>
      </AuthDesktopShell>
    );
  }

  const rootAppliedRoleKey = isClubRole(profile?.requestedRole)
    ? profile.requestedRole
    : ClubRole.MEMBER;
  const rootAppliedRoleLabel = ROLE_META[rootAppliedRoleKey]?.label || 'সদস্য';

  return (
    <AuthDesktopShell
      variant="default"
      clubNameBn={platformSettings.appName}
      logoUrl={platformLogoUrl}
      tagline="ক্লাব অনুমোদনের সর্বশেষ অবস্থা।"
    >
      <AuthGateCard variant="default">
        <div className="text-center">
          <div
            className={`auth-check-pop mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              isRejected
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
            }`}
          >
            {isRejected ? <ShieldX className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#10231C] dark:text-white">
            {isRejected ? 'আবেদন প্রত্যাখ্যাত হয়েছে' : 'অনুমোদন অপেক্ষমাণ'}
          </h1>
          <p className="mt-1.5 text-sm text-[#47635A] dark:text-emerald-100/75">
            {isRejected
              ? 'ক্লাবের দায়িত্বশীলদের সাথে যোগাযোগ করুন অথবা অন্য ক্লাবে আবেদন করুন।'
              : 'ক্লাব কর্তৃপক্ষের অনুমোদন পেলেই নির্ধারিত পদে ক্লাবে প্রবেশ করতে পারবেন।'}
          </p>
        </div>

        {cancelFeedback && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-[#065F46] dark:border-emerald-500/25 dark:bg-emerald-950/50 dark:text-emerald-200">
            {cancelFeedback}
          </div>
        )}

        {(pendingMemberships.length > 0 || isRootClubPending) && (
          <div className="mt-5 divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/10 bg-[#F4F8F6] dark:divide-emerald-200/10 dark:border-emerald-200/12 dark:bg-[#081712]/80">
            {pendingMemberships.map((m) => {
              const appliedRoleKey = isClubRole(m.appliedRole || m.role)
                ? (m.appliedRole || m.role)
                : ClubRole.MEMBER;
              const appliedRoleLabel = ROLE_META[appliedRoleKey]?.label || t('সদস্য', 'Member');
              const rejected = m.status === 'rejected' || isRejected;
              const isConfirming = confirmCancelId === m.id;
              const isBusy = cancellingId === m.id;
              return (
                <div key={m.id} className="space-y-2.5 px-3.5 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                        {m.clubNameBn}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                        {t('আবেদিত পদ:', 'Applied role:')} {appliedRoleLabel}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#47635A] dark:text-emerald-100/70">
                        <UserCheck className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                        <span>
                          {t('অনুমোদনকারী:', 'Approver:')} {m.approverName || t('ক্লাব সভাপতি', 'Club President')}
                        </span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        rejected
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {rejected ? t('প্রত্যাখ্যাত', 'Rejected') : t('অপেক্ষমাণ', 'Pending')}
                    </span>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs dark:border-rose-500/30 dark:bg-rose-950/40">
                      <span className="font-semibold text-rose-800 dark:text-rose-200">
                        {t('আবেদন বাতিল করবেন?', 'Cancel this application?')}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCancelApplication(m.id)}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isBusy ? t('হচ্ছে…', 'Wait…') : t('হ্যাঁ, বাতিল', 'Yes, cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg border border-[#10231C]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#47635A]"
                        >
                          {t('না', 'No')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(m.id)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('আবেদন বাতিল করুন', 'Cancel application')}</span>
                    </button>
                  )}
                </div>
              );
            })}
            {pendingMemberships.length === 0 && isRootClubPending && (
              <div className="flex items-start justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                    {platformSettings.appName}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                    আবেদিত পদ: {rootAppliedRoleLabel}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#47635A] dark:text-emerald-100/70">
                    <UserCheck className="h-3.5 w-3.5 text-[#059669] dark:text-emerald-400" />
                    <span>অনুমোদনকারী: ক্লাব সভাপতি</span>
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  অপেক্ষমাণ
                </span>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Link
            to="/join"
            className="flex min-h-[46px] items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white/95 text-xs font-semibold text-[#10231C] transition-colors hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-50 dark:hover:bg-white/10"
          >
            অন্য ক্লাব খুঁজুন
          </Link>
          <Link
            to="/create-club"
            className="flex min-h-[46px] items-center justify-center rounded-2xl border border-[#10231C]/12 bg-white/95 text-xs font-semibold text-[#10231C] transition-colors hover:bg-[#F3F6F5] dark:border-emerald-200/15 dark:bg-white/6 dark:text-emerald-50 dark:hover:bg-white/10"
          >
            নিজের ক্লাব খুলুন
          </Link>
        </div>

        <Link
          to="/portal"
          className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-[#059669]/20 bg-emerald-50/80 text-xs font-bold text-[#065F46] hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          <Home className="h-3.5 w-3.5" />
          <span>পোর্টাল হোমে ফিরুন</span>
        </Link>

        <div className="mt-3">
          <AuthPrimaryButton
            type="button"
            loading={loggingOut}
            onClick={() => void handleLogout()}
            icon={LogOut}
            label="লগআউট"
            loadingLabel="লগআউট হচ্ছে…"
          />
        </div>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
