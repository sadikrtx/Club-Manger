import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Droplet,
  HandHelping,
  Megaphone,
  MessageCircle,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import {
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useDemoRichData } from '../demo/DemoProviders';
import { useRoleView } from '../context/RoleViewContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { usePlatform } from '../context/PlatformContext';
import { useSettings } from '../context/SettingsContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { buildBloodNeedBroadcastText, buildWhatsAppShareUrl } from '../lib/share';
import { toBanglaDigits } from '../lib/format';
import {
  isManagerRole as checkManagerRole,
  isPresidentOnly,
} from '../lib/rolePermissions';
import {
  COMMITTEE_ROLES,
  ClubRole,
  MEMBER_BLOOD_GROUPS,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  type MemberBloodGroup,
} from '../types/club';

interface ClubNotificationDoc {
  id: string;
  clubId: string;
  recipientUid: string;
  audience: 'all' | 'committee' | 'user';
  type: 'approval' | 'task' | 'mention' | 'volunteer' | 'reminder' | 'notice';
  title: string;
  body: string;
  linkTo: string;
  readByUids: string[];
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

interface NotificationsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function NotificationsPage({ onToast }: NotificationsPageProps) {
  const { firebaseUser, profile, clubProfile, pendingCount } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { members } = useMembers();
  const { notices, meetings, unreadNoticeCount, readNoticeIds, markNoticeRead } =
    useNoticeMeeting();
  const { pendingApplicationsCount, isManager: isActualManager } = useCardApplication();
  const { notifPrefs } = useSettings();

  const role = effectiveRole;
  const isPresident = isPresidentOnly(role);
  const isManager = checkManagerRole(role) && isActualManager;
  const isCommittee = COMMITTEE_ROLES.includes(role);
  const uid = firebaseUser?.uid || '';

  const [allNotifs, setAllNotifs] = useState<ClubNotificationDoc[]>([]);
  const [committeeNotifs, setCommitteeNotifs] = useState<ClubNotificationDoc[]>([]);
  const [personalNotifs, setPersonalNotifs] = useState<ClubNotificationDoc[]>([]);

