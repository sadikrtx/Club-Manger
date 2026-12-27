import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, QrCode, Search, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { XadikFooter } from '../components/XadikFooter';
import { usePlatform } from '../context/PlatformContext';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

export function PublicVerifyIndexPage() {
  const navigate = useNavigate();
  const { platformSettings, platformLogoUrl } = usePlatform();
  const appName = platformSettings.appName || DEFAULT_PLATFORM_SETTINGS.appName;
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = input.trim();
    if (!trimmed) {
      setError('সদস্য কার্ডের যাচাই লিংক বা কোড লিখুন।');
      return;
    }

    // Extract token from full URL (/verify/<token>) if pasted
    const match = trimmed.match(/\/verify\/([A-Za-z0-9_-]+)/);
    const token = match ? match[1] : trimmed.replace(/[^A-Za-z0-9_-]/g, '');
    if (!token) {
      setError('সঠিক যাচাই লিংক বা কোড দিন।');
      return;
    }
    navigate(`/verify/${token}`);
  };

  return (
    <div className="relative z-10 min-h-dvh px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="flex justify-center">
            <BrandMark logoUrl={platformLogoUrl} size="lg" />
          </div>
          <h1 className="mt-4 text-2xl font-bold leading-snug text-[#065F46]">
            {appName}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-[#47635A]">
            সব ক্লাবের সদস্য কার্ড যাচাই পোর্টাল
          </p>
        </div>

        <section className="glass-surface rounded-[24px] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#10231C]">সদস্য কার্ড যাচাই</h2>
              <p className="mt-0.5 text-sm leading-relaxed text-[#47635A]">
                কার্ডের QR কোড আপনার ফোনের ক্যামেরা দিয়ে স্ক্যান করুন অথবা যাচাই কোড/লিংক নিচে লিখুন।
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            <div>
              <label
                htmlFor="verify-token-input"
                className="mb-1.5 block text-sm font-semibold text-[#10231C]"
              >
                যাচাই কোড বা লিংক
              </label>
              <input
                id="verify-token-input"
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="যেমন: https://.../verify/abc123 অথবা abc123"
                className={`min-h-[50px] w-full rounded-2xl border bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:outline-none focus:ring-2 ${
                  error
                    ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-[#065F46]/15 focus:border-[#059669] focus:ring-[#059669]/20'
                }`}
              />
              {error && <p className="mt-1.5 text-xs font-medium text-rose-700">{error}</p>}
            </div>

            <button
              type="submit"
              className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-base font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Search className="h-5 w-5" />
              <span>যাচাই করুন</span>
            </button>
          </form>

          <div className="flex items-start gap-2 rounded-2xl bg-emerald-50/80 px-3.5 py-2.5 text-xs text-[#065F46]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>শুধু বৈধ সদস্য কার্ডের তথ্য ও সক্রিয় অবস্থা এখানে দেখানো হয়।</span>
          </div>
        </section>

        <div className="flex items-center justify-center gap-4 text-sm font-semibold">
          <Link
            to="/"
            className="inline-flex min-h-[48px] items-center gap-1.5 text-[#065F46] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>মূল পাতা</span>
          </Link>
          <span className="text-[#47635A]/40">•</span>
          <Link
            to="/login"
            className="inline-flex min-h-[48px] items-center text-[#065F46] hover:underline"
          >
            লগইন
          </Link>
        </div>
        <XadikFooter className="pt-2" />
      </div>
    </div>
  );
}
