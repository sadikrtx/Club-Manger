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
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { AccountStatus } from '../types/club';

export function PendingApprovalPage() {
  const { profile, firebaseUser, logout } = useAuth();
  const { pendingMemberships } = usePlatform();
  const isRejected = profile?.status === AccountStatus.REJECTED;
  const displayName = profile?.name || firebaseUser?.displayName || 'ব্যবহারকারী';
  const displayEmail = profile?.email || firebaseUser?.email || '';

  const hasPendingRequests = pendingMemberships.length > 0;

  // No club chosen yet — show two clear paths: Join existing club vs Create new club
  if (!hasPendingRequests && !isRejected) {
    return (
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="glass-surface w-full max-w-xl rounded-[24px] p-6 sm:p-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-[#10231C]">স্বাগতম, {displayName}!</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              আপনার অ্যাকাউন্ট তৈরি হয়েছে। এখন বেছে নিন আপনি কোনটি করতে চান:
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              to="/join"
              className="tap-scale group flex flex-col justify-between rounded-[22px] border-2 border-[#059669]/30 bg-emerald-50/80 p-5 transition hover:border-[#059669] hover:bg-emerald-50"
            >
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#059669] text-white">
                  <Users className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-base font-bold text-[#065F46]">
                  ক্লাবে যোগ দিন
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                  নাম, জেলা, ক্লাব কোড, ইনভাইট লিংক বা QR স্ক্যান করে আপনার ক্লাব খুঁজে আবেদন করুন।
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#059669]">
                <span>ক্লাব খুঁজুন</span>
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>

            <Link
              to="/create-club"
              className="tap-scale group flex flex-col justify-between rounded-[22px] border border-[#10231C]/12 bg-white p-5 transition hover:border-[#059669]/40 hover:bg-[#F8FAF9]"
            >
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
                  <Building2 className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-base font-bold text-[#10231C]">
                  নতুন ক্লাব খুলুন
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                  নিজের ক্লাবের জন্য আলাদা পোর্টাল তৈরি করুন — ৭ দিন ফ্রি ট্রায়াল, আপনিই সভাপতি।
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#065F46]">
                <span>ক্লাব তৈরি করুন</span>
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-4 text-xs text-[#47635A]">
            <span className="truncate">{displayEmail}</span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-50 px-3.5 font-bold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // User has pending club request(s) (or rejected state) — name exact club + approver
  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="glass-surface w-full max-w-lg rounded-[24px] p-6 text-center sm:p-8">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
            isRejected ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
          }`}
        >
          {isRejected ? <ShieldX className="h-8 w-8" /> : <Clock className="h-8 w-8" />}
        </div>

        <h1 className="mt-4 text-2xl font-bold text-[#10231C]">
          {isRejected ? 'আবেদন প্রত্যাখ্যাত হয়েছে' : 'অনুমোদন অপেক্ষমাণ'}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
          {isRejected
            ? 'সভাপতি আপনার অনুরোধটি অনুমোদন করেননি। বিস্তারিত জানতে সংশ্লিষ্ট ক্লাবের সভাপতির সঙ্গে যোগাযোগ করুন অথবা অন্য ক্লাবে আবেদন করুন।'
            : 'আপনার আবেদন নিচের ক্লাবগুলোর সভাপতির কাছে পাঠানো হয়েছে। অনুমোদন হলেই আপনি স্বয়ংক্রিয়ভাবে ক্লাব ড্যাশবোর্ডে প্রবেশ করতে পারবেন।'}
        </p>

        {pendingMemberships.length > 0 && (
          <div className="mt-5 space-y-2.5 text-left">
            {pendingMemberships.map((m) => (
              <div
                key={m.id}
                className="list-card flex items-center justify-between gap-3 rounded-2xl p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#10231C]">
                    {m.clubNameBn}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#47635A]">
                    <UserCheck className="h-3.5 w-3.5 text-[#059669]" />
                    <span>অনুমোদনকারী: {m.approverName || 'সভাপতি'}</span>
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                  অনুমোদন অপেক্ষমাণ
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="list-card mt-5 rounded-[20px] p-4 text-left text-xs">
          <div className="flex justify-between gap-2 border-b border-[#10231C]/8 pb-2">
            <span className="text-[#47635A]">নাম</span>
            <span className="font-semibold text-[#10231C]">{displayName}</span>
          </div>
          <div className="flex justify-between gap-2 pt-2">
            <span className="text-[#47635A]">ইমেইল</span>
            <span className="truncate font-semibold text-[#10231C]">{displayEmail}</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            to="/join"
            className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-4 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
          >
            <Users className="h-4 w-4" />
            <span>অন্য ক্লাবে যোগ দিন</span>
          </Link>
          <Link
            to="/create-club"
            className="tap-scale flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <Building2 className="h-4 w-4 text-[#059669]" />
            <span>নতুন ক্লাব খুলুন</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="tap-scale mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#065F46] px-5 text-sm font-bold text-white hover:bg-[#059669]"
        >
          <LogOut className="h-4 w-4" />
          <span>লগআউট</span>
        </button>
      </div>
    </div>
  );
}
