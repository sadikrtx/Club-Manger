import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Megaphone,
  QrCode,
  Search,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useRoleView } from '../context/RoleViewContext';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { isCommitteeRole, isManagerRole } from '../lib/rolePermissions';
import { HelpSupportTicketsSection } from '../components/HelpSupportTicketsSection';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { matchesAllWords } from '../lib/search';
import type { PlatformCmsItem } from '../types/features2';

interface SetupStepItem {
  id: string;
  title: string;
  done: boolean;
  to: string;
  ctaLabel: string;
}

interface GuideCardItem {
  id: string;
  title: string;
  icon: LucideIcon;
  to: string;
  audience: 'all' | 'committee' | 'member';
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  to?: string;
  linkLabel?: string;
  audience: 'all' | 'committee' | 'member';
  keywords: string;
}

const GUIDE_CARDS: GuideCardItem[] = [
  { id: 'qr-card', title: 'QR কার্ড ও হাজিরা', icon: QrCode, to: '/card', audience: 'all' },
  { id: 'login-security', title: 'লগইন ও নিরাপত্তা', icon: ShieldCheck, to: '/profile', audience: 'all' },
  { id: 'member-dues', title: 'আমার চাঁদা ও বকেয়া', icon: Wallet, to: '/finance/dues', audience: 'member' },
  { id: 'committee-finance', title: 'হিসাব ও তহবিল', icon: Wallet, to: '/finance', audience: 'committee' },
  { id: 'community-notices', title: 'নোটিশ, সভা ও চ্যাট', icon: Megaphone, to: '/notices', audience: 'all' },
  { id: 'approvals-roles', title: 'আবেদন ও অনুমোদন', icon: UserCheck, to: '/applications', audience: 'committee' },
  { id: 'calendar-tasks', title: 'ক্যালেন্ডার ও কাজ', icon: CalendarDays, to: '/calendar', audience: 'committee' },
  { id: 'vault-assets', title: 'নথি ভল্ট ও সম্পদ', icon: FolderOpen, to: '/vault', audience: 'committee' },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-qr',
    question: 'QR সদস্য কার্ড কোথায় পাব এবং কীভাবে ব্যবহার করব?',
    answer: 'প্রতিটি সদস্যের প্রোফাইলে একটি অনন্য QR সদস্য কার্ড থাকে। সভা বা অনুষ্ঠানে কমিটি এই QR স্ক্যান করে দ্রুত উপস্থিতি নথিভুক্ত করে।',
    to: '/card',
    linkLabel: 'কার্ড দেখুন',
    audience: 'all',
    keywords: 'qr card attendance কার্ড হাজিরা স্ক্যান',
  },
  {
    id: 'faq-login',
    question: 'পাসওয়ার্ড পরিবর্তন বা Gmail অ্যাকাউন্ট সংযোগ করব কীভাবে?',
    answer: 'পাসওয়ার্ড পরিবর্তন বা Google অ্যাকাউন্ট যুক্ত করতে "আমার প্রোফাইল" পাতায় যান। একই ইমেইলের Gmail লিংক করুন অথবা প্রয়োজনে অন্য Gmail-এ স্থানান্তর করুন।',
    to: '/profile',
    linkLabel: 'প্রোফাইল খুলুন',
    audience: 'all',
    keywords: 'password gmail google login security পাসওয়ার্ড লগইন নিরাপত্তা',
  },
  {
    id: 'faq-member-dues',
    question: 'নিজের মাসিক চাঁদা ও বকেয়া কীভাবে দেখব?',
    answer: '"আমার চাঁদা ও বকেয়া" পাতায় আপনার মাসিক চাঁদার হার, পরিশোধিত মাস ও বাকি বকেয়া দেখা যায়। পেমেন্ট করলে কোষাধ্যক্ষ যাচাই করে রসিদ দেবেন।',
    to: '/finance/dues',
    linkLabel: 'চাঁদা দেখুন',
    audience: 'member',
    keywords: 'chanda dues receipt payment চাঁদা বকেয়া রসিদ',
  },
  {
    id: 'faq-finance',
    question: 'তহবিল, চাঁদা ও খরচের অনুমোদন কে পরিচালনা করেন?',
    answer: 'কোষাধ্যক্ষ ও সভাপতি তহবিল, মাসিক চাঁদার হার, আয়-ব্যয় এবং অনুমোদন-যোগ্য খরচ রসিদসহ পরিচালনা করতে পারেন।',
    to: '/finance',
    linkLabel: 'হিসাব খুলুন',
    audience: 'committee',
    keywords: 'finance fund expense approval তহবিল খরচ হিসাব অনুমোদন',
  },
  {
    id: 'faq-notices',
    question: 'নতুন নোটিশ, সভার RSVP ও ভোটিং কোথায় পাব?',
    answer: 'নোটিশ ও সভা পাতায় সব ঘোষণা দেখা যায় ও RSVP দেওয়া যায়। ক্লাব চ্যাট, মতামত জরিপ ও নির্বাচনেও এখান থেকেই যুক্ত থাকতে পারবেন।',
    to: '/notices',
    linkLabel: 'নোটিশ খুলুন',
    audience: 'all',
    keywords: 'notice meeting rsvp poll vote chat নোটিশ সভা ভোট চ্যাট',
  },
  {
    id: 'faq-approvals',
    question: 'নতুন সদস্য আবেদন ও পদবি কীভাবে অনুমোদন করব?',
    answer: 'পাবলিক আবেদন লিংক বা ক্লাব কোড শেয়ার করে নতুন সদস্য নিন। "আবেদন" পাতায় তাদের তথ্য দেখে সঠিক দায়িত্বে অনুমোদন দিন।',
    to: '/applications',
    linkLabel: 'আবেদন দেখুন',
    audience: 'committee',
    keywords: 'application approve role join member আবেদন অনুমোদন সদস্য',
  },
  {
    id: 'faq-calendar',
    question: 'ক্লাবের কাজ ও স্বেচ্ছাসেবী বণ্টন কীভাবে হয়?',
    answer: 'ক্লাবের সব সভা, অনুষ্ঠান ও ম্যাচ এক ক্যালেন্ডারে থাকে। সদস্যদের কাজ দিলে তাদের বিজ্ঞপ্তিতে রিমাইন্ডার পৌঁছে যায়।',
    to: '/calendar',
    linkLabel: 'ক্যালেন্ডার খুলুন',
    audience: 'committee',
    keywords: 'calendar task volunteer ক্যালেন্ডার কাজ স্বেচ্ছাসেবী',
  },
  {
    id: 'faq-vault',
    question: 'গঠনতন্ত্র, রেজুলেশন ও ক্লাব সম্পদের হিসাব কোথায় রাখব?',
    answer: 'গঠনতন্ত্র ও রেজুলেশন নথি ভল্টে সংরক্ষণ করুন এবং ক্লাবের চেয়ার, সাউন্ড সিস্টেম ও অন্যান্য জিনিসপত্রের হিসাব সম্পদ তালিকায় রাখুন।',
    to: '/vault',
    linkLabel: 'ভল্ট খুলুন',
    audience: 'committee',
    keywords: 'vault document constitution asset ভল্ট নথি গঠনতন্ত্র সম্পদ',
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

  const [faqQuery, setFaqQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [cmsFaqs, setCmsFaqs] = useState<FaqItem[]>([]);

  useEffect(() => {
    let active = true;
    void getDocs(query(collection(db, 'platformCmsItems'), where('active', '==', true), limit(100)))
      .then((snap) => {
        if (!active) return;
        const list = snap.docs
          .map((d) => d.data() as PlatformCmsItem)
          .filter((item) => item.kind === 'faq')
          .sort((a, b) => (a.order || 0) - (b.order || 0))
          .map((item) => {
            const cat = (item.category || '').trim();
            const audience: 'all' | 'committee' | 'member' =
              cat === 'committee' || cat === 'member' ? cat : 'all';
            return {
              id: item.id,
              question: item.title,
              answer: item.body,
              audience,
              keywords: `${item.title} ${item.body} ${item.subtitle || ''}`,
            };
          });
        setCmsFaqs(list);
      })
      .catch(() => {
        // fallback cleanly to default FAQ_ITEMS
      });
    return () => {
      active = false;
    };
  }, []);

  const checklistSteps: SetupStepItem[] = useMemo(
    () => [
      {
        id: 'club-profile',
        title: 'ক্লাবের তথ্য ও লোগো সেট করুন',
        done: Boolean(clubProfile?.nameBn && clubProfile?.address),
        to: '/club',
        ctaLabel: 'সেট করুন',
      },
      {
        id: 'members',
        title: 'কমপক্ষে ৩ জন সদস্য যুক্ত করুন',
        done: members.length >= 3,
        to: '/members',
        ctaLabel: 'যুক্ত করুন',
      },
      {
        id: 'chanda',
        title: 'মাসিক চাঁদার পরিমাণ নির্ধারণ করুন',
        done: Boolean(chandaSettings && chandaSettings.amount > 0),
        to: '/finance/chanda',
        ctaLabel: 'নির্ধারণ করুন',
      },
      {
        id: 'entries',
        title: 'প্রথম তহবিল লেনদেন লিখুন',
        done: entries.length > 0,
        to: '/finance/entries',
        ctaLabel: 'যোগ করুন',
      },
      {
        id: 'notice',
        title: 'প্রথম নোটিশ বা সভা ঘোষণা করুন',
        done: notices.length > 0 || meetings.length > 0,
        to: '/notices',
        ctaLabel: 'ঘোষণা করুন',
      },
      {
        id: 'event',
        title: 'প্রথম অনুষ্ঠান পরিকল্পনা করুন',
        done: events.length > 0,
        to: '/events',
        ctaLabel: 'পরিকল্পনা করুন',
      },
      {
        id: 'public',
        title: 'পাবলিক ক্লাব পেজ প্রকাশ করুন',
        done: Boolean((clubProfile as { description?: string } | null)?.description),
        to: '/public-page',
        ctaLabel: 'প্রকাশ করুন',
      },
    ],
    [clubProfile, members.length, chandaSettings, entries.length, notices.length, meetings.length, events.length],
  );

  const completedCount = checklistSteps.filter((s) => s.done).length;
  const totalCount = checklistSteps.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const [checklistOpen, setChecklistOpen] = useState(completedCount < totalCount);

  const visibleGuides = useMemo(
    () =>
      GUIDE_CARDS.filter((g) => {
        if (g.audience === 'committee' && !isCommittee) return false;
        if (g.audience === 'member' && isCommittee) return false;
        return true;
      }),
    [isCommittee],
  );

  const visibleFaqs = useMemo(() => {
    const source = cmsFaqs.length > 0 ? cmsFaqs : FAQ_ITEMS;
    const scoped = source.filter((f) => {
      if (f.audience === 'committee' && !isCommittee) return false;
      if (f.audience === 'member' && isCommittee) return false;
      return true;
    });
    const q = faqQuery.trim();
    if (!q) return scoped;
    return scoped.filter((f) => matchesAllWords([f.question, f.answer, f.keywords], q));
  }, [cmsFaqs, isCommittee, faqQuery]);

  return (
    <div className="space-y-4 pb-10">
      {/* Setup Checklist — single progress bar in header */}
      {isManager && (
        <section className="list-card overflow-hidden rounded-[20px]">
          <button
            type="button"
            onClick={() => setChecklistOpen((v) => !v)}
            aria-expanded={checklistOpen}
            className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-[#ECFDF5]/40 sm:px-5 dark:hover:bg-white/5"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#10231C] dark:text-white">
                  ক্লাব সেটআপ
                </h2>
                <span className="text-xs font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
                  {toBanglaDigits(completedCount)}/{toBanglaDigits(totalCount)}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#10231C]/8 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-[#059669] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#47635A] transition-transform duration-200 ${
                checklistOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {checklistOpen && (
            <div className="divide-y divide-[#10231C]/8 border-t border-[#10231C]/8 dark:divide-emerald-200/10 dark:border-emerald-200/10">
              {checklistSteps.map((step) => (
                <div
                  key={step.id}
                  className="flex min-h-[50px] items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        step.done
                          ? 'border-[#059669] bg-[#059669] text-white'
                          : 'border-[#10231C]/20 bg-white dark:border-emerald-200/25 dark:bg-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      {step.done && <Check className="h-3 w-3" />}
                    </span>
                    <span
                      className={`truncate text-sm font-medium ${
                        step.done
                          ? 'text-[#47635A] line-through dark:text-emerald-100/50'
                          : 'text-[#10231C] dark:text-white'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  {!step.done && (
                    <Link
                      to={step.to}
                      className="tap-scale inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-[#10231C]/12 bg-white px-2.5 text-xs font-semibold text-[#065F46] hover:bg-[#ECFDF5] dark:border-emerald-200/15 dark:bg-white/5 dark:text-emerald-200"
                    >
                      <span>{step.ctaLabel}</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Clickable Equal-Height Guide Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleGuides.map((guide) => {
          const Icon = guide.icon;
          return (
            <Link
              key={guide.id}
              to={guide.to}
              className="list-card card-hover flex h-full min-h-[60px] items-center justify-between gap-3 rounded-[16px] px-4 py-3.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                  {guide.title}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]" aria-hidden="true" />
            </Link>
          );
        })}
      </section>

      {/* Searchable FAQ Accordion */}
      <section className="list-card overflow-hidden rounded-[20px]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <h2 className="text-sm font-bold text-[#10231C] dark:text-white">
            সচরাচর জিজ্ঞাসা
          </h2>
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="প্রশ্ন খুঁজুন…"
              aria-label="প্রশ্ন খুঁজুন"
              className="min-h-[38px] w-full rounded-xl border border-[#10231C]/12 bg-[#F8FAF9] pl-9 pr-8 text-xs text-[#10231C] placeholder:text-[#47635A]/70 focus:border-[#059669] focus:bg-white focus:outline-none dark:border-emerald-200/15 dark:bg-white/5 dark:text-white"
            />
            {faqQuery && (
              <button
                type="button"
                onClick={() => setFaqQuery('')}
                aria-label="খোঁজ মুছুন"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#47635A] hover:bg-[#F3F6F5] dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {visibleFaqs.length === 0 ? (
          <div className="border-t border-[#10231C]/8 px-4 py-6 text-center text-xs font-medium text-[#47635A] dark:border-emerald-200/10">
            কোনো প্রশ্ন পাওয়া যায়নি
          </div>
        ) : (
          <div className="divide-y divide-[#10231C]/8 border-t border-[#10231C]/8 dark:divide-emerald-200/10 dark:border-emerald-200/10">
            {visibleFaqs.map((item) => {
              const expanded = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenFaqId(expanded ? null : item.id)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#ECFDF5]/40 sm:px-5 dark:hover:bg-white/5"
                  >
                    <span className="text-sm font-semibold text-[#10231C] dark:text-white">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#47635A] transition-transform duration-200 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {expanded && (
                    <div className="space-y-2.5 bg-[#F8FAF9] px-4 py-3 text-xs leading-relaxed text-[#47635A] sm:px-5 dark:bg-white/5 dark:text-emerald-100/80">
                      <p>{item.answer}</p>
                      {item.to && item.linkLabel && (
                        <Link
                          to={item.to}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] hover:underline dark:text-emerald-300"
                        >
                          <span>{item.linkLabel}</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="list-card flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="Club Manager"
            className="h-10 w-10 shrink-0 rounded-xl shadow-xs"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#10231C] dark:text-white">
              Club Manager install করুন
            </p>
            <p className="text-xs text-[#47635A] dark:text-emerald-100/70">
              হোম স্ক্রিন থেকে আলাদা অ্যাপ হিসেবে দ্রুত ব্যবহার করুন
            </p>
          </div>
        </div>
        <PWAInstallButton compact alwaysShow />
      </section>

      <HelpSupportTicketsSection />
    </div>
  );
}