  const [bloodGroup, setBloodGroup] = useState<MemberBloodGroup>('O+');
  const [hospital, setHospital] = useState('');
  const [patientInfo, setPatientInfo] = useState('');
  const [contactMobile, setContactMobile] = useState(profile?.phone || '');
  const [neededTime, setNeededTime] = useState('');
  const [donorAvailable, setDonorAvailable] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bgsc_donor_available') !== 'false';
    } catch {
      return true;
    }
  });

  // Audience-aligned Firestore listeners so list rule conditions always pass
  useEffect(() => {
    if (isDemo && demoRichData) {
      setAllNotifs(demoRichData.notifications.filter((n) => n.audience === 'all'));
      setCommitteeNotifs(
        isCommittee ? demoRichData.notifications.filter((n) => n.audience === 'committee') : [],
      );
      setPersonalNotifs([]);
      return;
    }
    if (!uid) return;
    const unsubAll = onSnapshot(
      query(
        collection(db, 'clubNotifications'),
        where('clubId', '==', effectiveClubId),
        where('audience', '==', 'all'),
      ),
      (snap) => {
        setAllNotifs(snap.docs.map((d) => d.data() as ClubNotificationDoc));
      },
      () => {},
    );

    const unsubCommittee = isCommittee
      ? onSnapshot(
          query(
            collection(db, 'clubNotifications'),
            where('clubId', '==', effectiveClubId),
            where('audience', '==', 'committee'),
          ),
          (snap) => {
            setCommitteeNotifs(snap.docs.map((d) => d.data() as ClubNotificationDoc));
          },
          () => {},
        )
      : () => {};

    const unsubUser = onSnapshot(
      query(
        collection(db, 'clubNotifications'),
        where('clubId', '==', effectiveClubId),
        where('audience', '==', 'user'),
        where('recipientUid', '==', uid),
      ),
      (snap) => {
        setPersonalNotifs(snap.docs.map((d) => d.data() as ClubNotificationDoc));
      },
      () => {},
    );

    return () => {
      unsubAll();
      unsubCommittee();
      unsubUser();
    };
  }, [effectiveClubId, isCommittee, uid, isDemo, demoRichData]);

  const mergedClubNotifs = useMemo(() => {
    const map = new Map<string, ClubNotificationDoc>();
    [...personalNotifs, ...committeeNotifs, ...allNotifs].forEach((n) => {
      const link = n.linkTo || '';
      if (!isPresident && (link === '/approvals' || link.startsWith('/approvals/'))) {
        return;
      }
      if (
        !isManager &&
        (n.type === 'approval' ||
          link === '/applications' ||
          link.startsWith('/applications/'))
      ) {
        return;
      }
      map.set(n.id, n);
    });
    return Array.from(map.values()).sort(
      (a, b) =>
        (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
    );
  }, [allNotifs, committeeNotifs, personalNotifs, isPresident, isManager]);

  const unreadClubNotifs = useMemo(
    () => mergedClubNotifs.filter((n) => !uid || !n.readByUids?.includes(uid)),
    [mergedClubNotifs, uid],
  );

  const toggleDonorAvailability = () => {
    const next = !donorAvailable;
    setDonorAvailable(next);
    try {
      localStorage.setItem('bgsc_donor_available', String(next));
    } catch {
      // ignore
    }
    onToast(
      'success',
      next ? 'রক্তদানের জন্য আপনি এখন "প্রস্তুত" অবস্থায় আছেন।' : 'রক্তদানের প্রাপ্যতা সাময়িকভাবে বন্ধ রাখা হয়েছে।',
    );
  };

  const matchingDonors = useMemo(
    () =>
      members.filter(
        (m) => m.status === MemberStatus.ACTIVE && m.bloodGroup === bloodGroup,
      ),
    [members, bloodGroup],
  );

  const feedItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'club_notif' | 'notice' | 'meeting' | 'approval';
      notifDoc?: ClubNotificationDoc;
      title: string;
      subtitle: string;
      to: string;
      unread: boolean;
      shareText?: string;
    }> = [];

    if (notifPrefs.approvals && isManager && pendingApplicationsCount > 0) {
      items.push({
        id: 'pending-apps',
        kind: 'approval',
        title: `${toBanglaDigits(pendingApplicationsCount)}টি নতুন সদস্য আবেদন অপেক্ষমাণ`,
        subtitle: 'যাচাই ও অনুমোদনের জন্য ক্লিক করুন',
        to: '/applications',
        unread: true,
      });
    }
    if (notifPrefs.approvals && isPresident && pendingCount > 0) {
      items.push({
        id: 'pending-join',
        kind: 'approval',
        title: `${toBanglaDigits(pendingCount)}টি অ্যাকাউন্ট প্রবেশ অনুরোধ অপেক্ষমাণ`,
        subtitle: 'অনুমোদন প্যানেলে দেখুন',
        to: '/approvals',
        unread: true,
      });
    }

    mergedClubNotifs.slice(0, 20).forEach((n) => {
      items.push({
        id: `cn_${n.id}`,
        kind: 'club_notif',
        notifDoc: n,
        title: n.title,
        subtitle: n.body || n.createdByName,
        to: n.linkTo || '/notifications',
        unread: Boolean(uid && !n.readByUids?.includes(uid)),
      });
    });

    if (notifPrefs.notices) {
      notices.slice(0, 12).forEach((n) => {
        items.push({
          id: `n_${n.id}`,
          kind: 'notice',
          title: n.title,
          subtitle: n.body.slice(0, 90),
          to: `/notices/${n.id}`,
          unread: !readNoticeIds.has(n.id),
          shareText: `${n.title}\n\n${n.body}`,
        });
      });
    }
    if (notifPrefs.meetings) {
      meetings.slice(0, 6).forEach((m) => {
        items.push({
          id: `m_${m.id}`,
          kind: 'meeting',
          title: `সভা: ${m.title}`,
          subtitle: `স্থান: ${m.place}`,
          to: `/meetings/${m.id}`,
          unread: false,
          shareText: `সভা: ${m.title}\nস্থান: ${m.place}`,
        });
      });
    }
    return items;
  }, [
    notifPrefs,
    isPresident,
    isManager,
    pendingApplicationsCount,
    pendingCount,
    mergedClubNotifs,
    notices,
    meetings,
    readNoticeIds,
    uid,
  ]);

  const markNotifDocRead = async (n: ClubNotificationDoc) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!uid || n.readByUids?.includes(uid)) return;
    await updateDoc(doc(db, 'clubNotifications', n.id), {
      readByUids: arrayUnion(uid),
    }).catch(() => {});
  };

  const handleMarkAllRead = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    const unreadNotices = notices.filter((n) => !readNoticeIds.has(n.id));
    await Promise.all([
      ...unreadNotices.map((n) => markNoticeRead(n)),
      ...unreadClubNotifs.map((n) => markNotifDocRead(n)),
    ]);
    onToast('success', 'সব বিজ্ঞপ্তি ও নোটিশ পঠিত হিসেবে চিহ্নিত হয়েছে।');
  };

  const handleBloodBroadcast = (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!hospital.trim() || !contactMobile.trim()) {
      onToast('error', 'হাসপাতালের নাম ও যোগাযোগের মোবাইল নম্বর লিখুন।');
      return;
    }
    const text = buildBloodNeedBroadcastText({
      clubName: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
      bloodGroup,
      patientInfo: patientInfo.trim() || 'জরুরি রোগী',
      hospital: hospital.trim(),
      contactMobile: contactMobile.trim(),
      neededTime: neededTime.trim(),
    });
    if (firebaseUser && profile) {
      void logClubAudit({
        action: 'blood_broadcast_shared',
        category: 'notification',
        summary: `জরুরি রক্তের ডাক (${bloodGroup}) — ${hospital.trim()} (${toBanglaDigits(matchingDonors.length)} জন দাতা মিলেছে)`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'সদস্য',
        actorRole: profile.role || '',
      });
    }
    window.open(buildWhatsAppShareUrl(text), '_blank', 'noopener,noreferrer');
    onToast('success', `WhatsApp বার্তা প্রস্তুত হয়েছে (${toBanglaDigits(matchingDonors.length)} জন ${bloodGroup} দাতা)।`);
  };

  const effectiveUnreadNotices = notifPrefs.notices ? unreadNoticeCount : 0;
  const totalUnread = effectiveUnreadNotices + unreadClubNotifs.length;
  const pendingApprovalCount =
    (notifPrefs.approvals && isPresident ? pendingCount : 0) +
    (notifPrefs.approvals && isManager ? pendingApplicationsCount : 0);

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#10231C]/10 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-[#ECFDF5] px-2.5 py-1 text-xs font-bold tabular-nums text-[#065F46]">
            অপঠিত: {toBanglaDigits(totalUnread)}
          </span>
          {pendingApprovalCount > 0 && (
            <span className="inline-flex items-center rounded-md bg-[#F3F6F5] px-2.5 py-1 text-xs font-bold tabular-nums text-[#10231C]">
              অপেক্ষমাণ: {toBanglaDigits(pendingApprovalCount)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {totalUnread > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 text-xs font-bold text-white hover:bg-[#065F46]"
            >
              <CheckCheck className="h-4 w-4" />
              <span>সব পঠিত করুন</span>
            </button>
          )}
          <Link
            to="/settings"
            className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <Settings className="h-4 w-4" />
            <span>পছন্দ সেটিংস</span>
          </Link>
        </div>
      </div>

      {/* Urgent Blood Need Broadcast */}
      <section className="rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
              <Droplet className="h-4.5 w-4.5" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#10231C]">জরুরি রক্তের ডাক</h2>
              <span className="rounded-md bg-[#F3F6F5] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#47635A]">
                {bloodGroup} দাতা: {toBanglaDigits(matchingDonors.length)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleDonorAvailability}
            className={`tap-scale min-h-[36px] rounded-xl border px-3 text-xs font-bold ${
              donorAvailable
                ? 'border-[#059669]/30 bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#10231C]/12 bg-[#F3F6F5] text-[#47635A]'
            }`}
          >
            রক্তদানে: {donorAvailable ? 'প্রস্তুত ✓' : 'বিরতি'}
          </button>
        </div>

        <form onSubmit={handleBloodBroadcast} className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as MemberBloodGroup)}
              className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm font-bold text-[#10231C]"
            >
              {MEMBER_BLOOD_GROUPS.filter((b) => b.value !== 'unknown').map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={hospital}
              onChange={(e) => setHospital(e.target.value)}
              placeholder="হাসপাতাল / ঠিকানা *"
              className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm"
            />
            <input
              type="text"
              value={patientInfo}
              onChange={(e) => setPatientInfo(e.target.value)}
              placeholder="রোগীর বিবরণ"
              className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm"
            />
            <input
              type="tel"
              value={contactMobile}
              onChange={(e) => setContactMobile(e.target.value)}
              placeholder="যোগাযোগের মোবাইল *"
              className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm"
            />
            <input
              type="text"
              value={neededTime}
              onChange={(e) => setNeededTime(e.target.value)}
              placeholder="কখন লাগবে"
              className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-sm sm:col-span-2"
            />
          </div>
          <div className="flex justify-start">
            <button
              type="submit"
              className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp-এ জরুরি ডাক পাঠান</span>
            </button>
          </div>
        </form>
      </section>

      {/* Unified Inbox Feed */}
      <section className="rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#10231C]">সব বিজ্ঞপ্তি ও রিমাইন্ডার</h2>
        {feedItems.length === 0 ? (
          <p className="text-sm text-[#47635A]">কোনো নতুন বিজ্ঞপ্তি নেই।</p>
        ) : (
          <div className="divide-y divide-[#10231C]/8">
            {feedItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <Link
                  to={item.to}
                  onClick={() => {
                    if (item.notifDoc) void markNotifDocRead(item.notifDoc);
                  }}
                  className="flex min-w-0 flex-1 items-start gap-3"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#065F46]">
                    {item.kind === 'approval' ? (
                      <ShieldAlert className="h-5 w-5" />
                    ) : item.kind === 'meeting' ? (
                      <CalendarClock className="h-5 w-5" />
                    ) : item.notifDoc?.type === 'volunteer' ? (
                      <HandHelping className="h-5 w-5" />
                    ) : item.notifDoc?.type === 'task' ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Megaphone className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C]">
                      {item.unread && (
                        <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#059669]" />
                      )}
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-[#47635A]">{item.subtitle}</p>
                  </div>
                </Link>
                {item.notifDoc && item.unread && (
                  <button
                    type="button"
                    onClick={() => void markNotifDocRead(item.notifDoc!)}
                    className="min-h-[36px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#065F46]"
                  >
                    পঠিত
                  </button>
                )}
                {item.shareText && (
                  <a
                    href={buildWhatsAppShareUrl(item.shareText)}
                    target="_blank"
                    rel="noreferrer"
                    className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
