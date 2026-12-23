import { Clock, LogOut, ShieldX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AccountStatus } from '../types/club';

export function PendingApprovalPage() {
  const { profile, firebaseUser, logout } = useAuth();
  const isRejected = profile?.status === AccountStatus.REJECTED;
  const displayName = profile?.name || firebaseUser?.displayName || 'ব্যবহারকারী';
  const displayEmail = profile?.email || firebaseUser?.email || '';

  return (
    <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="glass-surface w-full max-w-md rounded-[24px] p-6 text-center sm:p-8">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
            isRejected
              ? 'bg-rose-100 text-rose-700'
              : 'bg-amber-100 text-amber-700'
          }`}
        >
          {isRejected ? (
            <ShieldX className="h-8 w-8" />
          ) : (
            <Clock className="h-8 w-8" />
          )}
        </div>

        <h1 className="mt-4 text-2xl font-bold text-[#10231C]">
          {isRejected ? 'অনুরোধ প্রত্যাখ্যাত হয়েছে' : 'অনুমোদনের অপেক্ষায়'}
        </h1>

        <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
          {isRejected
            ? 'সভাপতি আপনার প্রবেশের অনুরোধটি অনুমোদন করেননি। কোনো তথ্য জানতে ক্লাবের সভাপতির সঙ্গে যোগাযোগ করুন।'
            : 'আপনার অ্যাকাউন্টটি তৈরি হয়েছে। সভাপতি যাচাই করে অনুমোদন ও ভূমিকা নির্ধারণ না করা পর্যন্ত ক্লাবের কোনো তথ্য দেখা যাবে না।'}
        </p>

        <div className="list-card mt-6 rounded-[20px] p-4 text-left">
          <div className="border-b border-[#10231C]/8 pb-3">
            <p className="text-xs font-medium text-[#47635A]">নাম</p>
            <p className="mt-0.5 text-base font-semibold text-[#10231C] break-words">
              {displayName}
            </p>
          </div>
          <div className="pt-3">
            <p className="text-xs font-medium text-[#47635A]">ইমেইল</p>
            <p className="mt-0.5 text-base font-semibold text-[#10231C] break-all">
              {displayEmail}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="tap-scale mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#065F46] px-5 text-base font-bold text-white shadow-md shadow-[#065F46]/20 hover:bg-[#059669]"
        >
          <LogOut className="h-5 w-5" />
          <span>লগআউট</span>
        </button>
      </div>
    </div>
  );
}
