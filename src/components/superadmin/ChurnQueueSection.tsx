import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarPlus, Eye, MessageCircle } from 'lucide-react';
import { doc, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getDaysRemaining, getEffectiveClubStatus, type ClubRecord } from '../../types/platform';

interface Props {
  clubs: ClubRecord[];
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onRefresh: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
  onImpersonate: (club: ClubRecord) => void;
}

export function ChurnQueueSection({ clubs, onLogAudit, onRefresh, onToast, onImpersonate }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const queue = useMemo(() => {
    return clubs
      .filter((c) => !c.isOwnerClub && !c.lifetimeFree && !c.suspended)
      .map((c) => ({ club: c, status: getEffectiveClubStatus(c), days: getDaysRemaining(c) }))
      .filter((item) => item.status === 'expired' || (item.days !== null && item.days <= 14))
      .sort((a, b) => (a.days ?? -999) - (b.days ?? -999));
  }, [clubs]);

  const extendDays = async (club: ClubRecord, extraDays: number) => {
    setBusyId(club.id);
    try {
      const nowMs = Date.now();
      const baseMs = Math.max(
        nowMs,
        club.subscriptionEndsAt?.toMillis?.() ?? 0,
        club.trialEndsAt?.toMillis?.() ?? 0,
      );
      const nextDate = new Date(baseMs + extraDays * 86400000);
      await updateDoc(doc(db, 'clubs', club.id), {
        subscriptionStatus: 'active',
        subscriptionEndsAt: Timestamp.fromDate(nextDate),
        updatedAt: serverTimestamp(),
      });
      await onLogAudit(
        `ক্লাবের মেয়াদ +${toBanglaDigits(extraDays)} দিন বাড়ানো`,
        club.id,
        club.nameBn,
        `মেয়াদ ও চার্ন কিউ থেকে ${toBanglaDigits(extraDays)} দিন বর্ধিত`,
      );
      onToast('success', `${club.nameBn}-এর মেয়াদ ${toBanglaDigits(extraDays)} দিন বাড়ানো হয়েছে।`);
      onRefresh();
    } catch {
      onToast('error', 'মেয়াদ বাড়ানো যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="list-card h-fit rounded-[22px] p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <h3 className="text-base font-bold text-[#10231C]">
            মেয়াদোত্তীর্ণ ও ঝুঁকিপূর্ণ ক্লাব ({toBanglaDigits(queue.length)})
          </h3>
        </div>
        <span className="text-xs text-[#47635A]">১৪ দিনের মধ্যে মেয়াদ শেষ</span>
      </div>

      {queue.length === 0 ? (
        <div className="rounded-xl bg-[#ECFDF5] px-4 py-3 text-sm text-[#065F46] space-y-1">
          <p className="font-semibold">বর্তমানে কোনো ঝুঁকিপূর্ণ বা মেয়াদোত্তীর্ণ ক্লাব নেই।</p>
          <p className="text-xs text-[#47635A]">
            কোনো ক্লাবের মেয়াদ ১৪ দিন বা তার কমে এলে এখান থেকেই এক ট্যাপে হোয়াটসঅ্যাপ রিমাইন্ডার পাঠানো বা মেয়াদ বাড়ানো যাবে।
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white">
          {queue.map(({ club, status, days }) => {
            const phone = (club.presidentMobile || club.mobile || '').replace(/[^0-9]/g, '');
            const waText = encodeURIComponent(
              `আসসালামু আলাইকুম, ${club.nameBn}-এর সাবস্ক্রিপশন ${
                status === 'expired' ? 'মেয়াদোত্তীর্ণ হয়েছে' : `${toBanglaDigits(days ?? 0)} দিনের মধ্যে শেষ হচ্ছে`
              }। সেবা চালু রাখতে দ্রুত নবায়ন করুন।`,
            );
            return (
              <div key={club.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#10231C]">{club.nameBn}</p>
                  <p className="text-xs text-[#47635A]">
                    সভাপতি: {club.presidentName || 'অজানা'} ·{' '}
                    <span className={status === 'expired' ? 'font-bold text-rose-700' : 'font-bold text-amber-700'}>
                      {status === 'expired' ? 'মেয়াদ শেষ' : `বাকি ${toBanglaDigits(Math.max(0, days ?? 0))} দিন`}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === club.id}
                    onClick={() => void extendDays(club, 7)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-2.5 text-xs font-bold text-[#065F46]"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>+৭ দিন</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === club.id}
                    onClick={() => void extendDays(club, 30)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#059669] px-2.5 text-xs font-bold text-white"
                  >
                    <span>+৩০ দিন</span>
                  </button>
                  {phone && (
                    <a
                      href={`https://wa.me/${phone.startsWith('88') ? phone : `88${phone}`}?text=${waText}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>রিমাইন্ড</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onImpersonate(club)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#47635A]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>ভিউ</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
