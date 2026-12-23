import { Link } from 'react-router-dom';
import {
  Building2,
  Cake,
  CalendarHeart,
  ChevronRight,
  HeartHandshake,
  Images,
  LogOut,
  Megaphone,
  MessageSquareText,
  QrCode,
  ShieldCheck,
  Trophy,
  User,
  UserPlus,
  Vote,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useElection } from '../context/ElectionContext';
import { useGallery } from '../context/GalleryContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { ClubRole } from '../types/club';
import { ComplaintStatus } from '../types/gallery';

export function MorePage() {
  const { profile, pendingCount, logout } = useAuth();
  const { unreadNoticeCount } = useNoticeMeeting();
  const {
    isCommittee,
    isManager,
    pendingApplicationsCount,
    todayBirthdaysCount,
  } = useCardApplication();
  const { openVotingElections, openPolls } = useElection();
  const { pendingPhotos, complaints } = useGallery();
  const openVotingCount = openVotingElections.length + openPolls.length;
  const galleryBadgeCount =
    (isCommittee ? pendingPhotos.length : 0) +
    (isManager ? complaints.filter((c) => c.status === ComplaintStatus.NEW).length : 0);
  const isPresident = profile?.role === ClubRole.PRESIDENT;

  const hasCommunicationGroup = isCommittee || isManager;

  return (
    <div className="space-y-5">
      <div className="glass-surface rounded-[24px] p-5">
        <h1 className="text-2xl font-bold text-[#10231C]">আরও</h1>
        <p className="mt-1 text-sm text-[#47635A]">
          {isPresident
            ? 'যোগাযোগ, কার্যক্রম ও ক্লাব পরিচালনার সব সুবিধা এখানে।'
            : 'কার্যক্রম, ক্লাব ও আপনার ব্যক্তিগত তথ্য এখান থেকে দেখুন।'}
        </p>
      </div>

      {/* Group 1: যোগাযোগ */}
      {hasCommunicationGroup && (
        <section className="space-y-2">
          <h2 className="px-2 text-xs font-bold text-[#47635A]">যোগাযোগ</h2>
          <div className="list-card overflow-hidden rounded-[22px] divide-y divide-[#10231C]/8">
            {isCommittee && (
              <Link
                to="/sms"
                className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-sky-50/70"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                    <MessageSquareText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#10231C]">SMS পাঠান</p>
                    <p className="text-xs text-[#47635A]">
                      সদস্য, বকেয়া, সভা, খেলা ও রক্তদাতাদের বার্তা
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
              </Link>
            )}

            {isCommittee && (
              <Link
                to="/cards/verify"
                className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-blue-50/70"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <QrCode className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#10231C]">কার্ড যাচাই</p>
                    <p className="text-xs text-[#47635A]">
                      QR স্ক্যান বা সদস্য নম্বর দিয়ে যাচাই
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
              </Link>
            )}

            {isManager && (
              <Link
                to="/applications"
                className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-blue-50/70"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <UserPlus className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#10231C]">সদস্য আবেদন</p>
                    <p className="text-xs text-[#47635A]">
                      নতুন আবেদন যাচাই, অনুমোদন ও আবেদন লিংক
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {pendingApplicationsCount > 0 && (
                    <span className="min-w-[24px] rounded-full bg-blue-700 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                      {pendingApplicationsCount}
                    </span>
                  )}
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
                </div>
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Group 2: কার্যক্রম */}
      <section className="space-y-2">
        <h2 className="px-2 text-xs font-bold text-[#47635A]">কার্যক্রম</h2>
        <div className="list-card overflow-hidden rounded-[22px] divide-y divide-[#10231C]/8">
          <Link
            to="/elections"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-violet-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                <Vote className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">নির্বাচন ও ভোট</p>
                <p className="text-xs text-[#47635A]">
                  কমিটি নির্বাচন (গোপন ব্যালট), মতামত ভোট ও ইতিহাস
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {openVotingCount > 0 && (
                <span className="min-w-[24px] rounded-full bg-violet-600 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                  {openVotingCount}
                </span>
              )}
              <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
            </div>
          </Link>

          <Link
            to="/gallery"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-amber-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Images className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">গ্যালারি ও ইতিহাস</p>
                <p className="text-xs text-[#47635A]">
                  ছবি অ্যালবাম, ইতিহাস, পুরস্কার, হারানো-পাওয়া ও অভিযোগ
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {galleryBadgeCount > 0 && (
                <span className="min-w-[24px] rounded-full bg-amber-600 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                  {galleryBadgeCount > 99 ? '99+' : galleryBadgeCount}
                </span>
              )}
              <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
            </div>
          </Link>

          <Link
            to="/social"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-rose-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <HeartHandshake className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">সামাজিক কাজ</p>
                <p className="text-xs text-[#47635A]">
                  রক্তদাতা, সাহায্যের কেস ও এলাকার কার্যক্রম
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
          </Link>

          <Link
            to="/sports"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-orange-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">খেলা</p>
                <p className="text-xs text-[#47635A]">
                  খেলোয়াড়, দল, ম্যাচ সময়সূচি ও ফলাফল
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
          </Link>

          <Link
            to="/events"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-rose-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <CalendarHeart className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">অনুষ্ঠান</p>
                <p className="text-xs text-[#47635A]">
                  ক্লাবের অনুষ্ঠান, বাজেট, হিসাব ও স্বেচ্ছাসেবী
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
          </Link>

          <Link
            to="/notices"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-amber-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Megaphone className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">নোটিশ ও সভা</p>
                <p className="text-xs text-[#47635A]">
                  ক্লাবের নোটিশ বোর্ড, সভার সময়সূচি ও সিদ্ধান্ত
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {unreadNoticeCount > 0 && (
                <span className="min-w-[24px] rounded-full bg-amber-500 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                  {unreadNoticeCount > 99 ? '99+' : unreadNoticeCount}
                </span>
              )}
              <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
            </div>
          </Link>

          <Link
            to="/birthdays"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-amber-50/70"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Cake className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-[#10231C]">আজকের জন্মদিন</p>
                <p className="text-xs text-[#47635A]">
                  আজ ও আগামী ৭ দিনের জন্মদিনের তালিকা
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {todayBirthdaysCount > 0 && (
                <span className="min-w-[24px] rounded-full bg-amber-500 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                  {todayBirthdaysCount}
                </span>
              )}
              <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
            </div>
          </Link>
        </div>
      </section>

      {/* Group 3: পরিচালনা */}
      <section className="space-y-2">
        <h2 className="px-2 text-xs font-bold text-[#47635A]">পরিচালনা</h2>
        <div className="list-card overflow-hidden rounded-[22px] divide-y divide-[#10231C]/8">
          {isPresident && (
            <Link
              to="/approvals"
              className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-[#059669]/5"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                    pendingCount > 0
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#10231C]">অনুমোদন</p>
                  <p className="text-xs text-[#47635A]">
                    প্রবেশ অনুরোধ, ভূমিকা পরিবর্তন ও পূর্ব-যুক্ত ইমেইল
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {pendingCount > 0 && (
                  <span className="min-w-[24px] rounded-full bg-amber-500 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-white">
                    {pendingCount}
                  </span>
                )}
                <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
              </div>
            </Link>
          )}

          <Link
            to="/club"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-[#059669]/5"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-bold text-[#10231C]">ক্লাব প্রোফাইল</p>
                <p className="text-xs text-[#47635A]">ক্লাবের নাম, ঠিকানা, বিবরণ ও লোগো</p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
          </Link>

          <Link
            to="/profile"
            className="tap-scale flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 hover:bg-[#059669]/5"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                <User className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-bold text-[#10231C]">আমার প্রোফাইল</p>
                <p className="text-xs text-[#47635A]">নাম, মোবাইল, রক্তের গ্রুপ, পাসওয়ার্ড ও ছবি</p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#47635A]" />
          </Link>

          <button
            type="button"
            onClick={() => void logout()}
            className="tap-scale flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-rose-50/70"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                <LogOut className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-bold text-rose-700">লগআউট</p>
                <p className="text-xs text-[#47635A]">এই অ্যাকাউন্ট থেকে বের হয়ে যান</p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-rose-400" />
          </button>
        </div>
      </section>
    </div>
  );
}
