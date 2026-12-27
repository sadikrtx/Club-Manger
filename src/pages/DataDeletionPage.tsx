import { Link } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { XadikFooter } from '../components/XadikFooter';
import { usePlatform } from '../context/PlatformContext';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

export function DataDeletionPage() {
  const { platformSettings, platformLogoUrl } = usePlatform();
  const appName = platformSettings.appName || DEFAULT_PLATFORM_SETTINGS.appName;
  const supportMobile = (platformSettings.supportMobile || '').trim();
  const supportWhatsapp = (platformSettings.supportWhatsapp || '').trim();
  const supportFacebook = (platformSettings.supportFacebook || '').trim();

  return (
    <div className="min-h-dvh bg-[#F4F8F6] text-[#10231C] dark:bg-[#06130E] dark:text-emerald-50">
      <header className="sticky top-0 z-30 border-b border-[#10231C]/10 bg-white/90 backdrop-blur-md dark:border-emerald-200/12 dark:bg-[#091A14]/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <BrandMark
              logoUrl={platformLogoUrl}
              size="sm"
              className="!h-8 !w-8 shrink-0"
              alt={`${appName} লোগো`}
            />
            <span className="truncate text-sm font-bold text-[#065F46] dark:text-emerald-300">
              {appName}
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] dark:border-white/15 dark:bg-white/5 dark:text-emerald-50 dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>হোম</span>
            </Link>
            <Link
              to="/login"
              className="tap-scale inline-flex min-h-[38px] items-center rounded-xl bg-[#059669] px-3.5 text-xs font-semibold text-white hover:bg-[#065F46]"
            >
              লগইন
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <article className="rounded-[26px] border border-[#10231C]/10 bg-white p-6 shadow-sm sm:p-9 dark:border-emerald-200/12 dark:bg-[#0B1F17]">
          <div className="flex items-start gap-3 border-b border-[#10231C]/10 pb-5 dark:border-white/10">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#10231C] sm:text-3xl dark:text-white">
                ডেটা মুছে ফেলার নির্দেশনা
              </h1>
              <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/70">
                সর্বশেষ হালনাগাদ: ২৭ ডিসেম্বর ২০২৬ · {appName}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-6 text-sm leading-[1.8] text-[#1F352D] dark:text-emerald-50/90">
            <p>
              {appName} আপনার ব্যক্তিগত তথ্যের উপর আপনার পূর্ণ নিয়ন্ত্রণকে সম্মান করে। আপনি Facebook লগইন সংযোগ
              বিচ্ছিন্ন করতে চাইলে অথবা আমাদের সিস্টেম থেকে আপনার অ্যাকাউন্ট ও ব্যক্তিগত তথ্য স্থায়ীভাবে মুছে ফেলতে চাইলে
              নিচের সহজ ধাপগুলো অনুসরণ করুন।
            </p>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ১. Facebook থেকে অ্যাপ সংযোগ বিচ্ছিন্ন করার নিয়ম
              </h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                <li>আপনার Facebook অ্যাকাউন্টে লগইন করে <strong>Settings &amp; Privacy → Settings</strong>-এ যান।</li>
                <li>বাম পাশের মেনু থেকে <strong>Apps and Websites</strong> নির্বাচন করুন।</li>
                <li>তালিকা থেকে <strong>{appName}</strong> খুঁজে বের করে পাশে থাকা <strong>Remove</strong> বাটনে ক্লিক করুন।</li>
                <li>নিশ্চিতকরণ বক্সে আবার <strong>Remove</strong> চাপুন। এতে Facebook-এর সাথে অ্যাপের সংযোগ তাৎক্ষণিক বন্ধ হয়ে যাবে।</li>
              </ol>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ২. {appName} থেকে আপনার ব্যক্তিগত ডেটা মুছে ফেলার অনুরোধ
              </h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                <li>
                  আপনার ক্লাবের সভাপতি বা প্ল্যাটফর্ম অ্যাডমিনের কাছে সরাসরি অথবা নিচের যোগাযোগ মাধ্যমে অনুরোধ পাঠান।
                </li>
                <li>
                  অনুরোধে আপনার <strong>পূর্ণ নাম</strong>, নিবন্ধিত <strong>ইমেইল বা মোবাইল নম্বর</strong>, এবং আপনি
                  যে ক্লাবের সদস্য ছিলেন তার <strong>নাম</strong> উল্লেখ করুন।
                </li>
                <li>
                  পরিচয় নিশ্চিত হওয়ার পর সাধারণত <strong>৭ কার্যদিবসের মধ্যে</strong> আপনার ব্যক্তিগত ডেটা মুছে ফেলার
                  অনুরোধ সম্পন্ন করা হয়।
                </li>
              </ol>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৩. কী কী তথ্য মুছে ফেলা হয়
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>ব্যবহারকারীর প্রোফাইল তথ্য (নাম, ইমেইল, মোবাইল, ঠিকানা, জন্মতারিখ ও প্রোফাইল ছবি)।</li>
                <li>Google বা Facebook লগইন সংযোগ ও পেন্ডিং সদস্যপদ আবেদন।</li>
                <li>
                  <strong>ব্যতিক্রম:</strong> ক্লাবের স্বচ্ছ আর্থিক হিসাব রক্ষার জন্য আগে অনুমোদিত চাঁদা বা তহবিল লেনদেনের
                  অপরিবর্তনীয় লেজার রেকর্ড (প্রয়োজনীয় হিসাব-নিরীক্ষার স্বার্থে) সংরক্ষিত থাকতে পারে।
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৪. যোগাযোগ ও অনুরোধ পাঠানোর মাধ্যম
              </h2>
              <div className="mt-3 flex flex-wrap gap-2.5 text-xs font-semibold">
                {supportMobile && (
                  <a
                    href={`tel:${supportMobile}`}
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-[#10231C]/12 bg-[#F6FAF8] px-3.5 text-[#065F46] hover:bg-emerald-50 dark:border-white/15 dark:bg-white/5 dark:text-emerald-200"
                  >
                    ফোন: {supportMobile}
                  </a>
                )}
                {supportWhatsapp && (
                  <a
                    href={`https://wa.me/${supportWhatsapp.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-[#10231C]/12 bg-[#F6FAF8] px-3.5 text-[#065F46] hover:bg-emerald-50 dark:border-white/15 dark:bg-white/5 dark:text-emerald-200"
                  >
                    WhatsApp
                  </a>
                )}
                {supportFacebook && (
                  <a
                    href={supportFacebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-[#10231C]/12 bg-[#F6FAF8] px-3.5 text-[#065F46] hover:bg-emerald-50 dark:border-white/15 dark:bg-white/5 dark:text-emerald-200"
                  >
                    Facebook পেজ
                  </a>
                )}
                {!supportMobile && !supportWhatsapp && !supportFacebook && (
                  <span className="text-[#47635A] dark:text-emerald-100/70">
                    আপনার ক্লাবের সভাপতি বা অনুমোদিত প্ল্যাটফর্ম প্রশাসকের মাধ্যমে অনুরোধ পাঠান।
                  </span>
                )}
              </div>
              <p className="mt-4 text-xs text-[#47635A] dark:text-emerald-100/70">
                আমাদের গোপনীয়তা নীতি সম্পর্কে জানতে দেখুন:{' '}
                <Link
                  to="/privacy"
                  className="font-semibold text-[#059669] underline hover:text-[#065F46] dark:text-emerald-400"
                >
                  গোপনীয়তা নীতি
                </Link>
              </p>
            </section>
          </div>
        </article>

        <XadikFooter className="mt-6" />
      </main>
    </div>
  );
}
