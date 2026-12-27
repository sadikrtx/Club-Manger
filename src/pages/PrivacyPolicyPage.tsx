import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { XadikFooter } from '../components/XadikFooter';
import { usePlatform } from '../context/PlatformContext';
import { DEFAULT_PLATFORM_SETTINGS } from '../types/platform';

export function PrivacyPolicyPage() {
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
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-300">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#10231C] sm:text-3xl dark:text-white">
                গোপনীয়তা নীতি
              </h1>
              <p className="mt-1 text-xs text-[#47635A] dark:text-emerald-100/70">
                সর্বশেষ হালনাগাদ: ২৭ ডিসেম্বর ২০২৬ · {appName}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-6 text-sm leading-[1.8] text-[#1F352D] dark:text-emerald-50/90">
            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ১. আমরা কী তথ্য সংগ্রহ করি
              </h2>
              <p className="mt-2">
                {appName} ব্যবহার করার সময় অ্যাকাউন্ট তৈরি, ক্লাবে যোগদান ও দৈনন্দিন কার্যক্রম পরিচালনার জন্য
                প্রয়োজনীয় ন্যূনতম তথ্য সংগ্রহ করা হয়:
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>নাম, প্রোফাইল ছবি (আপনি দিলে), মোবাইল নম্বর ও ইমেইল ঠিকানা (যেখানে প্রযোজ্য)।</li>
                <li>
                  <strong>Google লগইন:</strong> Google অ্যাকাউন্ট থেকে মৌলিক প্রোফাইল নাম ও ইমেইল ঠিকানা।
                </li>
                <li>
                  <strong>Facebook লগইন:</strong> শুধু ডিফল্ট <code>public_profile</code> (নাম ও প্রোফাইল আইডি/ছবি)
                  ব্যবহার করা হয়; আলাদা করে Facebook-এর <code>email</code> অনুমতি চাওয়া হয় না। প্রয়োজনে লগইনের পর
                  আপনি নিজেই পোর্টাল থেকে যোগাযোগের ইমেইল বা মোবাইল নম্বর যোগ করতে পারেন।
                </li>
                <li>ক্লাব সদস্যপদ, আবেদন, চাঁদা ও হিসাব রেকর্ড, নোটিশ, ইভেন্ট ও চ্যাট বার্তা।</li>
              </ul>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ২. তথ্য কীভাবে ব্যবহার করা হয়
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>আপনার অ্যাকাউন্ট যাচাই, লগইন ও নিরাপত্তা নিশ্চিত করতে।</li>
                <li>ক্লাব সদস্যপদ আবেদন, অনুমোদন, পদবি নির্ধারণ ও পরিচয়পত্র (QR কার্ড) তৈরি করতে।</li>
                <li>ক্লাবের চাঁদা, তহবিল হিসাব, নোটিশ, সভা ও ইভেন্ট কার্যক্রম পরিচালনা করতে।</li>
                <li>ব্যবহারকারীর প্রশ্নের উত্তর ও কারিগরি সহায়তা প্রদান করতে।</li>
              </ul>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৩. তথ্য সংরক্ষণ ও নিরাপত্তা
              </h2>
              <p className="mt-2">
                সকল ডেটা Google Firebase Authentication এবং Cloud Firestore-এ নিরাপদ সংযোগের (HTTPS/TLS)
                মাধ্যমে সংরক্ষিত হয়। প্রতিটি ক্লাবের সদস্য তালিকা, হিসাব ও চ্যাট আলাদা অ্যাক্সেস নিয়মে সুরক্ষিত থাকে—অন্য
                ক্লাবের সদস্য বা অননুমোদিত কেউ আপনার তথ্য দেখতে পায় না।
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৪. তৃতীয় পক্ষের সাথে তথ্য ভাগাভাগি
              </h2>
              <p className="mt-2">
                আমরা কখনোই আপনার ব্যক্তিগত তথ্য কোনো বিজ্ঞাপনী সংস্থা বা তৃতীয় পক্ষের কাছে বিক্রি বা ভাড়া দিই না। শুধু
                অ্যাপ চালানোর জন্য প্রয়োজনীয় নিরাপদ অবকাঠামো (Firebase, Google ও Facebook লগইন সেবা) ব্যবহৃত হয়।
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৫. আপনার অধিকার ও ডেটা মুছে ফেলা
              </h2>
              <p className="mt-2">
                আপনি যেকোনো সময় আপনার প্রোফাইল তথ্য হালনাগাদ করতে পারেন অথবা অ্যাকাউন্ট ও ব্যক্তিগত তথ্য মুছে ফেলার
                অনুরোধ করতে পারেন। বিস্তারিত ধাপ জানতে দেখুন:{' '}
                <Link
                  to="/data-deletion"
                  className="font-semibold text-[#059669] underline hover:text-[#065F46] dark:text-emerald-400"
                >
                  ডেটা মুছে ফেলার নির্দেশনা
                </Link>
                ।
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৬. নীতিমালা পরিবর্তন
              </h2>
              <p className="mt-2">
                সেবার উন্নতি বা আইনি প্রয়োজনে এই গোপনীয়তা নীতি সময়ে সময়ে হালনাগাদ হতে পারে। হালনাগাদ তারিখ সবসময় এই
                পাতার উপরে উল্লেখ থাকবে।
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#065F46] dark:text-emerald-300">
                ৭. যোগাযোগ
              </h2>
              <p className="mt-2">
                গোপনীয়তা-সংক্রান্ত যেকোনো প্রশ্ন বা সহায়তার জন্য আপনার ক্লাবের সভাপতির সাথে অথবা প্ল্যাটফর্ম অ্যাডমিনের
                সাথে যোগাযোগ করুন:
              </p>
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
                    আপনার ক্লাবের সভাপতি বা অনুমোদিত প্ল্যাটফর্ম প্রশাসকের মাধ্যমে যোগাযোগ করুন।
                  </span>
                )}
              </div>
            </section>
          </div>
        </article>

        <XadikFooter className="mt-6" />
      </main>
    </div>
  );
}
