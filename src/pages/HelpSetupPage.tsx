import { useMemo, useState } from 'react';
import { HelpCircle, Search } from 'lucide-react';
import { SetupChecklistCard, type SetupStepItem } from '../components/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useRoleView } from '../context/RoleViewContext';
import { isCommitteeRole, isManagerRole } from '../lib/rolePermissions';

type HelpCategory = 'all' | 'account' | 'finance' | 'community' | 'operations';

interface HelpArticle {
  id: string;
  category: Exclude<HelpCategory, 'all'>;
  title: string;
  tab: string;
  body: string;
  audience: 'all' | 'committee' | 'member';
}

const HELP_CATEGORY_TABS: Array<{ key: HelpCategory; label: string; committeeOnly?: boolean }> = [
  { key: 'all', label: 'সব বিষয়' },
  { key: 'account', label: 'অ্যাকাউন্ট ও কার্ড' },
  { key: 'finance', label: 'চাঁদা ও হিসাব' },
  { key: 'community', label: 'নোটিশ ও কমিউনিটি' },
  { key: 'operations', label: 'কমিটি পরিচালনা', committeeOnly: true },
];

const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'qr-card',
    category: 'account',
    title: 'আমার QR কার্ড ও ডিজিটাল হাজিরা',
    tab: 'কার্ড ও হাজিরা',
    body: 'প্রতিটি সদস্যের প্রোফাইলে একটি অনন্য QR সদস্য কার্ড থাকে। সভা বা অনুষ্ঠানে কমিটি এই QR স্ক্যান করে দ্রুত উপস্থিতি নথিভুক্ত করে।',
    audience: 'all',
  },
  {
    id: 'login-security',
    category: 'account',
    title: 'নিরাপদ লগইন, Gmail সংযোগ ও স্থানান্তর',
    tab: 'অ্যাকাউন্ট নিরাপত্তা',
    body: 'অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন বা Google অ্যাকাউন্ট যুক্ত করতে "আমার প্রোফাইল" পাতায় যান। একই ইমেইলের Gmail দিয়ে লিংক করুন অথবা প্রয়োজনে অন্য Gmail-এ স্থানান্তর করুন।',
    audience: 'all',
  },
  {
    id: 'member-dues',
    category: 'finance',
    title: 'নিজের মাসিক চাঁদা ও বকেয়া দেখা',
    tab: 'আমার চাঁদা',
    body: '"আমার চাঁদা ও বকেয়া" পাতায় আপনার মাসিক চাঁদার হার, পরিশোধিত মাস ও বাকি বকেয়া সহজেই দেখা যায়। পেমেন্ট করলে কোষাধ্যক্ষ যাচাই করে রসিদ দেবেন।',
    audience: 'member',
  },
  {
    id: 'committee-finance',
    category: 'finance',
    title: 'তহবিল, চাঁদা ও খরচের অনুমোদন',
    tab: 'হিসাব ও তহবিল',
    body: 'কোষাধ্যক্ষ ও সভাপতি তহবিল, মাসিক চাঁদার হার, আয়-ব্যয় এবং অনুমোদন-যোগ্য খরচ রসিদসহ পরিচালনা করতে পারেন।',
    audience: 'committee',
  },
  {
    id: 'community-notices',
    category: 'community',
    title: 'নোটিশ, সভা, চ্যাট ও ভোটিংয়ে অংশগ্রহণ',
    tab: 'কমিউনিটি',
    body: 'নতুন নোটিশ ও সভার দাওয়াত পেলে RSVP দিন, মতামত জরিপ বা নির্বাচনে ভোট দিন এবং ক্লাব চ্যাটে সবার সাথে যুক্ত থাকুন।',
    audience: 'all',
  },
  {
    id: 'approvals-roles',
    category: 'operations',
    title: 'আবেদন ও পদবি অনুমোদন পরিচালনা',
    tab: 'কমিটি পরিচালনা',
    body: 'পাবলিক আবেদন লিংক বা ক্লাব কোড শেয়ার করে নতুন সদস্য নিন। "অনুমোদন" পাতায় তাদের আবেদিত পদ দেখে সঠিক দায়িত্বে অনুমোদন দিন।',
    audience: 'committee',
  },
  {
    id: 'calendar-tasks',
    category: 'operations',
    title: 'ক্যালেন্ডার, কাজ ও স্বেচ্ছাসেবী বণ্টন',
    tab: 'পরিকল্পনা ও দায়িত্ব',
    body: 'ক্লাবের সব সভা, অনুষ্ঠান ও ম্যাচ এক ক্যালেন্ডারে থাকে। সদস্যদের কাজ দিলে ইনবক্সে নোটিফিকেশন যায়।',
    audience: 'committee',
  },
  {
    id: 'vault-assets',
    category: 'operations',
    title: 'নথি ভল্ট, সম্পদ ও লাইব্রেরি',
    tab: 'সম্পদ ও নথি',
    body: 'গঠনতন্ত্র ও রেজুলেশন ভল্টে সংরক্ষণ করুন এবং ক্লাবের চেয়ার, সাউন্ড সিস্টেম ও বই ধার দেওয়ার হিসাব রাখুন।',
    audience: 'committee',
  },
];

