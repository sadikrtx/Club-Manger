import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  MapPin,
  MessageSquareText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { MeetingFormSheet } from '../components/MeetingFormSheet';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import { useMembers } from '../context/MembersContext';
import { db } from '../lib/firebase';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useSms } from '../context/SmsContext';
import { SmsRecipientGroup, SmsTemplateKey } from '../types/sms';
import {
  formatDateShortBnEn,
  formatMeetingDateTimeBnEn,
  formatTimestampBnEn,
  getDefaultFutureDateTime,
  getMeetingPhase,
  isDecisionOverdue,
  isMeetingStarted,
} from '../lib/datetime';
import { getSaveErrorMessage } from '../lib/errors';
import { toBanglaDigits } from '../lib/format';
import { ClubRole, MemberStatus } from '../types/club';
import {
  AttendanceStatus,
  AUDIENCE_LABEL,
  AudienceScope,
  DecisionStatus,
  MEETING_PHASE_META,
  MeetingStatus,
  NOTICE_FIELD_LIMITS,
  RsvpChoice,
  type MeetingAttendanceRecord,
  type MeetingDecisionRecord,
  type MeetingRecord,
} from '../types/noticeMeeting';
import { BanglaDateInput } from '../components/BanglaDateInput';

interface MeetingDetailPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function MeetingDetailPage({ onToast }: MeetingDetailPageProps) {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();
  const { firebaseUser, profile } = useAuth();
  const { activeClubId } = usePlatform();
  const { members } = useMembers();
  const {
    meetings,
    rsvpsByMeeting,
    attendanceByMeeting,
    decisions,
    loading,
    canManage,
    isPresident,
    submitRsvp,
    getMyRsvp,
    saveMeetingMinutes,
    cancelMeeting,
    setAttendanceStatus,
    markAllPresent,
    createDecision,
    markDecisionDone,
    reopenDecision,
    canCompleteDecision,
  } = useNoticeMeeting();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const { applyQuickSend } = useSms();

