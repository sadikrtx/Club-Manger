import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Clock,
  LogOut,
  ShieldX,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AuthDesktopShell,
  AuthGateCard,
  AuthGateHeader,
} from '../components/AuthDesktopShell';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { AccountStatus } from '../types/club';

export function PendingApprovalPage() {
  const { profile, firebaseUser, logout } = useAuth();
  const { pendingMemberships, platformSettings, platformLogoUrl } = usePlatform();
  const isRejected = profile?.status === AccountStatus.REJECTED;
  const displayName = profile?.name || firebaseUser?.displayName || 'ব্যবহারকারী';
  const displayEmail = profile?.email || firebaseUser?.email || '';

  const hasPendingRequests = pendingMemberships.length > 0;

  // No club chosen yet — crisp post-signup choice inside unified shell
  if (!hasPendingRequests && !isRejected) {
    return (
      <AuthDesktopShell
        variant="signup"
        clubNameBn={platformSettings.appName}
        logoUrl={platformLogoUrl}
        tagline="অ্যাকাউন্ট তৈরি হয়েছে। এখন আপনার ক্লাব বাছুন বা নতুন ক্লাব খুলুন।"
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
              to="/join"
              className="tap-scale group flex items-center justify-between gap-3 rounded-xl border border-[#059669]/30 bg-emerald-50/75 p-4 transition hover:border-[#059669]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <Users className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#065F46]">ক্লাবে যোগ দিন</p>
                  <p className="text-xs text-[#47635A]">বিদ্যমান ক্লাব খুঁজে আবেদন করুন</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#059669]" />
            </Link>

            <Link
              to="/create-club"
              className="tap-scale group flex items-center justify-between gap-3 rounded-xl border border-[#10231C]/12 bg-white p-4 transition hover:border-[#059669]/40"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#10231C]">নতুন ক্লাব খুলুন</p>
                  <p className="text-xs text-[#47635A]">নিজস্ব ক্লাবের পোর্টাল শুরু করুন</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#47635A]" />
            </Link>
          </div>

          <div className="mt-6 flex items-center justify-between gap-2 border-t border-[#10231C]/10 pt-4 text-xs text-[#47635A]">
            <span className="truncate">{displayEmail}</span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>লগআউট</span>
            </button>
          </div>
        </AuthGateCard>
      </AuthDesktopShell>
    );
  }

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
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              isRejected ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
            }`}
          >
            {isRejected ? <ShieldX className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#10231C]">
            {isRejected ? 'আবেদন প্রত্যাখ্যাত হয়েছে' : 'অনুমোদন অপেক্ষমাণ'}
          </h1>
          <p className="mt-1.5 text-sm text-[#47635A]">
            {isRejected
              ? 'ক্লাব সভাপতির সাথে যোগাযোগ করুন অথবা অন্য ক্লাবে আবেদন করুন।'
              : 'সভাপতির অনুমোদন পেলেই ক্লাবে প্রবেশ করতে পারবেন।'}
          </p>
        </div>

        {pendingMemberships.length > 0 && (
          <div className="mt-5 divide-y divide-[#10231C]/8 rounded-xl border border-[#10231C]/10 bg-[#F8FAF9]">
            {pendingMemberships.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#10231C]">{m.clubNameBn}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#47635A]">
                    <UserCheck className="h-3.5 w-3.5 text-[#059669]" />
                    <span>{m.approverName || 'সভাপতি'}</span>
                  </p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-amber-800">অপেক্ষমাণ</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Link
            to="/join"
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            অন্য ক্লাব খুঁজুন
          </Link>
          <Link
            to="/create-club"
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            নতুন ক্লাব খুলুন
          </Link>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46]"
        >
          <LogOut className="h-4 w-4" />
          <span>লগআউট</span>
        </button>
      </AuthGateCard>
    </AuthDesktopShell>
  );
}
