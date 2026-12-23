import { Link } from 'react-router-dom';
import {
  ArrowRight,
  LogIn,
  QrCode,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';

export function LandingPage() {
  return (
    <div className="relative z-10 min-h-dvh overflow-y-auto px-4 py-8 sm:flex sm:items-center sm:justify-center">
      <div className="mx-auto w-full max-w-md space-y-5">
        <section className="glass-surface overflow-hidden rounded-[28px] p-6 text-center sm:p-8">
          <div className="flex flex-col items-center">
            <BrandMark size="lg" />
            <h1 className="mt-4 text-balance text-2xl font-bold leading-snug text-[#065F46] sm:text-[26px]">
              {OFFICIAL_CLUB_NAME_BN}
            </h1>
            <p className="mt-1 text-xs font-medium text-[#47635A] sm:text-sm">
              {OFFICIAL_CLUB_NAME_EN}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#47635A]">
              সদস্য তালিকা, চাঁদা ও তহবিলের হিসাব, নোটিশ, সভা, খেলাধুলা এবং সামাজিক কাজের সব তথ্য এক অ্যাপে।
            </p>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-emerald-50/85 px-2 py-3 border border-emerald-100">
              <Users className="mx-auto h-5 w-5 text-[#059669]" />
              <p className="mt-1.5 text-[11px] font-bold text-[#065F46]">সদস্য ও কমিটি</p>
            </div>
            <div className="rounded-2xl bg-teal-50/85 px-2 py-3 border border-teal-100">
              <Wallet className="mx-auto h-5 w-5 text-teal-700" />
              <p className="mt-1.5 text-[11px] font-bold text-teal-800">তহবিল ও চাঁদা</p>
            </div>
            <div className="rounded-2xl bg-sky-50/85 px-2 py-3 border border-sky-100">
              <ShieldCheck className="mx-auto h-5 w-5 text-sky-700" />
              <p className="mt-1.5 text-[11px] font-bold text-sky-800">নিরাপদ যাচাই</p>
            </div>
          </div>

          <div className="mt-6 space-y-2.5">
            <Link
              to="/login"
              className="tap-scale flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-md shadow-[#059669]/25 hover:bg-[#065F46]"
            >
              <LogIn className="h-5 w-5" />
              <span>লগইন করুন</span>
            </Link>

            <Link
              to="/apply"
              className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#059669]/30 bg-white/95 px-5 text-sm font-bold text-[#065F46] hover:bg-emerald-50"
            >
              <UserPlus className="h-4.5 w-4.5" />
              <span>নতুন সদস্য হতে আবেদন করুন</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              to="/verify"
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/10 bg-white/75 px-4 text-sm font-semibold text-[#47635A] hover:bg-white hover:text-[#10231C]"
            >
              <QrCode className="h-4 w-4 text-[#059669]" />
              <span>সদস্য কার্ড যাচাই করুন</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
