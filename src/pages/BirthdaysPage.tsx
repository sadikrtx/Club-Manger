import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Cake, CheckCircle2, MessageCircle, MessageSquareText, Phone } from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { usePlatform } from '../context/PlatformContext';
import { useMembers } from '../context/MembersContext';
import { useSms } from '../context/SmsContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { db } from '../lib/firebase';
import { toBanglaDigits } from '../lib/format';
import { ROLE_META } from '../lib/roles';
import { buildWhatsAppShareUrl } from '../lib/share';
import { COMMITTEE_ROLES, OFFICIAL_CLUB_NAME_BN } from '../types/club';
import type { BirthdayWishLog } from '../types/features2';
import { SmsRecipientGroup, SmsTemplateKey } from '../types/sms';

export function BirthdaysPage() {
  const navigate = useNavigate();
  const { firebaseUser, profile, clubProfile } = useAuth();
  const { isDemo } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const isCommittee = COMMITTEE_ROLES.includes(effectiveRole);
  const { upcomingBirthdays } = useCardApplication();
  const { photoMap } = useMembers();
  const { canSendDirect, applyQuickSend } = useSms();

  const currentYear = String(new Date().getFullYear());
  const autoKey = `club_bday_auto_${activeClubId || 'default'}`;
  const [autoEnabled, setAutoEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(autoKey) !== 'off';
    } catch {
      return true;
    }
  });
  const [wishLogs, setWishLogs] = useState<BirthdayWishLog[]>([]);

  useEffect(() => {
    if (isDemo && demoRichData) {
      setWishLogs([...demoRichData.birthdayWishLogs]);
      return;
    }
    if (!activeClubId || !firebaseUser) return;
    return onSnapshot(
      query(
        collection(db, 'birthdayWishLogs'),
        where('clubId', '==', activeClubId),
        where('year', '==', currentYear),
        limit(120),
      ),
      (snap) => setWishLogs(snap.docs.map((d) => d.data() as BirthdayWishLog)),
      () => setWishLogs([]),
    );
  }, [activeClubId, firebaseUser, currentYear, isDemo, demoRichData]);

  const toggleAuto = () => {
    const next = !autoEnabled;
    setAutoEnabled(next);
    try {
      localStorage.setItem(autoKey, next ? 'on' : 'off');
    } catch {
      // ignore
    }
  };

  const logWish = async (memberId: string, memberName: string, channel: 'whatsapp' | 'sms') => {
    if (isDemo || !activeClubId || !firebaseUser || !isCommittee) return;
    try {
      const ref = doc(collection(db, 'birthdayWishLogs'));
      await setDoc(ref, {
        id: ref.id,
        clubId: activeClubId,
        memberId,
        memberName: memberName.slice(0, 120),
        year: currentYear,
        channel,
        sentBy: firebaseUser.uid,
        sentByName: (profile?.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
      });
    } catch {
      // non-blocking
    }
  };

  const wishedMemberIds = new Set(wishLogs.map((w) => w.memberId));
  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const todayList = upcomingBirthdays.filter((b) => b.isToday);
  const nextList = upcomingBirthdays.filter((b) => !b.isToday);

  const sendBulkSms = () => {
    const ids = todayList.map((t) => t.member.id);
    if (ids.length === 0) return;
    for (const t of todayList) {
      void logWish(t.member.id, t.member.name, 'sms');
    }
    applyQuickSend({
      group: SmsRecipientGroup.SELECTED_MEMBERS,
      templateKey: SmsTemplateKey.BLANK,
      selectedMemberIds: ids,
      message: `শুভ জন্মদিন! আপনার সুস্বাস্থ্য, আনন্দ ও উজ্জ্বল ভবিষ্যৎ কামনা করছি। — ${clubNameBn}`,
      contextLabel: `জন্মদিন শুভেচ্ছা (${toBanglaDigits(ids.length)} জন)`,
    });
    navigate('/sms');
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface flex flex-col gap-3 rounded-[24px] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
            <Cake className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">জন্মদিন ও শুভেচ্ছা</h1>
            <p className="text-sm text-[#47635A]">
              আজ ও আগামী ৭ দিনের তালিকা · {toBanglaDigits(wishLogs.length)}টি শুভেচ্ছা রেকর্ড ({toBanglaDigits(currentYear)})
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isCommittee && (
            <button
              type="button"
              onClick={toggleAuto}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                autoEnabled
                  ? 'border-emerald-200 bg-[#ECFDF5] text-[#065F46]'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>অটো রিমাইন্ডার: {autoEnabled ? 'চালু' : 'বন্ধ'}</span>
            </button>
          )}
          {canSendDirect && todayList.length > 0 && (
            <button
              type="button"
              onClick={sendBulkSms}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>আজকের সবাইকে SMS</span>
            </button>
          )}
        </div>
      </section>

      {upcomingBirthdays.length === 0 ? (
        <div className="rounded-[24px] border border-[#10231C]/8 bg-white/95 p-8 text-center shadow-sm">
          <Cake className="mx-auto h-10 w-10 text-emerald-300" />
          <p className="mt-3 text-base font-bold text-[#10231C]">
            আজ বা আগামী ৭ দিনে কারো জন্মদিন নেই
          </p>
          <p className="mt-1 text-sm text-[#47635A]">
            সদস্য প্রোফাইলে জন্মতারিখ যুক্ত থাকলে এখানে স্বয়ংক্রিয়ভাবে দেখাবে।
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {todayList.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-1 text-sm font-bold text-[#065F46]">
                আজ জন্মদিন ({toBanglaDigits(todayList.length)})
              </h2>
              <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
                {todayList.map(({ member }) => {
                  const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
                  const wished = wishedMemberIds.has(member.id);
                  return (
                    <div
                      key={member.id}
                      className="card-hover flex items-center justify-between gap-3 rounded-[22px] border border-emerald-200 bg-[#ECFDF5]/70 p-3.5 shadow-sm"
                    >
                      <Link
                        to={`/members/${member.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-emerald-200 ring-2 ring-white">
                          {photoUrl ? (
                            <img src={photoUrl} alt={member.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-lg font-bold text-[#065F46]">
                              {(member.name.trim()[0] || '?').toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-base font-bold text-[#10231C]">
                            {member.name}
                          </p>
                          <p className="flex items-center gap-1 text-xs text-[#065F46]">
                            <span>{ROLE_META[member.role]?.label || 'সদস্য'}</span>
                            {wished && (
                              <span className="inline-flex items-center gap-0.5 font-bold">
                                · <CheckCircle2 className="h-3 w-3" /> পাঠানো হয়েছে
                              </span>
                            )}
                          </p>
                        </div>
                      </Link>
                      {member.mobile && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <a
                            href={buildWhatsAppShareUrl(
                              `শুভ জন্মদিন, ${member.name}! আপনার সুস্বাস্থ্য, আনন্দ ও উজ্জ্বল ভবিষ্যৎ কামনা করি। — ${clubNameBn}`,
                              member.mobile,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => void logWish(member.id, member.name, 'whatsapp')}
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#059669] text-white"
                            aria-label="WhatsApp-এ শুভেচ্ছা পাঠান"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </a>
                          <a
                            href={`tel:${member.mobile}`}
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-white text-[#065F46]"
                            aria-label="কল করুন"
                          >
                            <Phone className="h-4 w-4" />
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {nextList.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-1 text-sm font-bold text-[#47635A]">
                আগামী ৭ দিনে ({toBanglaDigits(nextList.length)})
              </h2>
              <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
                {nextList.map(({ member, daysUntil, nextDateLabel }) => {
                  const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
                  return (
                    <div
                      key={member.id}
                      className="card-hover flex items-center justify-between gap-3 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3.5 shadow-sm"
                    >
                      <Link
                        to={`/members/${member.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-emerald-100">
                          {photoUrl ? (
                            <img src={photoUrl} alt={member.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-lg font-bold text-emerald-900">
                              {(member.name.trim()[0] || '?').toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-base font-bold text-[#10231C]">
                            {member.name}
                          </p>
                          <p className="text-xs text-[#47635A] tabular-nums">
                            {toBanglaDigits(daysUntil)} দিন পর · {nextDateLabel}
                          </p>
                        </div>
                      </Link>
                      {member.mobile && (
                        <a
                          href={`tel:${member.mobile}`}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#065F46]"
                          aria-label="কল করুন"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