  const [editOpen, setEditOpen] = useState(false);
  const [cancelSheetOpen, setCancelSheetOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [attSearch, setAttSearch] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  const [decisionOpen, setDecisionOpen] = useState(false);
  const [decisionText, setDecisionText] = useState('');
  const [decisionMemberId, setDecisionMemberId] = useState('');
  const [decisionDeadline, setDecisionDeadline] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const [autoCreateTask, setAutoCreateTask] = useState(true);
  const [convertingDecisionId, setConvertingDecisionId] = useState<string | null>(null);
  const [decisionSearch, setDecisionSearch] = useState('');

  const [minutesDraft, setMinutesDraft] = useState('');
  const [minutesStatusDraft, setMinutesStatusDraft] = useState<'draft' | 'finalized'>('draft');
  const [minutesBusy, setMinutesBusy] = useState(false);
  const [discussionInput, setDiscussionInput] = useState('');
  const [demoSaveRealOpen, setDemoSaveRealOpen] = useState(false);

  const isDemoMode = meetingId === 'demo';
  const defaultDemoDt = useMemo(() => getDefaultFutureDateTime(16), []);
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === MemberStatus.ACTIVE),
    [members],
  );

  const demoRoster = useMemo(() => {
    if (activeMembers.length > 0) return activeMembers.slice(0, 6);
    return [
      { id: 'demo-1', name: 'মোঃ রাশেদুল ইসলাম', memberNumber: 'সদস্য-০০১', mobile: '01700000001' },
      { id: 'demo-2', name: 'তানভীর আহমেদ', memberNumber: 'সদস্য-০০২', mobile: '01700000002' },
      { id: 'demo-3', name: 'সাব্বির হোসেন', memberNumber: 'সদস্য-০০৩', mobile: '01700000003' },
      { id: 'demo-4', name: 'নুসরাত জাহান', memberNumber: 'সদস্য-০০৪', mobile: '01700000004' },
    ];
  }, [activeMembers]);

  const [demoRsvp, setDemoRsvp] = useState<RsvpChoice | null>(RsvpChoice.YES);
  const [demoAttMap, setDemoAttMap] = useState<Record<string, MeetingAttendanceRecord>>(() => ({
    'demo-1': {
      id: 'demo_demo-1',
      meetingId: 'demo',
      memberId: 'demo-1',
      memberName: 'মোঃ রাশেদুল ইসলাম',
      memberNumber: 'সদস্য-০০১',
      status: AttendanceStatus.PRESENT,
      markedBy: 'demo',
    },
    'demo-2': {
      id: 'demo_demo-2',
      meetingId: 'demo',
      memberId: 'demo-2',
      memberName: 'তানভীর আহমেদ',
      memberNumber: 'সদস্য-০০২',
      status: AttendanceStatus.PRESENT,
      markedBy: 'demo',
    },
    'demo-3': {
      id: 'demo_demo-3',
      meetingId: 'demo',
      memberId: 'demo-3',
      memberName: 'সাব্বির হোসেন',
      memberNumber: 'সদস্য-০০৩',
      status: AttendanceStatus.PRESENT,
      markedBy: 'demo',
    },
    'demo-4': {
      id: 'demo_demo-4',
      meetingId: 'demo',
      memberId: 'demo-4',
      memberName: 'নুসরাত জাহান',
      memberNumber: 'সদস্য-০০৪',
      status: AttendanceStatus.ABSENT,
      markedBy: 'demo',
    },
  }));
  const [demoMinutesText, setDemoMinutesText] = useState<string>(
    'আলোচনার সারসংক্ষেপ:\n• চলতি মাসের বকেয়া চাঁদা সংগ্রহ জোরদার করার সিদ্ধান্ত নেওয়া হয়।\n• আসন্ন ক্রীড়া প্রতিযোগিতার জন্য মাঠ ও সরঞ্জাম প্রস্তুতির দায়িত্ব বণ্টন করা হয়।\n\nগৃহীত সিদ্ধান্তসমূহ:\n১. বকেয়া সদস্যদের তালিকা প্রস্তুত ও রিমাইন্ডার পাঠানো।\n২. ক্রীড়া সরঞ্জাম যাচাই ও রক্ষণাবেক্ষণ।',
  );
  const [demoMinutesStatus, setDemoMinutesStatus] = useState<'draft' | 'finalized'>('draft');
  const [demoDecisions, setDemoDecisions] = useState<MeetingDecisionRecord[]>(() => [
    {
      id: 'demo-dec-1',
      meetingId: 'demo',
      meetingTitle: 'নমুনা: মাসিক কার্যনির্বাহী সভা ও কার্যবিবরণী',
      text: 'চলতি মাসের বকেয়া চাঁদা রিমাইন্ডার পাঠানো ও হিসাব হালনাগাদ করা',
      responsibleMemberId: 'demo-2',
      responsibleMemberName: 'তানভীর আহমেদ',
      responsibleEmailLower: '',
      deadline: defaultDemoDt.date,
      status: DecisionStatus.PENDING,
      audience: AudienceScope.COMMITTEE,
      createdBy: 'demo',
      completedBy: '',
      completedByName: '',
    },
    {
      id: 'demo-dec-2',
      meetingId: 'demo',
      meetingTitle: 'নমুনা: মাসিক কার্যনির্বাহী সভা ও কার্যবিবরণী',
      text: 'আগামী টুর্নামেন্টের জন্য ক্রীড়া সরঞ্জাম তালিকা তৈরি করা',
      responsibleMemberId: 'demo-3',
      responsibleMemberName: 'সাব্বির হোসেন',
      responsibleEmailLower: '',
      deadline: defaultDemoDt.date,
      status: DecisionStatus.DONE,
      audience: AudienceScope.COMMITTEE,
      createdBy: 'demo',
      completedBy: 'demo',
      completedByName: 'মোঃ রাশেদুল ইসলাম',
    },
  ]);

  useEffect(() => {
    if (!isDemoMode || activeMembers.length === 0) return;
    setDemoAttMap((prev) => {
      const hasRealIds = activeMembers.slice(0, 6).some((m) => Boolean(prev[m.id]));
      if (hasRealIds) return prev;
      const seeded: Record<string, MeetingAttendanceRecord> = {};
      activeMembers.slice(0, 6).forEach((m, idx) => {
        seeded[m.id] = {
          id: `demo_${m.id}`,
          meetingId: 'demo',
          memberId: m.id,
          memberName: m.name,
          memberNumber: m.memberNumber,
          status: idx < 4 ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT,
          markedBy: 'demo',
        };
      });
      return seeded;
    });
  }, [isDemoMode, activeMembers]);

  const demoMeeting: MeetingRecord = useMemo(
    () => ({
      id: 'demo',
      title: 'নমুনা: মাসিক কার্যনির্বাহী সভা ও কার্যবিবরণী',
      dateTime: defaultDemoDt.dateTime,
      date: defaultDemoDt.date,
      place: 'ক্লাব কার্যালয়',
      agenda:
        '১. বিগত সভার কার্যবিবরণী পাঠ ও অনুমোদন\n২. মাসিক চাঁদা ও তহবিল পর্যালোচনা\n৩. আসন্ন ক্রীড়া ও সামাজিক কর্মসূচির দায়িত্ব বণ্টন',
      audience: AudienceScope.ALL,
      status: MeetingStatus.ACTIVE,
      cancelReason: '',
      linkedNoticeId: '',
      authorUid: firebaseUser?.uid || 'demo',
      authorName: profile?.name || 'ক্লাব সভাপতি',
      authorRole: (profile?.role as ClubRole) || ClubRole.PRESIDENT,
      minutesText: demoMinutesText,
      minutesStatus: demoMinutesStatus,
      minutesUpdatedByName: profile?.name || 'সাধারণ সম্পাদক',
    }),
    [defaultDemoDt, firebaseUser?.uid, profile?.name, profile?.role, demoMinutesText, demoMinutesStatus],
  );

  const meeting = useMemo(() => {
    if (isDemoMode) return demoMeeting;
    return meetings.find((m) => m.id === meetingId) || null;
  }, [isDemoMode, demoMeeting, meetings, meetingId]);

  useEffect(() => {
    if (!meeting) return;
    setMinutesDraft(meeting.minutesText || '');
    setMinutesStatusDraft(meeting.minutesStatus === 'finalized' ? 'finalized' : 'draft');
  }, [meeting?.id, meeting?.minutesText, meeting?.minutesStatus]);

  const effectiveMembers = isDemoMode ? demoRoster : activeMembers;
  const effectiveCanEdit = isDemoMode || canManage;

  const filteredAttMembers = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    if (!q) return effectiveMembers;
    return effectiveMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        m.mobile.includes(q),
    );
  }, [effectiveMembers, attSearch]);

  const meetingDecisions = useMemo(() => {
    if (isDemoMode) return demoDecisions;
    return decisions
      .filter((d) => d.meetingId === meetingId)
      .sort((a, b) => {
        const am = a.createdAt?.toMillis?.() ?? 0;
        const bm = b.createdAt?.toMillis?.() ?? 0;
        return am - bm;
      });
  }, [isDemoMode, demoDecisions, decisions, meetingId]);

  const filteredDecisions = useMemo(() => {
    const q = decisionSearch.trim().toLowerCase();
    if (!q) return meetingDecisions;
    return meetingDecisions.filter(
      (d) =>
        d.text.toLowerCase().includes(q) ||
        (d.responsibleMemberName || '').toLowerCase().includes(q),
    );
  }, [meetingDecisions, decisionSearch]);

  if (!isDemoMode && loading && !meeting) {
    return <SkeletonCards count={4} />;
  }

  if (!meeting) {
    return (
      <div className="space-y-4">
        <Link
          to="/notices"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>নোটিশ ও সভায় ফিরুন</span>
        </Link>

        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CalendarClock className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-[#10231C]">সভা পাওয়া যায়নি</h1>
          <p className="mt-1 text-sm text-[#47635A]">
            সভাটি হয়তো খুঁজে পাওয়া যায়নি অথবা আপনার দেখার অনুমতি নেই।
          </p>
        </div>
      </div>
    );
  }

  const phase = getMeetingPhase(meeting);
  const phaseMeta = MEETING_PHASE_META[phase];
  const started = isDemoMode ? false : isMeetingStarted(meeting);
  const isCancelled = phase === 'cancelled';
  const rsvpLocked = started || isCancelled;
  const canEditThisMeeting =
    !isDemoMode && canManage && (isPresident || meeting.authorUid === firebaseUser?.uid);

  const rsvps = isDemoMode ? [] : rsvpsByMeeting[meeting.id] || [];
  const yesList = isDemoMode
    ? [
        ...(demoRsvp === RsvpChoice.YES
          ? [{ id: 'demo-me', userName: profile?.name || 'আপনি', response: RsvpChoice.YES }]
          : []),
        { id: 'demo-r2', userName: 'তানভীর আহমেদ', response: RsvpChoice.YES },
      ]
    : rsvps.filter((r) => r.response === RsvpChoice.YES);
  const noList = isDemoMode
    ? demoRsvp === RsvpChoice.NO
      ? [{ id: 'demo-me', userName: profile?.name || 'আপনি', response: RsvpChoice.NO }]
      : []
    : rsvps.filter((r) => r.response === RsvpChoice.NO);
  const myRsvp = isDemoMode ? demoRsvp : getMyRsvp(meeting.id);

  const attMap = isDemoMode ? demoAttMap : attendanceByMeeting[meeting.id] || {};
  const attValues = Object.values(attMap);
  const presentAttendees = attValues.filter((a) => a.status === AttendanceStatus.PRESENT);
  const presentCount = presentAttendees.length;
  const absentCount = attValues.filter((a) => a.status === AttendanceStatus.ABSENT).length;
  const markedTotal = presentCount + absentCount;

  const handleRsvp = async (choice: RsvpChoice) => {
    if (rsvpLocked || rsvpBusy) return;
    if (isDemoMode) {
      setDemoRsvp(choice);
      onToast(
        'success',
        choice === RsvpChoice.YES
          ? 'নমুনা মতামত: আসব।'
          : 'নমুনা মতামত: আসতে পারব না।',
      );
      return;
    }
    setRsvpBusy(true);
    try {
      await submitRsvp(meeting, choice);
      onToast(
        'success',
        choice === RsvpChoice.YES
          ? 'আপনার মতামত সংরক্ষিত: আসব।'
          : 'আপনার মতামত সংরক্ষিত: আসতে পারব না।',
      );
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setRsvpBusy(false);
    }
  };

  const handleToggleAttendance = async (
    member: (typeof effectiveMembers)[number],
    nextStatus: AttendanceStatus,
  ) => {
    if (!effectiveCanEdit || busyMemberId === member.id) return;
    if (isDemoMode) {
      setDemoAttMap((prev) => ({
        ...prev,
        [member.id]: {
          id: `demo_${member.id}`,
          meetingId: 'demo',
          memberId: member.id,
          memberName: member.name,
          memberNumber: member.memberNumber,
          status: nextStatus,
          markedBy: 'demo',
        },
      }));
      return;
    }
    setBusyMemberId(member.id);
    try {
      await setAttendanceStatus(meeting, member as (typeof activeMembers)[number], nextStatus);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleBulkAllPresent = async () => {
    if (!effectiveCanEdit || bulkBusy || effectiveMembers.length === 0) return;
    if (isDemoMode) {
      const next: Record<string, MeetingAttendanceRecord> = {};
      effectiveMembers.forEach((m) => {
        next[m.id] = {
          id: `demo_${m.id}`,
          meetingId: 'demo',
          memberId: m.id,
          memberName: m.name,
          memberNumber: m.memberNumber,
          status: AttendanceStatus.PRESENT,
          markedBy: 'demo',
        };
      });
      setDemoAttMap(next);
      onToast('success', `${toBanglaDigits(effectiveMembers.length)} জন সদস্যকে উপস্থিত হিসেবে দেখানো হয়েছে।`);
      return;
    }
    setBulkBusy(true);
    try {
      await markAllPresent(meeting, activeMembers);
      onToast('success', `${toBanglaDigits(activeMembers.length)} জন সক্রিয় সদস্যকে উপস্থিত হিসেবে সংরক্ষণ করা হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBuildMinutesTemplate = () => {
    const presentNames = attValues
      .filter((a) => a.status === AttendanceStatus.PRESENT)
      .map((a) => a.memberName);
    const decisionsBlock =
      meetingDecisions.length > 0
        ? meetingDecisions
            .map(
              (d, idx) =>
                `${toBanglaDigits(idx + 1)}. ${d.text}${d.responsibleMemberName ? ` (দায়িত্ব: ${d.responsibleMemberName})` : ''}${d.deadline ? ` — শেষ তারিখ: ${formatDateShortBnEn(d.deadline)}` : ''}`,
            )
            .join('\n')
        : '১. [এখানে গৃহীত সিদ্ধান্ত লিখুন]';

    const generated = [
      `সভার নাম: ${meeting.title}`,
      `তারিখ ও সময়: ${formatMeetingDateTimeBnEn(meeting.dateTime)}`,
      `স্থান: ${meeting.place}`,
      `উপস্থিতি: ${toBanglaDigits(presentNames.length)} জন${presentNames.length > 0 ? ` (${presentNames.join(', ')})` : ''}`,
      '',
      'আলোচ্যসূচি ও আলোচনার সারসংক্ষেপ:',
      meeting.agenda ? meeting.agenda : '- [মূল আলোচনার সারসংক্ষেপ লিখুন]',
      '',
      'গৃহীত সিদ্ধান্তসমূহ:',
      decisionsBlock,
      '',
      'সমাপনী: সভাপতির ধন্যবাদ জ্ঞাপনের মাধ্যমে সভার সমাপ্তি ঘোষণা করা হয়।',
    ].join('\n');
    setMinutesDraft(generated.slice(0, NOTICE_FIELD_LIMITS.MINUTES_MAX));
    onToast('success', 'উপস্থিতি ও এজেন্ডা থেকে কার্যবিবরণীর খসড়া বসানো হয়েছে।');
  };

  const handleAppendDiscussionPoint = () => {
    const clean = discussionInput.trim();
    if (!clean) return;
    setMinutesDraft((prev) => {
      const base = prev.trim();
      const entry = `• ${clean}`;
      if (!base) {
        return `আলোচনার সারসংক্ষেপ:\n${entry}`;
      }
      return `${base}\n${entry}`.slice(0, NOTICE_FIELD_LIMITS.MINUTES_MAX);
    });
    setDiscussionInput('');
  };

  const handleSaveMinutes = async () => {
    if (!effectiveCanEdit || minutesBusy) return;
    if (isDemoMode) {
      setDemoMinutesText(minutesDraft);
      setDemoMinutesStatus(minutesStatusDraft);
      onToast(
        'success',
        minutesStatusDraft === 'finalized'
          ? 'নমুনা কার্যবিবরণী (চূড়ান্ত) প্রিভিউ আপডেট হয়েছে।'
          : 'নমুনা কার্যবিবরণীর খসড়া প্রিভিউ আপডেট হয়েছে।',
      );
      return;
    }
    setMinutesBusy(true);
    try {
      await saveMeetingMinutes(meeting, minutesDraft, minutesStatusDraft);
      onToast(
        'success',
        minutesStatusDraft === 'finalized'
          ? 'চূড়ান্ত কার্যবিবরণী সংরক্ষিত হয়েছে।'
          : 'কার্যবিবরণীর খসড়া সংরক্ষিত হয়েছে।',
      );
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setMinutesBusy(false);
    }
  };

  const handleCopyMinutes = async () => {
    const content = (minutesDraft || meeting.minutesText || '').trim();
    if (!content) {
      onToast('error', 'কপি করার মতো কোনো কার্যবিবরণী এখনো লেখা হয়নি।');
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      onToast('success', 'কার্যবিবরণী কপি করা হয়েছে।');
    } catch {
      onToast('error', 'কপি করা যায়নি।');
    }
  };

  const handleCancelMeeting = async () => {
    if (!cancelReason.trim()) {
      onToast('error', 'সভা বাতিলের কারণ লিখুন।');
      return;
    }
    setCancelBusy(true);
    try {
      await cancelMeeting(meeting, cancelReason);
      setCancelSheetOpen(false);
      setCancelReason('');
      onToast('success', 'সভাটি বাতিল করা হয়েছে এবং নোটিশ আপডেট হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setCancelBusy(false);
    }
  };

  const handleAddDecision = async () => {
    const cleanText = decisionText.trim();
    if (!cleanText) {
      setDecisionError('সিদ্ধান্তের লেখা দিন।');
      return;
    }
    const responsible =
      effectiveMembers.find((m) => m.id === decisionMemberId) || null;
    if (isDemoMode) {
      const nextItem: MeetingDecisionRecord = {
        id: `demo-dec-${Date.now()}`,
        meetingId: 'demo',
        meetingTitle: meeting.title,
        text: cleanText,
        responsibleMemberId: responsible?.id || '',
        responsibleMemberName: responsible?.name || '',
        responsibleEmailLower: '',
        deadline: decisionDeadline || '',
        status: DecisionStatus.PENDING,
        audience: meeting.audience,
        createdBy: 'demo',
        completedBy: '',
        completedByName: '',
      };
      setDemoDecisions((prev) => [...prev, nextItem]);
      setDecisionText('');
      setDecisionMemberId('');
      setDecisionDeadline('');
      setDecisionOpen(false);
      onToast(
        'success',
        autoCreateTask
          ? 'নমুনা সিদ্ধান্ত ও স্বয়ংক্রিয় টাস্ক যুক্ত হয়েছে (প্রিভিউ মোড)।'
          : 'নমুনা সিদ্ধান্ত যুক্ত হয়েছে।',
      );
      return;
    }
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    setDecisionBusy(true);
    setDecisionError('');
    try {
      await createDecision({
        meeting,
        text: cleanText,
        responsibleMember: responsible as (typeof activeMembers)[number] | null,
        deadline: decisionDeadline,
      });
      if (autoCreateTask && activeClubId && firebaseUser) {
        const taskRef = doc(collection(db, 'clubTasks'));
        await setDoc(taskRef, {
          id: taskRef.id,
          clubId: activeClubId,
          title: cleanText.slice(0, 160),
          description: `সভা "${meeting.title}"-এর কার্যবিবরণী থেকে স্বয়ংক্রিয়ভাবে তৈরি।`,
          assigneeMemberId: responsible?.id || '',
          assigneeUid: '',
          assigneeName: responsible?.name || '',
          dueDate: decisionDeadline || '',
          priority: 'medium',
          status: 'todo',
          reminderSentAt: null,
          createdBy: firebaseUser.uid,
          createdByName: (profile?.name || 'কমিটি').slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setDecisionText('');
      setDecisionMemberId('');
      setDecisionDeadline('');
      setDecisionOpen(false);
      onToast(
        'success',
        autoCreateTask
          ? 'সিদ্ধান্ত ও স্বয়ংক্রিয় কাজ (Tasks) যুক্ত করা হয়েছে।'
          : 'নতুন সিদ্ধান্ত যুক্ত করা হয়েছে।',
      );
    } catch (err) {
      setDecisionError(getSaveErrorMessage(err));
    } finally {
      setDecisionBusy(false);
    }
  };

  const handleConvertDecisionToTask = async (d: (typeof meetingDecisions)[number]) => {
    if (isDemoMode) {
      onToast('success', 'নমুনা সিদ্ধান্তটি “কাজ ও দায়িত্ব” টাস্ক হিসেবে চিহ্নিত হয়েছে।');
      return;
    }
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!activeClubId || !firebaseUser || convertingDecisionId) return;
    setConvertingDecisionId(d.id);
    try {
      const taskRef = doc(collection(db, 'clubTasks'));
      await setDoc(taskRef, {
        id: taskRef.id,
        clubId: activeClubId,
        title: d.text.slice(0, 160),
        description: `সভা "${meeting.title}"-এর সিদ্ধান্ত থেকে তৈরি।`,
        assigneeMemberId: d.responsibleMemberId || '',
        assigneeUid: '',
        assigneeName: d.responsibleMemberName || '',
        dueDate: d.deadline || '',
        priority: 'medium',
        status: 'todo',
        reminderSentAt: null,
        createdBy: firebaseUser.uid,
        createdByName: (profile?.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'সিদ্ধান্তটি “কাজ ও দায়িত্ব” তালিকায় যোগ হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setConvertingDecisionId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <Link
          to="/notices?segment=meetings"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/80 px-4 text-sm font-semibold text-[#10231C] shadow-sm hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>সভা ও কার্যবিবরণী</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {!isDemoMode && (
            <Link
              to={`/attendance?type=meeting&meetingId=${meeting.id}`}
              className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#047857]"
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>QR হাজিরা</span>
            </Link>
          )}
          {meeting.linkedNoticeId && (
            <Link
              to={`/notices/${meeting.linkedNoticeId}`}
              className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 text-sm font-bold text-amber-900 hover:bg-amber-100"
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span>সংযুক্ত নোটিশ</span>
            </Link>
          )}
        </div>
      </div>

      {isDemoMode && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-emerald-300 bg-[#ECFDF5] px-4 py-3.5 text-xs text-[#065F46]">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <span className="shrink-0 rounded-lg bg-[#059669] px-2 py-0.5 text-[11px] font-bold text-white">
              নমুনা
            </span>
            <p className="leading-relaxed font-semibold">
              এটি কার্যবিবরণী (Minutes) এডিটরের লাইভ প্রিভিউ — উপস্থিত সদস্য, আলোচনা, সিদ্ধান্ত → অটো টাস্ক ও প্রিন্ট/PDF পরীক্ষা করুন। আসল ডেটা অপরিবর্তিত থাকবে।
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setDemoSaveRealOpen(true)}
              className="tap-scale inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>আসল সভা হিসেবে তৈরি করুন</span>
            </button>
          )}
        </div>
      )}

      {/* Hero Card with Solid Violet-to-Indigo Header */}
      <section className="glass-surface overflow-hidden rounded-[24px]">
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-600 px-5 py-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold tabular-nums">
              <CalendarClock className="h-4 w-4 shrink-0" />
              <span>{formatMeetingDateTimeBnEn(meeting.dateTime)}</span>
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${phaseMeta.badgeBg} ${phaseMeta.badgeText}`}
            >
              {phaseMeta.label}
            </span>
          </div>

          <h1 className="mt-3 break-words text-2xl font-bold leading-snug">
            {meeting.title}
          </h1>

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-100">
            <span className="rounded-full bg-white/18 px-2.5 py-0.5 text-white">
              {AUDIENCE_LABEL[meeting.audience]}
            </span>
            <span>আহ্বায়ক: {meeting.authorName}</span>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-start gap-2.5 text-sm text-[#10231C]">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#47635A]">স্থান</p>
              <p className="font-bold break-words">{meeting.place}</p>
            </div>
          </div>

          {isCancelled && meeting.cancelReason && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
              <Ban className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">সভাটি বাতিল করা হয়েছে</p>
                <p className="mt-0.5">কারণ: {meeting.cancelReason}</p>
              </div>
            </div>
          )}

          {meeting.agenda && (
            <div className="rounded-2xl border border-[#10231C]/8 bg-white/75 p-4">
              <h2 className="text-xs font-bold text-[#47635A]">আলোচ্য বিষয় (এজেন্ডা)</h2>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#10231C]">
                {meeting.agenda}
              </p>
            </div>
          )}

          {canManage && !isCancelled && (
            <div className="flex flex-wrap gap-2.5 border-t border-[#10231C]/10 pt-4">
              <button
                type="button"
                onClick={() => {
                  applyQuickSend({
                    group:
                      meeting.audience === AudienceScope.COMMITTEE
                        ? SmsRecipientGroup.COMMITTEE
                        : SmsRecipientGroup.ALL_MEMBERS,
                    templateKey: SmsTemplateKey.MEETING_NOTICE,
                    message: `সভা: ${meeting.title}। সময়: ${formatMeetingDateTimeBnEn(meeting.dateTime)}। স্থান: ${meeting.place}। সবার উপস্থিতি কাম্য।`,
                    contextLabel: `সভা: ${meeting.title}`,
                  });
                  navigate('/sms');
                }}
                className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <MessageSquareText className="h-4 w-4" />
                <span>সদস্যদের SMS করুন</span>
              </button>
              {canEditThisMeeting && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>সম্পাদনা</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelSheetOpen(true)}
                    className="tap-scale inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Ban className="h-4 w-4" />
                    <span>সভা বাতিল করুন</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* RSVP Section */}
      <section className="list-card rounded-[22px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">উপস্থিতির মতামত (RSVP)</h2>
              <p className="text-xs text-[#47635A]">
                {rsvpLocked
                  ? isCancelled
                    ? 'সভাটি বাতিল হওয়ায় মতামত বন্ধ আছে।'
                    : 'সভা শুরু হওয়ায় মতামত আর পরিবর্তন করা যাবে না।'
                  : 'সভা শুরু হওয়ার আগ পর্যন্ত আপনার মতামত বদলাতে পারবেন।'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={rsvpLocked || rsvpBusy}
            onClick={() => void handleRsvp(RsvpChoice.YES)}
            className={`tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-bold transition-colors disabled:opacity-60 ${
              myRsvp === RsvpChoice.YES
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>আসব</span>
          </button>

          <button
            type="button"
            disabled={rsvpLocked || rsvpBusy}
            onClick={() => void handleRsvp(RsvpChoice.NO)}
            className={`tap-scale flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-bold transition-colors disabled:opacity-60 ${
              myRsvp === RsvpChoice.NO
                ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                : 'border-rose-200 bg-rose-50/70 text-rose-800 hover:bg-rose-100'
            }`}
          >
            <X className="h-4 w-4 shrink-0" />
            <span>আসতে পারব না</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
            <p className="text-xs font-bold tabular-nums text-emerald-800">
              আসব ({toBanglaDigits(yesList.length)} জন)
            </p>
            {yesList.length === 0 ? (
              <p className="mt-1.5 text-xs text-[#47635A]">এখনো কেউ জানাননি।</p>
            ) : (
              <p className="mt-1.5 text-xs leading-relaxed text-[#10231C]">
                {yesList.map((r) => r.userName).join(', ')}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-3.5">
            <p className="text-xs font-bold tabular-nums text-rose-800">
              আসতে পারব না ({toBanglaDigits(noList.length)} জন)
            </p>
            {noList.length === 0 ? (
              <p className="mt-1.5 text-xs text-[#47635A]">এখনো কেউ জানাননি।</p>
            ) : (
              <p className="mt-1.5 text-xs leading-relaxed text-[#10231C]">
                {noList.map((r) => r.userName).join(', ')}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Attendance Section */}
      <section className="list-card rounded-[22px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C]">হাজিরা</h2>
              <p className="text-xs text-[#47635A]">সভার উপস্থিতি ও অনুপস্থিতির হিসাব</p>
            </div>
          </div>

          {effectiveCanEdit && effectiveMembers.length > 0 && (
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAllPresent()}
              className="tap-scale no-print inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCheck className="h-4 w-4" />
              <span>{bulkBusy ? 'সংরক্ষণ…' : 'সবাই উপস্থিত'}</span>
            </button>
          )}
        </div>

        {/* Summary pills */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-center">
            <p className="text-[11px] font-semibold text-[#47635A]">মোট</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-[#10231C]">
              {toBanglaDigits(markedTotal)}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-2.5 py-2.5 text-center">
            <p className="text-[11px] font-semibold text-emerald-800">উপস্থিত</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-800">
              {toBanglaDigits(presentCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-rose-100 bg-rose-50 px-2.5 py-2.5 text-center">
            <p className="text-[11px] font-semibold text-rose-800">অনুপস্থিত</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-800">
              {toBanglaDigits(absentCount)}
            </p>
          </div>
        </div>

        {effectiveCanEdit ? (
          <div className="space-y-3 no-print">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={attSearch}
                onChange={(e) => setAttSearch(e.target.value)}
                placeholder="যেমন: সদস্যের নাম বা নম্বর খুঁজুন"
                className="w-full min-h-[46px] rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-3 text-sm text-[#10231C] focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {filteredAttMembers.length === 0 ? (
              <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
                কোনো সক্রিয় সদস্য পাওয়া যায়নি।
              </p>
            ) : (
              <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white/85">
                {filteredAttMembers.map((member) => {
                  const rec = attMap[member.id];
                  const isPresent = rec?.status === AttendanceStatus.PRESENT;
                  const isAbsent = rec?.status === AttendanceStatus.ABSENT;
                  const busy = busyMemberId === member.id;

                  return (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#10231C]">
                          {member.name}
                        </p>
                        <p className="text-xs tabular-nums text-[#47635A]">
                          {toBanglaDigits(member.memberNumber)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleToggleAttendance(member, AttendanceStatus.PRESENT)
                          }
                          className={`tap-scale inline-flex min-h-[42px] items-center gap-1 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-60 ${
                            isPresent
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>উপস্থিত</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleToggleAttendance(member, AttendanceStatus.ABSENT)
                          }
                          className={`tap-scale inline-flex min-h-[42px] items-center gap-1 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-60 ${
                            isAbsent
                              ? 'bg-rose-600 text-white shadow-sm'
                              : 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                          }`}
                        >
                          <UserX className="h-3.5 w-3.5" />
                          <span>অনুপস্থিত</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : markedTotal > 0 ? (
          <div className="space-y-2">
            {attValues.filter((a) => a.status === AttendanceStatus.PRESENT).length > 0 && (
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3 text-xs text-[#10231C]">
                <p className="font-bold text-emerald-800">উপস্থিত:</p>
                <p className="mt-1 leading-relaxed">
                  {attValues
                    .filter((a) => a.status === AttendanceStatus.PRESENT)
                    .map((a) => a.memberName)
                    .join(', ')}
                </p>
              </div>
            )}
            {attValues.filter((a) => a.status === AttendanceStatus.ABSENT).length > 0 && (
              <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-3 text-xs text-[#10231C]">
                <p className="font-bold text-rose-800">অনুপস্থিত:</p>
                <p className="mt-1 leading-relaxed">
                  {attValues
                    .filter((a) => a.status === AttendanceStatus.ABSENT)
                    .map((a) => a.memberName)
                    .join(', ')}
                </p>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
            এই সভার হাজিরা এখনো নেওয়া হয়নি।
          </p>
        )}
      </section>

      {/* Real Meeting Minutes (কার্যবিবরণী) Editor & Reader */}
      <section className="list-card rounded-[22px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46]">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#10231C]">সভার কার্যবিবরণী</h2>
                {meeting.minutesText?.trim() ? (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      meeting.minutesStatus === 'finalized'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {meeting.minutesStatus === 'finalized' ? 'চূড়ান্ত' : 'খসড়া'}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#47635A]">
                    এখনো লেখা হয়নি
                  </span>
                )}
              </div>
              <p className="text-xs text-[#47635A]">
                {meeting.minutesUpdatedByName
                  ? `সর্বশেষ সম্পাদনা: ${meeting.minutesUpdatedByName}${
                      meeting.minutesUpdatedAt
                        ? ` · ${formatTimestampBnEn(meeting.minutesUpdatedAt)}`
                        : ''
                    }`
                  : 'সভার পূর্ণাঙ্গ আলোচনা, উপস্থিতি ও গৃহীত সিদ্ধান্তের লিখিত নথি'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 no-print">
            <button
              type="button"
              onClick={() => void handleCopyMinutes()}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>কপি</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>প্রিন্ট / PDF</span>
            </button>
          </div>
        </div>

        {/* Attendees Present Summary inside Minutes */}
        <div className="rounded-2xl border border-emerald-200/80 bg-[#ECFDF5]/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#065F46] tabular-nums">
              উপস্থিত সদস্য ({toBanglaDigits(presentAttendees.length)} জন)
            </p>
            {effectiveCanEdit && (
              <button
                type="button"
                onClick={handleBuildMinutesTemplate}
                className="no-print tap-scale inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-bold text-[#065F46] shadow-xs"
              >
                <Sparkles className="h-3 w-3" />
                <span>উপস্থিতি ও এজেন্ডা থেকে বসান</span>
              </button>
            )}
          </div>
          {presentAttendees.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {presentAttendees.map((att) => (
                <span
                  key={att.id}
                  className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#10231C]"
                >
                  {att.memberName}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-[#47635A]">
              উপরের হাজিরা অংশ থেকে উপস্থিত সদস্য নির্বাচন করুন — এখানে স্বয়ংক্রিয়ভাবে যুক্ত হবে।
            </p>
          )}
        </div>

        {/* Print-ready Minutes Document View */}
        {(minutesDraft.trim() || meeting.minutesText?.trim()) && (
          <div className="hidden print-only rounded-2xl border border-slate-300 bg-white p-4">
            <p className="text-xs font-bold text-[#065F46]">আলোচনা ও পূর্ণাঙ্গ কার্যবিবরণী:</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#10231C]">
              {minutesDraft.trim() || meeting.minutesText}
            </p>
          </div>
        )}

        {effectiveCanEdit ? (
          <div className="space-y-3 no-print">
            {/* Quick Discussion (আলোচনা) Append Bar */}
            <div className="rounded-2xl border border-[#10231C]/10 bg-[#F8FAF9] p-3">
              <label className="mb-1.5 block text-xs font-bold text-[#10231C]">
                সভার মূল আলোচনা যোগ করুন (আলোচনা)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={discussionInput}
                  onChange={(e) => setDiscussionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAppendDiscussionPoint();
                    }
                  }}
                  placeholder="যেমন: আসন্ন টুর্নামেন্টের বাজেট ও ভেন্যু নির্ধারণ নিয়ে আলোচনা হয়"
                  className="min-h-[42px] flex-1 rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm text-[#10231C] focus:border-[#059669] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAppendDiscussionPoint}
                  className="tap-scale inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>আলোচনায় যোগ করুন</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#10231C]">পূর্ণাঙ্গ কার্যবিবরণী</span>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMinutesStatusDraft('draft')}
                  className={`min-h-[32px] rounded-lg px-3 text-xs font-bold ${
                    minutesStatusDraft === 'draft'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-[#47635A]'
                  }`}
                >
                  খসড়া
                </button>
                <button
                  type="button"
                  onClick={() => setMinutesStatusDraft('finalized')}
                  className={`min-h-[32px] rounded-lg px-3 text-xs font-bold ${
                    minutesStatusDraft === 'finalized'
                      ? 'bg-white text-[#065F46] shadow-xs'
                      : 'text-[#47635A]'
                  }`}
                >
                  চূড়ান্ত
                </button>
              </div>
            </div>

            <textarea
              value={minutesDraft}
              onChange={(e) => setMinutesDraft(e.target.value)}
              maxLength={NOTICE_FIELD_LIMITS.MINUTES_MAX}
              rows={8}
              placeholder="সভার বিস্তারিত কার্যবিবরণী লিখুন (উপস্থিতি, আলোচনা, প্রস্তাবনা, অনুমোদন ও সমাপনী)..."
              className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm leading-relaxed text-[#10231C] focus:border-[#059669] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium tabular-nums text-[#47635A]">
                অক্ষর: {toBanglaDigits(minutesDraft.length)} / {toBanglaDigits(NOTICE_FIELD_LIMITS.MINUTES_MAX)}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDecisionError('');
                    setDecisionOpen(true);
                  }}
                  className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                >
                  <ClipboardList className="h-4 w-4" />
                  <span>+ সিদ্ধান্ত ও অটো টাস্ক</span>
                </button>
                <button
                  type="button"
                  disabled={minutesBusy}
                  onClick={() => void handleSaveMinutes()}
                  className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#065F46] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{minutesBusy ? 'সংরক্ষণ হচ্ছে…' : 'কার্যবিবরণী সংরক্ষণ করুন'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : meeting.minutesText?.trim() ? (
          <div className="rounded-2xl border border-[#10231C]/8 bg-[#F8FAF9] p-4">
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[#10231C]">
              {meeting.minutesText}
            </p>
          </div>
        ) : (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
            কমিটি এখনো এই সভার কার্যবিবরণী প্রকাশ করেনি।
          </p>
        )}
      </section>

      {/* Decisions Section */}
      <section className="list-card rounded-[22px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#10231C] tabular-nums">
                সভার সিদ্ধান্ত ও দায়িত্ব ({toBanglaDigits(meetingDecisions.length)})
              </h2>
              <p className="text-xs text-[#47635A]">
                সিদ্ধান্ত → দায়িত্বপ্রাপ্ত সদস্য ও শেষ তারিখসহ সরাসরি কাজ তৈরি
              </p>
            </div>
          </div>

          {effectiveCanEdit && (
            <button
              type="button"
              onClick={() => {
                setDecisionError('');
                setDecisionOpen(true);
              }}
              className="tap-scale no-print inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white shadow-sm hover:bg-[#065F46]"
            >
              <Plus className="h-4 w-4" />
              <span>নতুন সিদ্ধান্ত</span>
            </button>
          )}
        </div>

        {meetingDecisions.length > 0 && (
          <div className="relative no-print">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={decisionSearch}
              onChange={(e) => setDecisionSearch(e.target.value)}
              placeholder="সিদ্ধান্ত বা দায়িত্বপ্রাপ্ত সদস্যের নাম খুঁজুন..."
              className="w-full min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white pl-9 pr-3 text-xs text-[#10231C] focus:border-[#059669] focus:outline-none sm:text-sm"
            />
          </div>
        )}

        {meetingDecisions.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
            এই সভার কোনো সিদ্ধান্ত এখনো যুক্ত করা হয়নি।
          </p>
        ) : filteredDecisions.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[#47635A]">
            এই খোঁজে কোনো সিদ্ধান্ত পাওয়া যায়নি।
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredDecisions.map((d) => {
              const done = d.status === DecisionStatus.DONE;
              const overdue = isDecisionOverdue(d);
              const canComplete = canCompleteDecision(d);

              return (
                <div
                  key={d.id}
                  className={`rounded-2xl border p-4 ${
                    overdue
                      ? 'border-amber-300 bg-amber-50/75'
                      : done
                        ? 'border-emerald-100 bg-emerald-50/50'
                        : 'border-[#10231C]/10 bg-white/85'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        done
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {done ? 'সম্পন্ন' : 'বাকি'}
                    </span>

                    {overdue && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
                        <AlertCircle className="h-3 w-3" />
                        <span>মেয়াদ পেরিয়েছে</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-2 whitespace-pre-wrap break-words text-sm font-semibold leading-relaxed text-[#10231C]">
                    {d.text}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#47635A]">
                    {d.responsibleMemberName && (
                      <span>
                        দায়িত্ব: <strong className="text-[#10231C]">{d.responsibleMemberName}</strong>
                      </span>
                    )}
                    {d.deadline && (
                      <span className="tabular-nums">
                        শেষ তারিখ: <strong className="text-[#10231C]">{formatDateShortBnEn(d.deadline)}</strong>
                      </span>
                    )}
                    {done && d.completedByName && (
                      <span className="text-emerald-800">
                        সম্পন্ন করেছেন: {d.completedByName}
                      </span>
                    )}
                  </div>

                  {(effectiveCanEdit || canComplete) && (
                    <div className="mt-3 flex flex-wrap gap-2 no-print">
                      {!done && (isDemoMode || canComplete) && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (isDemoMode) {
                              setDemoDecisions((prev) =>
                                prev.map((item) =>
                                  item.id === d.id
                                    ? {
                                        ...item,
                                        status: DecisionStatus.DONE,
                                        completedByName: profile?.name || 'আপনি',
                                      }
                                    : item,
                                ),
                              );
                              onToast('success', 'নমুনা সিদ্ধান্তটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
                              return;
                            }
                            try {
                              await markDecisionDone(d);
                              onToast('success', 'সিদ্ধান্তটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
                            } catch (err) {
                              onToast('error', getSaveErrorMessage(err));
                            }
                          }}
                          className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-4 w-4" />
                          <span>সম্পন্ন হিসেবে চিহ্নিত করুন</span>
                        </button>
                      )}
                      {!done && effectiveCanEdit && (
                        <button
                          type="button"
                          disabled={convertingDecisionId === d.id}
                          onClick={() => void handleConvertDecisionToTask(d)}
                          className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46] disabled:opacity-60"
                        >
                          <ClipboardList className="h-3.5 w-3.5" />
                          <span>কাজে রূপান্তর</span>
                        </button>
                      )}
                      {done && effectiveCanEdit && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (isDemoMode) {
                              setDemoDecisions((prev) =>
                                prev.map((item) =>
                                  item.id === d.id
                                    ? { ...item, status: DecisionStatus.PENDING, completedByName: '' }
                                    : item,
                                ),
                              );
                              onToast('success', 'নমুনা সিদ্ধান্তটি আবার বাকি তালিকায় আনা হয়েছে।');
                              return;
                            }
                            try {
                              await reopenDecision(d);
                              onToast('success', 'সিদ্ধান্তটি আবার বাকি তালিকায় আনা হয়েছে।');
                            } catch (err) {
                              onToast('error', getSaveErrorMessage(err));
                            }
                          }}
                          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>পুনরায় বাকি রাখুন</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create real meeting from Demo preview */}
      {isDemoMode && canManage && (
        <MeetingFormSheet
          open={demoSaveRealOpen}
          onClose={() => setDemoSaveRealOpen(false)}
          initialPreset={{
            title: 'মাসিক কার্যনির্বাহী কমিটির সভা',
            place: meeting.place,
            agenda: meeting.agenda,
            audience: meeting.audience,
          }}
          onSaved={(msg, newId) => {
            onToast('success', msg);
            if (newId) navigate(`/meetings/${newId}`);
          }}
        />
      )}

      {/* Edit Meeting Sheet */}
      {canEditThisMeeting && (
        <MeetingFormSheet
          open={editOpen}
          onClose={() => setEditOpen(false)}
          editingMeeting={meeting}
          onSaved={(msg) => onToast('success', msg)}
        />
      )}

      {/* Cancel Meeting Reason Sheet */}
      <BottomSheet
        open={cancelSheetOpen}
        onClose={() => {
          if (!cancelBusy) setCancelSheetOpen(false);
        }}
        title="সভা বাতিল করবেন?"
        subtitle="বাতিলের কারণ লিখুন। সংযুক্ত সভা নোটিশটিও স্বয়ংক্রিয়ভাবে আপডেট হবে।"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCancelSheetOpen(false)}
              disabled={cancelBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
            >
              ফিরে যান
            </button>
            <button
              type="button"
              onClick={() => void handleCancelMeeting()}
              disabled={cancelBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 px-4 text-base font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60"
            >
              {cancelBusy ? 'বাতিল হচ্ছে…' : 'হ্যাঁ, বাতিল করুন'}
            </button>
          </div>
        }
      >
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            বাতিলের কারণ <span className="text-rose-600">*</span>
          </label>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            maxLength={NOTICE_FIELD_LIMITS.CANCEL_REASON_MAX}
            rows={3}
            placeholder="যেমন: বৈরী আবহাওয়ার কারণে সভা স্থগিত করা হয়েছে।"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base text-[#10231C] focus:border-rose-500 focus:outline-none"
          />
        </div>
      </BottomSheet>

      {/* Add Decision Sheet */}
      <BottomSheet
        open={decisionOpen}
        onClose={() => {
          if (!decisionBusy) setDecisionOpen(false);
        }}
        title="নতুন সিদ্ধান্ত যোগ করুন"
        subtitle={`সভা: ${meeting.title}`}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDecisionOpen(false)}
              disabled={decisionBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => void handleAddDecision()}
              disabled={decisionBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-amber-600 px-4 text-base font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
            >
              {decisionBusy ? 'সংরক্ষণ হচ্ছে…' : 'সিদ্ধান্ত যোগ করুন'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {decisionError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {decisionError}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              সিদ্ধান্তের লেখা <span className="text-rose-600">*</span>
            </label>
            <textarea
              value={decisionText}
              onChange={(e) => setDecisionText(e.target.value)}
              maxLength={NOTICE_FIELD_LIMITS.DECISION_TEXT_MAX}
              rows={3}
              placeholder="যেমন: আগামী সপ্তাহের মধ্যে নতুন সদস্যদের ফরম সংগ্রহ সম্পন্ন করতে হবে।"
              className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-base text-[#10231C] focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              দায়িত্বপ্রাপ্ত সদস্য (ঐচ্ছিক)
            </label>
            <select
              value={decisionMemberId}
              onChange={(e) => setDecisionMemberId(e.target.value)}
              className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-amber-500 focus:outline-none"
            >
              <option value="">— নির্বাচন করুন —</option>
              {effectiveMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({toBanglaDigits(m.memberNumber)})
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-[#47635A]">
              সদস্যের ইমেইল যুক্ত থাকলে তিনি নিজেও এটি সম্পন্ন হিসেবে চিহ্নিত করতে পারবেন।
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              শেষ তারিখ (ঐচ্ছিক)
            </label>
            <BanglaDateInput
              value={decisionDeadline}
              onChange={(val) => setDecisionDeadline(val)}
              className="w-full min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-[#ECFDF5]/60 px-4 py-2">
            <span className="text-xs font-bold text-[#065F46]">
              স্বয়ংক্রিয়ভাবে “কাজ ও দায়িত্ব” তালিকায় কাজ তৈরি করুন
            </span>
            <input
              type="checkbox"
              checked={autoCreateTask}
              onChange={(e) => setAutoCreateTask(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
          </label>
        </div>
      </BottomSheet>
    </div>
  );
}
