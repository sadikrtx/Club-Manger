import { useMemo, useState } from 'react';
import { HelpCircle, Search } from 'lucide-react';
import { SetupChecklistCard, type SetupStepItem } from '../components/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';

const HELP_ARTICLES = [
  {
    title: 'নতুন সদস্য যুক্ত করা ও অনুমোদন',
    tab: 'সদস্য',
    body: 'সদস্য পাতায় "+ সদস্য" বাটন থেকে নতুন সদস্য যুক্ত করুন অথবা পাবলিক আবেদন লিংক শেয়ার করুন। সভাপতি "অনুমোদন" প্যানেল থেকে নতুন লগইন অ্যাকাউন্টে পদবি দেবেন।',
  },
  {
    title: 'মাসিক চাঁদা ও বকেয়া সংগ্রহ',
    tab: 'হিসাব ও চাঁদা',
    body: 'চাঁদা সেটিংসে মাসিক ফি নির্ধারণ করুন। সদস্যরা নিজের অ্যাকাউন্ট থেকে bKash/Nagad/PayVerify দিয়ে বকেয়া পরিশোধ করতে পারেন অথবা কোষাধ্যক্ষ রসিদসহ জমা নিতে পারেন।',
  },
  {
    title: 'ক্যালেন্ডার ও কাজ ও দায়িত্ব',
    tab: 'ক্যালেন্ডার ও কাজ',
    body: 'ক্লাবের সব সভা, অনুষ্ঠান, ম্যাচ, চাঁদার শেষ তারিখ ও জন্মদিন এক ক্যালেন্ডারে দেখা যায়। "কাজ ও দায়িত্ব" অংশে সদস্যকে কাজ দিলে ও রিমাইন্ডার দিলে ইনবক্সে নোটিফিকেশন যায়।',
  },
  {
    title: 'QR কার্ড স্ক্যান ও হাজিরা',
    tab: 'হাজিরা',
    body: 'প্রতিটি সদস্যের ডিজিটাল কার্ডে একটি নিরাপদ QR কোড থাকে। সভা বা অনুষ্ঠানে ক্যামেরা দিয়ে QR স্ক্যান করেই দ্রুত উপস্থিতি ও ৬০%+ যোগ্যতার রিপোর্ট নেওয়া যায়।',
  },
  {
    title: 'নথি ও আর্কাইভ ও পাবলিক ক্লাব পেজ',
    tab: 'নথি ও পাবলিক পেজ',
    body: 'গঠনতন্ত্র, নিবন্ধন, কার্যবিবরণী, চিঠিপত্র ও রসিদ PDF ভল্টে সুরক্ষিত থাকে। "পাবলিক ক্লাব পেজ" থেকে ব্যক্তিগত তথ্য গোপন রেখে ক্লাবের প্রোফাইল ও আবেদন ফর্ম প্রকাশ করা যায়।',
  },
  {
    title: 'তহবিল সংগ্রহ, সম্পদ ও লাইব্রেরি',
    tab: 'তহবিল, সম্পদ ও লাইব্রেরি',
    body: 'তহবিল সংগ্রহে প্রতিটি অনুদান সরাসরি তহবিলের হিসেবে যুক্ত হয়। ক্লাব সম্পদে চেয়ার/সাউন্ড ইস্যু ও ফেরত এবং লাইব্রেরিতে বই ধার ও মেয়াদ উত্তীর্ণ তালিকা রাখা যায়।',
  },
];

export function HelpSetupPage() {
  const { clubProfile } = useAuth();
  const { members } = useMembers();
  const { chandaSettings, entries } = useFinance();
  const { notices, meetings } = useNoticeMeeting();
  const { events } = useEvents();

  const [search, setSearch] = useState('');

  const checklistSteps: SetupStepItem[] = useMemo(
    () => [
      {
        id: 'club-profile',
        title: 'ক্লাবের তথ্য ও লোগো সেট করুন',
        hint: 'ক্লাবের নাম, ঠিকানা ও লোগো যোগ করুন',
        done: Boolean(clubProfile?.nameBn && clubProfile?.address),
        to: '/club',
      },
      {
        id: 'members',
        title: 'কমপক্ষে ৩ জন সদস্য যুক্ত করুন',
        hint: 'সদস্য তালিকা বা ইমপোর্ট ব্যবহার করুন',
        done: members.length >= 3,
        to: '/members',
      },
      {
        id: 'chanda',
        title: 'মাসিক চাঁদার পরিমাণ নির্ধারণ করুন',
        hint: 'সদস্যদের মাসিক চাঁদা ও তহবিল সেট করুন',
        done: Boolean(chandaSettings && chandaSettings.amount > 0),
        to: '/finance/chanda',
      },
      {
        id: 'entries',
        title: 'প্রথম তহবিল লেনদেন লিখুন',
        hint: 'শুরুর ব্যালেন্স বা আয়/ব্যয় এন্ট্রি দিন',
        done: entries.length > 0,
        to: '/finance/entries',
      },
      {
        id: 'notice',
        title: 'প্রথম নোটিশ বা সভা ঘোষণা করুন',
        hint: 'সদস্যদের কাছে ক্লাবের প্রথম বার্তা পৌঁছান',
        done: notices.length > 0 || meetings.length > 0,
        to: '/notices',
      },
      {
        id: 'event',
        title: 'প্রথম অনুষ্ঠান বা কার্যক্রম পরিকল্পনা করুন',
        hint: 'ক্যালেন্ডারে ইভেন্ট বা স্বেচ্ছাসেবী স্লট যোগ করুন',
        done: events.length > 0,
        to: '/events',
      },
      {
        id: 'public',
        title: 'পাবলিক ক্লাব পেজ প্রকাশ করুন',
        hint: 'শেয়ারযোগ্য লিংক ও নতুন সদস্য আবেদন চালু করুন',
        done: Boolean((clubProfile as { description?: string } | null)?.description),
        to: '/public-page',
      },
    ],
    [clubProfile, members.length, chandaSettings, entries.length, notices.length, meetings.length, events.length],
  );

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return HELP_ARTICLES;
    return HELP_ARTICLES.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.tab.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <div className="space-y-5 pb-8">
      <section className="glass-surface rounded-[24px] p-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
          <HelpCircle className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#10231C]">সাহায্য ও ক্লাব সেটআপ</h1>
          <p className="text-xs text-[#47635A]">
            ধাপে ধাপে ক্লাব প্রস্তুত করুন এবং প্রতিটি ট্যাবের সহজ বাংলা নির্দেশিকা দেখুন।
          </p>
        </div>
      </section>

      <SetupChecklistCard steps={checklistSteps} heading="ক্লাব সেটআপ" />

      <section className="list-card rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#10231C]">ব্যবহার নির্দেশিকা</h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="বিষয় খুঁজুন…"
              className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredArticles.map((art) => (
            <article key={art.title} className="rounded-2xl border border-[#10231C]/8 bg-[#F3F6F5]/60 p-4 space-y-1.5">
              <span className="inline-block rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                {art.tab}
              </span>
              <h3 className="text-sm font-bold text-[#10231C]">{art.title}</h3>
              <p className="text-xs leading-relaxed text-[#47635A]">{art.body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
