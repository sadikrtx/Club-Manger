import { useState, type FormEvent } from 'react';
import { AlertCircle, Link2, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage } from '../lib/errors';

export function PendingGoogleLinkPrompt() {
  const { pendingGoogleLink, completePendingGoogleLink, clearPendingGoogleLink } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!pendingGoogleLink) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!password) {
      setErr('আগের অ্যাকাউন্টের পাসওয়ার্ড লিখুন।');
      return;
    }
    setBusy(true);
    try {
      await completePendingGoogleLink(password);
      setPassword('');
    } catch (error) {
      setErr(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 text-left shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#065F46]">
          <Link2 className="h-4 w-4 shrink-0" />
          <span>একই অ্যাকাউন্টে Google যুক্ত করুন</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setPassword('');
            setErr(null);
            clearPendingGoogleLink();
          }}
          aria-label="বন্ধ করুন"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#47635A] hover:bg-emerald-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[#10231C]">
        <strong className="break-all">{pendingGoogleLink.email}</strong> ইমেইলটি আগে পাসওয়ার্ড দিয়ে খোলা হয়েছে। একবার বর্তমান পাসওয়ার্ড দিন — আপনার Google লগইন একই অ্যাকাউন্টে যুক্ত হয়ে যাবে, কোনো তথ্য হারাবে না।
      </p>

      <form onSubmit={handleSubmit} className="mt-3 space-y-2.5" noValidate>
        {err && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{err}</span>
          </div>
        )}
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (err) setErr(null);
            }}
            placeholder="বর্তমান পাসওয়ার্ড লিখুন"
            disabled={busy}
            className="min-h-[46px] w-full rounded-xl border border-[#065F46]/20 bg-white pl-10 pr-3 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
        >
          <Link2 className="h-4 w-4" />
          <span>{busy ? 'যুক্ত হচ্ছে…' : 'Google যুক্ত করে প্রবেশ করুন'}</span>
        </button>
      </form>
    </div>
  );
}
