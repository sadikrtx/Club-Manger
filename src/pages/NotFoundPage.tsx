import { Link } from 'react-router-dom';
import { Home, LogIn, SearchX } from 'lucide-react';
import { XadikFooter } from '../components/XadikFooter';
import { useAuth } from '../context/AuthContext';

export function NotFoundPage() {
  const { firebaseUser } = useAuth();

  return (
    <div className="relative z-10 flex min-h-dvh flex-col justify-between px-4 pb-4 pt-8">
      <div className="mx-auto my-auto glass-surface w-full max-w-sm rounded-[26px] p-6 text-center sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
          <SearchX className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-[#10231C]">পাতাটি পাওয়া যায়নি</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
          আপনি যে ঠিকানাটি খুলেছেন সেটি সঠিক নয় অথবা সরিয়ে নেওয়া হয়েছে।
        </p>

        <div className="mt-6 space-y-2.5">
          <Link
            to={firebaseUser ? '/home' : '/'}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            <Home className="h-4.5 w-4.5" />
            <span>{firebaseUser ? 'হোমে ফিরুন' : 'প্রথম পাতায় যান'}</span>
          </Link>

          {!firebaseUser && (
            <Link
              to="/login"
              className="tap-scale flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-5 text-sm font-semibold text-[#065F46]"
            >
              <LogIn className="h-4 w-4" />
              <span>লগইন করুন</span>
            </Link>
          )}
        </div>
      </div>
      <XadikFooter className="mt-6" />
    </div>
  );
}
