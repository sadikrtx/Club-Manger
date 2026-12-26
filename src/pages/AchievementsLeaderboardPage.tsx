import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Crown,
  Medal,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { MemberAvatar } from '../components/MemberAvatar';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { pushClubNotification, resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMonthLabel, getCurrentMonth } from '../lib/finance';
import { COMMITTEE_ROLES, ClubRole, MemberStatus } from '../types/club';
import { MoneyEntryStatus, MoneyEntryType } from '../types/finance';
import { AttendanceStatus } from '../types/noticeMeeting';

type HonorCategory = 'best_member' | 'best_player' | 'top_contributor';

interface MonthlyHonorRecord {
  id: string;
  clubId: string;
  month: string;
  category: HonorCategory;
  memberId: string;
  memberName: string;
  memberNumber: string;
  reason: string;
  awardedBy: string;
  awardedByName: string;
  createdAt?: Timestamp | null;
}

const HONOR_CATEGORY_LABELS: Record<HonorCategory, string> = {
  best_member: 'মাসের সেরা সদস্য',
  best_player: 'মাসের সেরা খেলোয়াড়',
  top_contributor: 'মাসের সেরা অবদানকারী',
};

interface AchievementsLeaderboardPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function AchievementsLeaderboardPage({ onToast }: AchievementsLeaderboardPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { members, photoMap } = useMembers();
  const { awards } = useGallery();
  const { attendanceByMeeting } = useNoticeMeeting();
  const { entries } = useFinance();

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);
  const isPresident = role === ClubRole.PRESIDENT;

  const [tab, setTab] = useState<'honors' | 'leaderboard' | 'awards'>('honors');
  const [honors, setHonors] = useState<MonthlyHonorRecord[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  const [month, setMonth] = useState(getCurrentMonth());
  const [category, setCategory] = useState<HonorCategory>('best_member');
  const [memberId, setMemberId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) => a.name.localeCompare(b.name, 'bn')),
    [members],
  );

  useEffect(() => {
    const qHon = query(
      collection(db, 'clubMonthlyHonors'),
      where('clubId', '==', effectiveClubId),
    );
    const unsub = onSnapshot(
      qHon,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MonthlyHonorRecord)
          .sort((a, b) => b.month.localeCompare(a.month));
        setHonors(list);
      },
      () => {},
    );
    return () => unsub();
  }, [effectiveClubId]);

  // Real-data activity leaderboard across attendance, chanda/donations, and honors/awards
  const leaderboard = useMemo(() => {
    const attPresent: Record<string, number> = {};
    Object.values(attendanceByMeeting).forEach((recMap) => {
      Object.values(recMap).forEach((rec) => {
        if (rec.status === AttendanceStatus.PRESENT) {
          attPresent[rec.memberId] = (attPresent[rec.memberId] || 0) + 1;
        }
      });
    });

    const financePoints: Record<string, { chandaCount: number; donationTotal: number }> = {};
    entries.forEach((e) => {
      if (e.status === MoneyEntryStatus.VOIDED || !e.memberId) return;
      if (!financePoints[e.memberId]) {
        financePoints[e.memberId] = { chandaCount: 0, donationTotal: 0 };
      }
      if (e.type === MoneyEntryType.CHANDA) {
        financePoints[e.memberId].chandaCount += 1;
      } else if (e.type === MoneyEntryType.DONATION) {
        financePoints[e.memberId].donationTotal += e.amount;
      }
    });

    const honorCount: Record<string, number> = {};
    honors.forEach((h) => {
      honorCount[h.memberId] = (honorCount[h.memberId] || 0) + 1;
    });
    const awardCount: Record<string, number> = {};
    awards.forEach((a) => {
      if (a.recipientMemberId) {
        awardCount[a.recipientMemberId] = (awardCount[a.recipientMemberId] || 0) + 1;
      }
    });

    return activeMembers
      .map((member) => {
        const present = attPresent[member.id] || 0;
        const chanda = financePoints[member.id]?.chandaCount || 0;
        const donated = financePoints[member.id]?.donationTotal || 0;
        const earnedHonors = (honorCount[member.id] || 0) + (awardCount[member.id] || 0);
        const score =
          present * 10 +
          chanda * 8 +
          Math.min(30, Math.floor(donated / 200)) +
          earnedHonors * 15;
        return { member, present, chanda, earnedHonors, score };
      })
      .filter((r) => r.score > 0 || honors.length > 0 || entries.length > 0)
      .sort((a, b) => b.score - a.score || a.member.name.localeCompare(b.member.name, 'bn'));
  }, [activeMembers, attendanceByMeeting, entries, honors, awards]);

  const handleAwardHonor = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !isCommittee) return;
    const chosen = activeMembers.find((m) => m.id === memberId);
    if (!chosen) {
      onToast('error', 'সদস্য নির্বাচন করুন।');
      return;
    }
    setBusy(true);
    try {
      const ref = doc(collection(db, 'clubMonthlyHonors'));
      const label = HONOR_CATEGORY_LABELS[category];
      await setDoc(ref, {
        id: ref.id,
        clubId: effectiveClubId,
        month,
        category,
        memberId: chosen.id,
        memberName: chosen.name,
        memberNumber: chosen.memberNumber || '',
        reason: reason.trim().slice(0, 300),
        awardedBy: firebaseUser.uid,
        awardedByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
      });
      await pushClubNotification({
        clubId: effectiveClubId,
        audience: 'all',
        type: 'notice',
        title: `অভিনন্দন: ${chosen.name} — ${label}`,
        body: `${formatMonthLabel(month)}${reason.trim() ? ` · ${reason.trim()}` : ''}`,
        linkTo: '/achievements',
        createdBy: firebaseUser.uid,
        createdByName: profile.name || 'কমিটি',
      }).catch(() => {});
      void logClubAudit({
        action: 'monthly_honor_awarded',
        category: 'member',
        targetId: chosen.id,
        targetName: chosen.name,
        summary: `${label} (${formatMonthLabel(month)}): ${chosen.name}`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
        clubId: effectiveClubId,
      });
      setMemberId('');
      setReason('');
      setSheetOpen(false);
      onToast('success', 'সম্মাননা সফলভাবে ঘোষণা করা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHonor = async (item: MonthlyHonorRecord) => {
    if (!isPresident) return;
    try {
      await deleteDoc(doc(db, 'clubMonthlyHonors', item.id));
      onToast('success', 'সম্মাননা রেকর্ড সরানো হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <section className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#10231C]">অর্জন ও লিডারবোর্ড</h1>
              <p className="text-xs text-[#47635A]">
                মাসিক সম্মাননা, সক্রিয় সদস্য র‍্যাংকিং ও ক্লাবের সব পুরস্কার।
              </p>
            </div>
          </div>
          {isCommittee && (
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" />
              <span>মাসিক সম্মাননা দিন</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#065F46]/8 p-1">
          <button
            type="button"
            onClick={() => setTab('honors')}
            className={`min-h-[44px] rounded-xl text-xs font-bold sm:text-sm ${
              tab === 'honors' ? 'bg-[#059669] text-white shadow-sm' : 'text-[#47635A]'
            }`}
          >
            মাসিক সম্মাননা
          </button>
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`min-h-[44px] rounded-xl text-xs font-bold sm:text-sm ${
              tab === 'leaderboard' ? 'bg-[#059669] text-white shadow-sm' : 'text-[#47635A]'
            }`}
          >
            সক্রিয়তা র‍্যাংকিং
          </button>
          <button
            type="button"
            onClick={() => setTab('awards')}
            className={`min-h-[44px] rounded-xl text-xs font-bold sm:text-sm ${
              tab === 'awards' ? 'bg-[#059669] text-white shadow-sm' : 'text-[#47635A]'
            }`}
          >
            ক্লাব পুরস্কার ({toBanglaDigits(awards.length)})
          </button>
        </div>
      </section>

      {tab === 'honors' && (
        <>
          {honors.length === 0 ? (
            <EmptyState
              icon={Crown}
              title="এখনো কোনো মাসিক সম্মাননা দেওয়া হয়নি"
              description={
                isCommittee
                  ? 'প্রতি মাসে সেরা সদস্য, সেরা খেলোয়াড় ও সেরা অবদানকারীকে সম্মাননা দিয়ে উৎসাহিত করুন।'
                  : 'কমিটি মাসিক সম্মাননা ঘোষণা করলে এখানে উদযাপন কার্ড দেখা যাবে।'
              }
              ctaLabel={isCommittee ? 'প্রথম সম্মাননা ঘোষণা করুন' : undefined}
              onCtaClick={isCommittee ? () => setSheetOpen(true) : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {honors.map((item) => {
                const mem = members.find((m) => m.id === item.memberId);
                const photoUrl = mem?.hasPhoto ? photoMap[mem.id] : null;
                return (
                  <article
                    key={item.id}
                    className="list-card relative overflow-hidden rounded-[22px] border border-emerald-200 bg-gradient-to-br from-[#ECFDF5] via-white to-white p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#059669] px-3 py-1 text-[11px] font-bold text-white">
                        <Sparkles className="h-3 w-3" />
                        {HONOR_CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#065F46]">
                        {formatMonthLabel(item.month)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <MemberAvatar photoUrl={photoUrl} name={item.memberName} size="md" />
                      <div className="min-w-0">
                        <Link
                          to={`/members/${item.memberId}`}
                          className="block truncate text-base font-bold text-[#10231C] hover:text-[#059669]"
                        >
                          {item.memberName}
                        </Link>
                        {item.memberNumber && (
                          <p className="text-xs tabular-nums text-[#47635A]">{item.memberNumber}</p>
                        )}
                      </div>
                    </div>

                    {item.reason && (
                      <p className="rounded-xl bg-white/90 px-3 py-2 text-xs leading-relaxed text-[#47635A]">
                        &ldquo;{item.reason}&rdquo;
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[#47635A]">
                      <span>ঘোষণা: {item.awardedByName}</span>
                      {isPresident && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteHonor(item)}
                          className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          মুছুন
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'leaderboard' && (
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#10231C]">বাস্তব তথ্যে সক্রিয়তা লিডারবোর্ড</h2>
            <p className="text-xs text-[#47635A]">
              সভায় উপস্থিতি (×১০), নিয়মিত চাঁদা (×৮), অনুদান ও অর্জিত পুরস্কারের ভিত্তিতে হিসাবকৃত।
            </p>
          </div>
          {leaderboard.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="র‍্যাংকিংয়ের জন্য পর্যাপ্ত কার্যক্রম এখনো নেই"
              description="হাজিরা, চাঁদা বা সম্মাননা যুক্ত হলে স্বয়ংক্রিয়ভাবে লিডারবোর্ড তৈরি হবে।"
            />
          ) : (
            <div className="divide-y divide-[#10231C]/8">
              {leaderboard.slice(0, 20).map((row, idx) => (
                <Link
                  key={row.member.id}
                  to={`/members/${row.member.id}`}
                  className="flex items-center justify-between gap-3 py-3 hover:bg-[#ECFDF5]/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        idx === 0
                          ? 'bg-[#059669] text-white'
                          : idx <= 2
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : 'bg-[#F3F6F5] text-[#47635A]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#10231C]">{row.member.name}</p>
                      <p className="text-xs tabular-nums text-[#47635A]">
                        উপস্থিত {row.present} · চাঁদা {row.chanda} · সম্মাননা {row.earnedHonors}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold tabular-nums text-[#065F46]">
                    <Medal className="h-3.5 w-3.5" />
                    {row.score} পয়েন্ট
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'awards' && (
        <>
          {awards.length === 0 ? (
            <EmptyState
              icon={Award}
              title="এখনো কোনো পুরস্কার নথিভুক্ত নেই"
              description="গ্যালারি ও ইতিহাস অংশ থেকে ক্লাব ও সদস্যদের পুরস্কার যুক্ত করতে পারবেন।"
              ctaLabel="গ্যালারি ও পুরস্কার দেখুন"
              ctaTo="/gallery"
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {awards.map((aw) => (
                <article key={aw.id} className="list-card rounded-[22px] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      {aw.recipientType === 'member' ? 'সদস্য' : aw.recipientType === 'team' ? 'দল' : 'ক্লাব'}
                    </span>
                    <span className="text-xs tabular-nums text-[#47635A]">{aw.awardedDate}</span>
                  </div>
                  <h3 className="text-base font-bold text-[#10231C]">{aw.title}</h3>
                  <p className="text-xs font-semibold text-[#065F46]">{aw.recipientName}</p>
                  {aw.sourceLabel && <p className="text-xs text-[#47635A]">{aw.sourceLabel}</p>}
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => !busy && setSheetOpen(false)}
        title="মাসিক সম্মাননা ঘোষণা"
        subtitle="সদস্য প্রোফাইলে ব্যাজ যুক্ত হবে এবং সবাইকে জানানো হবে"
      >
        <form onSubmit={handleAwardHonor} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">মাস</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                required
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">সম্মাননার ধরন</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HonorCategory)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                <option value="best_member">মাসের সেরা সদস্য</option>
                <option value="best_player">মাসের সেরা খেলোয়াড়</option>
                <option value="top_contributor">মাসের সেরা অবদানকারী</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">সদস্য নির্বাচন *</label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
            >
              <option value="">নির্বাচন করুন</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.memberNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">সংক্ষিপ্ত প্রশংসাপত্র / কারণ</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="কী অবদানের জন্য এই সম্মাননা দেওয়া হচ্ছে…"
              className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'ঘোষণা হচ্ছে…' : 'সম্মাননা প্রকাশ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