export function HelpSetupPage() {
  const { clubProfile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { members } = useMembers();
  const { chandaSettings, entries } = useFinance();
  const { notices, meetings } = useNoticeMeeting();
  const { events } = useEvents();

  const isManager = isManagerRole(effectiveRole);
  const isCommittee = isCommitteeRole(effectiveRole);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<HelpCategory>('all');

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

  const visibleTabs = useMemo(
    () => HELP_CATEGORY_TABS.filter((t) => !t.committeeOnly || isCommittee),
    [isCommittee],
  );

  const visibleArticles = useMemo(() => {
    const roleScoped = HELP_ARTICLES.filter((a) => {
      if (a.audience === 'committee' && !isCommittee) return false;
      if (a.audience === 'member' && isCommittee) return false;
      if (activeCategory !== 'all' && a.category !== activeCategory) return false;
      return true;
    });
    const q = search.trim().toLowerCase();
    if (!q) return roleScoped;
    return roleScoped.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.tab.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q),
    );
  }, [isCommittee, activeCategory, search]);

  return (
    <div className="space-y-5 pb-8">
      <section className="glass-surface rounded-[24px] p-5 flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
          <HelpCircle className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#10231C]">
            {isManager ? 'সাহায্য ও ক্লাব সেটআপ' : 'সাহায্য ও ব্যবহার নির্দেশিকা'}
          </h1>
          <p className="text-xs text-[#47635A]">
            {isManager
              ? 'ধাপে ধাপে ক্লাব প্রস্তুত করুন এবং পরিচালনা সংক্রান্ত সহজ নির্দেশিকা দেখুন।'
              : 'আপনার কার্ড, চাঁদা, নোটিশ ও অ্যাকাউন্ট ব্যবহারের সহজ বাংলা নির্দেশিকা।'}
          </p>
        </div>
      </section>

      {isManager && (
        <SetupChecklistCard steps={checklistSteps} heading="ধাপে ধাপে ক্লাব প্রস্তুতি" />
      )}

      <section className="list-card rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#10231C]">বিষয়ভিত্তিক ব্যবহার নির্দেশিকা</h2>
            <p className="text-xs text-[#47635A]">প্রয়োজনীয় বিভাগ বেছে নিয়ে নির্দেশিকা পড়ুন।</p>
          </div>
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

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="নির্দেশিকা বিভাগ">
          {visibleTabs.map((tab) => {
            const active = activeCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(tab.key)}
                className={`tap-scale min-h-[36px] rounded-xl px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#F3F6F5] text-[#47635A] hover:bg-[#ECFDF5] hover:text-[#065F46]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {visibleArticles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#10231C]/15 bg-[#F8FAF9] p-6 text-center text-xs font-semibold text-[#47635A]">
            খোঁজার সাথে মেলে এমন কোনো নির্দেশিকা পাওয়া যায়নি।
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {visibleArticles.map((art) => (
              <article key={art.id} className="rounded-2xl border border-[#10231C]/8 bg-[#F3F6F5]/60 p-4 space-y-1.5">
                <span className="inline-block rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                  {art.tab}
                </span>
                <h3 className="text-sm font-bold text-[#10231C]">{art.title}</h3>
                <p className="text-xs leading-relaxed text-[#47635A]">{art.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
