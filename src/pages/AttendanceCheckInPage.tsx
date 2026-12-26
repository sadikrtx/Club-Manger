import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Search,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useEvents } from '../context/EventsContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn, formatMonthLabel } from '../lib/finance';
import { MemberStatus, COMMITTEE_ROLES, ClubRole, type MemberRecord } from '../types/club';
import { OWNER_CLUB_ID } from '../types/platform';
import {
  extractVerifyTokenFromScan,
  type MemberCardVerifyRecord,
} from '../types/cardApplication';
import { AttendanceStatus } from '../types/noticeMeeting';
import { EmptyState } from '../components/DesignSystem';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { AreaSparklineChart, CHART_COLORS, HorizontalBarChart } from '../components/Charts';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';

type SessionType = 'meeting' | 'event' | 'practice';

interface PracticeAttendanceDoc {
  id: string;
  clubId?: string;
  sessionKey: string;
  sessionType: SessionType;
  sessionLabel: string;
  date: string;
  memberId: string;
  memberName: string;
  memberNumber: string;
  status: 'present' | 'absent';
  via: 'qr' | 'manual';
  markedByUid: string;
  markedByName: string;
}

interface AttendanceCheckInPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function AttendanceCheckInPage({ onToast }: AttendanceCheckInPageProps) {
  const [searchParams] = useSearchParams();
  const { profile, firebaseUser } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);
  const { members } = useMembers();
  const { meetings, attendanceByMeeting, setAttendanceStatus } = useNoticeMeeting();
  const { events } = useEvents();

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);

  const [sessionType, setSessionType] = useState<SessionType>(() => {
    const param = searchParams.get('type');
    if (param === 'event' || param === 'practice') return param;
    return 'meeting';
  });
  const [selectedMeetingId, setSelectedMeetingId] = useState(
    searchParams.get('meetingId') || '',
  );
  const [selectedEventId, setSelectedEventId] = useState(
    searchParams.get('eventId') || '',
  );
  const [practiceDate, setPracticeDate] = useState(() => getLocalTodayIso());
  const [practiceTitle, setPracticeTitle] = useState('অনুশীলন / সাধারণ কার্যক্রম');

  const [tab, setTab] = useState<'scan' | 'manual' | 'stats'>('scan');
  const [reportMonth, setReportMonth] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanResult, setLastScanResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sessionRecords, setSessionRecords] = useState<Record<string, PracticeAttendanceDoc>>({});
  const [allCustomRecords, setAllCustomRecords] = useState<PracticeAttendanceDoc[]>([]);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastTokenRef = useRef<{ token: string; ts: number }>({ token: '', ts: 0 });

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) =>
          (a.memberNumber || '').localeCompare(b.memberNumber || '', 'en', {
            numeric: true,
          }),
        ),
    [members],
  );

  // Default selections
  useEffect(() => {
    if (!selectedMeetingId && meetings.length > 0) {
      setSelectedMeetingId(meetings[0].id);
    }
  }, [meetings, selectedMeetingId]);

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  const currentSessionKey = useMemo(() => {
    if (sessionType === 'meeting') return selectedMeetingId ? `meeting_${selectedMeetingId}` : '';
    if (sessionType === 'event') return selectedEventId ? `event_${selectedEventId}` : '';
    return `practice_${practiceDate}`;
  }, [sessionType, selectedMeetingId, selectedEventId, practiceDate]);

  const currentSessionLabel = useMemo(() => {
    if (sessionType === 'meeting') {
      return meetings.find((m) => m.id === selectedMeetingId)?.title || 'সভা';
    }
    if (sessionType === 'event') {
      return events.find((e) => e.id === selectedEventId)?.name || 'অনুষ্ঠান';
    }
    return `${practiceTitle.trim() || 'অনুশীলন'} (${formatDateBnEn(practiceDate)})`;
  }, [sessionType, meetings, selectedMeetingId, events, selectedEventId, practiceTitle, practiceDate]);

  // Listen to custom attendance records scoped to current club
  useEffect(() => {
    const qAll =
      effectiveClubId === OWNER_CLUB_ID
        ? query(collection(db, 'attendanceRecords'))
        : query(collection(db, 'attendanceRecords'), where('clubId', '==', effectiveClubId));
    const unsub = onSnapshot(
      qAll,
      (snap) => {
        const list: PracticeAttendanceDoc[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<PracticeAttendanceDoc, 'id'>;
          if (!data.clubId && effectiveClubId !== OWNER_CLUB_ID) return;
          if (data.clubId && data.clubId !== effectiveClubId) return;
          list.push({ id: d.id, ...data });
        });
        setAllCustomRecords(list);
      },
      () => {
        // Ignore permission errors gracefully
      },
    );
    return () => unsub();
  }, [effectiveClubId]);

  useEffect(() => {
    if (!currentSessionKey || sessionType === 'meeting') {
      setSessionRecords({});
      return;
    }
    const qSess =
      effectiveClubId === OWNER_CLUB_ID
        ? query(
            collection(db, 'attendanceRecords'),
            where('sessionKey', '==', currentSessionKey),
          )
        : query(
            collection(db, 'attendanceRecords'),
            where('clubId', '==', effectiveClubId),
            where('sessionKey', '==', currentSessionKey),
          );
    const unsub = onSnapshot(
      qSess,
      (snap) => {
        const map: Record<string, PracticeAttendanceDoc> = {};
        snap.forEach((d) => {
          const data = d.data() as Omit<PracticeAttendanceDoc, 'id'>;
          if (data.clubId && data.clubId !== effectiveClubId) return;
          map[data.memberId] = { id: d.id, ...data };
        });
        setSessionRecords(map);
      },
      () => {},
    );
    return () => unsub();
  }, [currentSessionKey, sessionType, effectiveClubId]);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        if (inst.isScanning) await inst.stop();
        inst.clear();
      } catch {
        // ignore stop errors
      }
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const isMemberPresent = (memberId: string): boolean => {
    if (sessionType === 'meeting') {
      return attendanceByMeeting[selectedMeetingId]?.[memberId]?.status === AttendanceStatus.PRESENT;
    }
    return sessionRecords[memberId]?.status === 'present';
  };

  const isMemberAbsent = (memberId: string): boolean => {
    if (sessionType === 'meeting') {
      return attendanceByMeeting[selectedMeetingId]?.[memberId]?.status === AttendanceStatus.ABSENT;
    }
    return sessionRecords[memberId]?.status === 'absent';
  };

  const markAttendance = async (
    member: MemberRecord,
    status: 'present' | 'absent',
    via: 'qr' | 'manual',
  ) => {
    if (!isCommittee || !firebaseUser || !profile) return;
    if (!currentSessionKey) {
      onToast('error', 'অনুগ্রহ করে একটি সভা, অনুষ্ঠান বা তারিখ নির্বাচন করুন।');
      return;
    }
    if (via === 'qr' && status === 'present' && isMemberPresent(member.id)) {
      setLastScanResult({
        ok: true,
        message: `${member.name} (${member.memberNumber}) ইতোমধ্যে উপস্থিত চিহ্নিত আছেন।`,
      });
      return;
    }

    setBusyId(member.id);
    try {
      if (sessionType === 'meeting') {
        const meeting = meetings.find((m) => m.id === selectedMeetingId);
        if (!meeting) throw new Error('সভা পাওয়া যায়নি');
        await setAttendanceStatus(
          meeting,
          member,
          status === 'present' ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT,
        );
      } else {
        const docId = `${currentSessionKey}__${member.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        await setDoc(doc(db, 'attendanceRecords', docId), {
          clubId: effectiveClubId,
          sessionKey: currentSessionKey,
          sessionType,
          sessionLabel: currentSessionLabel.slice(0, 140),
          date: practiceDate,
          memberId: member.id,
          memberName: member.name,
          memberNumber: member.memberNumber,
          status,
          via,
          markedByUid: firebaseUser.uid,
          markedByName: profile.name || 'কমিটি',
          updatedAt: serverTimestamp(),
        });
      }

      if (via === 'qr') {
        setLastScanResult({
          ok: true,
          message: `হাজিরা সম্পন্ন: ${member.name} (${member.memberNumber})`,
        });
        onToast('success', `${member.name}-এর উপস্থিতি নথিভুক্ত হয়েছে।`);
        void logClubAudit({
          action: 'attendance_qr_checkin',
          category: 'attendance',
          targetId: member.id,
          targetName: member.name,
          summary: `${currentSessionLabel} — QR হাজিরা: ${member.name}`,
          actorUid: firebaseUser.uid,
          actorName: profile.name || 'কমিটি',
          actorRole: profile.role || '',
        });
      }
    } catch (err) {
      const msg = getSaveErrorMessage(err);
      if (via === 'qr') setLastScanResult({ ok: false, message: msg });
      onToast('error', msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleQrText = async (rawText: string) => {
    const token = extractVerifyTokenFromScan(rawText);
    if (!token) {
      setLastScanResult({ ok: false, message: 'এটি বৈধ সদস্য কার্ড QR নয়।' });
      return;
    }
    const now = Date.now();
    if (lastTokenRef.current.token === token && now - lastTokenRef.current.ts < 3000) {
      return;
    }
    lastTokenRef.current = { token, ts: now };

    try {
      const snap = await getDoc(doc(db, 'memberCardVerify', token));
      if (!snap.exists()) {
        setLastScanResult({ ok: false, message: 'এই কার্ডটি আর বৈধ নয়।' });
        return;
      }
      const pub = snap.data() as MemberCardVerifyRecord;
      if (!pub.valid) {
        setLastScanResult({ ok: false, message: 'এই কার্ডটি নিষ্ক্রিয় করা হয়েছে।' });
        return;
      }
      const matched = members.find((m) => m.memberNumber === pub.memberNumber);
      if (!matched) {
        setLastScanResult({
          ok: false,
          message: `${pub.memberNumber} সদস্য তালিকায় পাওয়া যায়নি।`,
        });
        return;
      }
      await markAttendance(matched, 'present', 'qr');
    } catch {
      setLastScanResult({ ok: false, message: 'QR যাচাই করা যায়নি।' });
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setLastScanResult(null);
    await stopCamera();
    try {
      const qr = new Html5Qrcode('attendance-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          void handleQrText(decodedText);
        },
        () => {},
      );
      setCameraActive(true);
    } catch {
      setCameraActive(false);
      setCameraError(
        'ক্যামেরা চালু করা যায়নি। অনুগ্রহ করে ব্রাউজারের ক্যামেরা অনুমতি দিন অথবা ম্যানুয়াল টিক তালিকা ব্যবহার করুন।',
      );
    }
  };

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        m.mobile.includes(q),
    );
  }, [activeMembers, search]);

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const selectedSessionDate = useMemo(() => {
    if (sessionType === 'meeting') {
      return meetings.find((m) => m.id === selectedMeetingId)?.date || '';
    }
    if (sessionType === 'event') {
      return events.find((e) => e.id === selectedEventId)?.date || '';
    }
    return practiceDate;
  }, [sessionType, meetings, selectedMeetingId, events, selectedEventId, practiceDate]);

  const presentCount = activeMembers.filter((m) => isMemberPresent(m.id)).length;
  const absentCount = activeMembers.filter((m) => isMemberAbsent(m.id)).length;
  const hasRecordedToday =
    selectedSessionDate === todayIso && (presentCount > 0 || absentCount > 0);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    meetings.forEach((m) => {
      const ym = (m.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) months.add(ym);
    });
    allCustomRecords.forEach((r) => {
      const ym = (r.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) months.add(ym);
    });
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [meetings, allCustomRecords]);

  // Per-member attendance % across meetings + custom event/practice sessions (optionally filtered by month)
  const memberStats = useMemo(() => {
    const sessionSet = new Set<string>();
    const map: Record<string, { present: number; total: number }> = {};

    for (const m of activeMembers) {
      map[m.id] = { present: 0, total: 0 };
    }

    const meetingDateById = new Map(meetings.map((m) => [m.id, m.date || '']));

    Object.entries(attendanceByMeeting).forEach(([meetingId, recMap]) => {
      const mDate = meetingDateById.get(meetingId) || '';
      if (reportMonth !== 'all' && !mDate.startsWith(reportMonth)) return;
      const entries = Object.values(recMap);
      if (entries.length === 0) return;
      sessionSet.add(`meeting_${meetingId}`);
      entries.forEach((rec) => {
        if (!map[rec.memberId]) return;
        map[rec.memberId].total += 1;
        if (rec.status === AttendanceStatus.PRESENT) {
          map[rec.memberId].present += 1;
        }
      });
    });

    allCustomRecords.forEach((rec) => {
      if (reportMonth !== 'all' && !(rec.date || '').startsWith(reportMonth)) return;
      sessionSet.add(rec.sessionKey);
      if (!map[rec.memberId]) return;
      map[rec.memberId].total += 1;
      if (rec.status === 'present') {
        map[rec.memberId].present += 1;
      }
    });

    const totalSessions = sessionSet.size;
    return {
      totalSessions,
      rows: activeMembers.map((member) => {
        const st = map[member.id] || { present: 0, total: 0 };
        const pct = st.total > 0 ? Math.round((st.present / st.total) * 100) : 0;
        const eligible = st.total > 0 ? pct >= 75 : true;
        return { member, ...st, pct, eligible };
      }),
    };
  }, [activeMembers, attendanceByMeeting, allCustomRecords, meetings, reportMonth]);

  // Monthly attendance % area series + 28-day heatmap grid
  const monthlyAttendanceTrend = useMemo(() => {
    const byMonth = new Map<string, { present: number; total: number }>();
    const meetingDateById = new Map(meetings.map((m) => [m.id, m.date || '']));
    Object.entries(attendanceByMeeting).forEach(([meetingId, recMap]) => {
      const ym = (meetingDateById.get(meetingId) || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const cur = byMonth.get(ym) ?? { present: 0, total: 0 };
      Object.values(recMap).forEach((r) => {
        cur.total += 1;
        if (r.status === AttendanceStatus.PRESENT) cur.present += 1;
      });
      byMonth.set(ym, cur);
    });
    allCustomRecords.forEach((rec) => {
      const ym = (rec.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const cur = byMonth.get(ym) ?? { present: 0, total: 0 };
      cur.total += 1;
      if (rec.status === 'present') cur.present += 1;
      byMonth.set(ym, cur);
    });
    return Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([ym, stats]) => {
        const lbl = formatMonthLabel(ym);
        return {
          key: ym,
          label: lbl,
          shortLabel: lbl.split(' ')[0],
          value: stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : 0,
        };
      });
  }, [meetings, attendanceByMeeting, allCustomRecords]);

  const heatmapDays = useMemo(() => {
    const byDate = new Map<string, { present: number; total: number }>();
    const meetingDateById = new Map(meetings.map((m) => [m.id, m.date || '']));
    Object.entries(attendanceByMeeting).forEach(([meetingId, recMap]) => {
      const d = (meetingDateById.get(meetingId) || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      const cur = byDate.get(d) ?? { present: 0, total: 0 };
      Object.values(recMap).forEach((r) => {
        cur.total += 1;
        if (r.status === AttendanceStatus.PRESENT) cur.present += 1;
      });
      byDate.set(d, cur);
    });
    allCustomRecords.forEach((rec) => {
      const d = (rec.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      const cur = byDate.get(d) ?? { present: 0, total: 0 };
      cur.total += 1;
      if (rec.status === 'present') cur.present += 1;
      byDate.set(d, cur);
    });
    const out: Array<{ iso: string; dayNum: number; pct: number | null; count: number }> = [];
    const now = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = getLocalTodayIso(d);
      const rec = byDate.get(iso);
      out.push({
        iso,
        dayNum: d.getDate(),
        pct: rec && rec.total > 0 ? Math.round((rec.present / rec.total) * 100) : null,
        count: rec?.total ?? 0,
      });
    }
    return out;
  }, [meetings, attendanceByMeeting, allCustomRecords]);

  const exportStatsCsv = () => {
    const header = ['Member Number', 'Name', 'Present', 'Total Sessions', 'Percentage', 'Eligibility'];
    const lines = memberStats.rows.map((r) => [
      `"${r.member.memberNumber}"`,
      `"${r.member.name.replace(/"/g, '""')}"`,
      r.present,
      r.total,
      `${r.pct}%`,
      r.total === 0 ? 'নতুন/সেশন নেই' : r.eligible ? 'যোগ্য (≥75%)' : 'কম উপস্থিতি (<75%)',
    ]);
    const csv = [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium text-[#47635A]">
            সদস্য কার্ডের QR স্ক্যান বা ম্যানুয়াল তালিকা থেকে উপস্থিতি নিন ও শতকরা হার দেখুন।
          </p>
          <Link
            to="/notices"
            className="inline-flex min-h-[38px] items-center rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            নোটিশ ও সভা
          </Link>
        </div>

        {/* Session selector */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { key: 'meeting', label: 'সভা' },
              { key: 'event', label: 'অনুষ্ঠান' },
              { key: 'practice', label: 'অনুশীলন' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                void stopCamera();
                setSessionType(opt.key);
              }}
              className={`tap-scale min-h-[48px] rounded-2xl border text-sm font-bold transition-colors ${
                sessionType === opt.key
                  ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {sessionType === 'meeting' && (
          <select
            value={selectedMeetingId}
            onChange={(e) => setSelectedMeetingId(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C]"
          >
            {meetings.length === 0 ? (
              <option value="">কোনো সভা নেই</option>
            ) : (
              meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))
            )}
          </select>
        )}

        {sessionType === 'event' && (
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C]"
          >
            {events.length === 0 ? (
              <option value="">কোনো অনুষ্ঠান নেই</option>
            ) : (
              events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))
            )}
          </select>
        )}

        {sessionType === 'practice' && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <BanglaDateInput
              value={practiceDate}
              onChange={(val) => setPracticeDate(val)}
              className="min-h-[48px] rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm text-[#10231C]"
            />
            <input
              type="text"
              value={practiceTitle}
              onChange={(e) => setPracticeTitle(e.target.value)}
              placeholder="সেশনের নাম (যেমন: ক্রিকেট অনুশীলন)"
              className="min-h-[48px] rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm text-[#10231C]"
            />
          </div>
        )}

        {/* Quick stats — hidden when there is no recorded session today or any counter is zero */}
        {hasRecordedToday ? (
          <div className="grid grid-cols-3 gap-2">
            {activeMembers.length > 0 && (
              <div className="rounded-2xl border border-white bg-white/80 p-3 text-center">
                <p className="text-[11px] font-semibold text-[#47635A]">সক্রিয় সদস্য</p>
                <p className="text-xl font-bold tabular-nums text-[#10231C]">{toBanglaDigits(activeMembers.length)}</p>
              </div>
            )}
            {presentCount > 0 && (
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-3 text-center">
                <p className="text-[11px] font-semibold text-emerald-800">উপস্থিত</p>
                <p className="text-xl font-bold tabular-nums text-emerald-800">{toBanglaDigits(presentCount)}</p>
              </div>
            )}
            {absentCount > 0 && (
              <div className="rounded-2xl border border-rose-100 bg-rose-50 p-3 text-center">
                <p className="text-[11px] font-semibold text-rose-800">অনুপস্থিত</p>
                <p className="text-xl font-bold tabular-nums text-rose-800">{toBanglaDigits(absentCount)}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-[#F4F7F6] px-3.5 py-2.5 text-xs font-medium text-[#47635A]">
            {selectedSessionDate === todayIso
              ? 'আজকের সেশনের হাজিরা এখনো শুরু হয়নি — নিচে QR স্ক্যান বা টিক তালিকা ব্যবহার করুন।'
              : 'আজকের তারিখে কোনো সেশন নির্বাচিত নেই — সেশন বেছে নিলে বা হাজিরা নিলে পরিসংখ্যান দেখা যাবে।'}
          </p>
        )}
      </section>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#065F46]/8 p-1">
        <button
          type="button"
          onClick={() => setTab('scan')}
          className={`min-h-[48px] rounded-xl text-sm font-bold ${
            tab === 'scan' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
          }`}
        >
          QR স্ক্যান
        </button>
        <button
          type="button"
          onClick={() => {
            void stopCamera();
            setTab('manual');
          }}
          className={`min-h-[48px] rounded-xl text-sm font-bold ${
            tab === 'manual' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
          }`}
        >
          টিক তালিকা
        </button>
        <button
          type="button"
          onClick={() => {
            void stopCamera();
            setTab('stats');
          }}
          className={`min-h-[48px] rounded-xl text-sm font-bold ${
            tab === 'stats' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
          }`}
        >
          শতকরা হার (%)
        </button>
      </div>

      {tab === 'scan' && (
        <section className="list-card rounded-[24px] p-5 space-y-4">
          {!isCommittee ? (
            <p className="text-sm text-[#47635A]">
              QR দিয়ে হাজিরা নেওয়ার অনুমতি শুধু কমিটির সদস্যদের আছে। আপনি &ldquo;শতকরা হার (%)&rdquo; ট্যাবে উপস্থিতি দেখতে পারবেন।
            </p>
          ) : (
            <>
              <div
                id="attendance-qr-reader"
                className={`mx-auto w-full max-w-[320px] overflow-hidden rounded-2xl bg-slate-900 ${
                  cameraActive ? 'min-h-[260px]' : 'h-0'
                }`}
              />

              {cameraActive ? (
                <button
                  type="button"
                  onClick={() => void stopCamera()}
                  className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 text-sm font-bold text-white"
                >
                  <CameraOff className="h-5 w-5" />
                  <span>ক্যামেরা বন্ধ করুন</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] text-sm font-bold text-white hover:bg-[#047857]"
                >
                  <Camera className="h-5 w-5" />
                  <span>QR স্ক্যান করে উপস্থিতি নিন</span>
                </button>
              )}

              {cameraError && (
                <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                  {cameraError}
                </p>
              )}

              {lastScanResult && (
                <div
                  className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold ${
                    lastScanResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {lastScanResult.ok ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#059669]" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                  )}
                  <span>{lastScanResult.message}</span>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'manual' && (
        <section className="list-card rounded-[24px] p-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, মোবাইল বা সদস্য নম্বর খুঁজুন…"
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-4 text-sm text-[#10231C]"
            />
          </div>

          <div className="divide-y divide-[#10231C]/8">
            {filteredMembers.map((member) => {
              const present = isMemberPresent(member.id);
              const absent = isMemberAbsent(member.id);
              const busy = busyId === member.id;
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#10231C]">{member.name}</p>
                    <p className="text-xs tabular-nums text-[#47635A]">{member.memberNumber}</p>
                  </div>
                  {isCommittee ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void markAttendance(member, 'present', 'manual')}
                        className={`tap-scale inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-bold ${
                          present
                            ? 'bg-[#059669] text-white'
                            : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>উপস্থিত</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void markAttendance(member, 'absent', 'manual')}
                        className={`tap-scale inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-bold ${
                          absent
                            ? 'bg-rose-600 text-white'
                            : 'border border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>অনুপস্থিত</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-[#47635A]">
                      {present ? 'উপস্থিত' : absent ? 'অনুপস্থিত' : 'চিহ্নিত নয়'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'stats' && (
        <section className="space-y-4">
          {/* Monthly % Area Chart & 28-Day Heatmap */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="list-card rounded-[24px] p-5 space-y-3">
              <div>
                <h2 className="text-base font-bold text-[#10231C]">মাসিক উপস্থিতির ধারা (%)</h2>
                <p className="text-xs text-[#47635A]">সর্বশেষ রেকর্ডকৃত মাসগুলোর গড় উপস্থিতি</p>
              </div>
              <AreaSparklineChart
                data={monthlyAttendanceTrend}
                color={CHART_COLORS.income}
                gradientFrom={CHART_COLORS.incomeLight}
                valueFormat="percent"
                seriesLabel="উপস্থিতি"
                showPeakCallout
                emptyMessage="হাজিরা নেওয়া শুরু হলে মাসিক ধারা এখানে দেখাবে"
              />
            </div>

            <div className="list-card rounded-[24px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#10231C]">গত ২৮ দিনের হিটম্যাপ</h2>
                  <p className="text-xs text-[#47635A]">সেশনের দিনগুলোতে উপস্থিতির ঘনত্ব</p>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-[#47635A]">
                  <span>কম</span>
                  <span className="h-3 w-3 rounded bg-emerald-100" />
                  <span className="h-3 w-3 rounded bg-emerald-400" />
                  <span className="h-3 w-3 rounded bg-[#065F46]" />
                  <span>বেশি</span>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {heatmapDays.map((cell) => {
                  const bg =
                    cell.pct === null
                      ? 'bg-[#F4F7F6] text-[#47635A]/60'
                      : cell.pct >= 80
                        ? 'bg-[#065F46] text-white'
                        : cell.pct >= 50
                          ? 'bg-[#10B981] text-white'
                          : 'bg-amber-200 text-amber-900';
                  return (
                    <div
                      key={cell.iso}
                      title={
                        cell.pct === null
                          ? `${formatDateBnEn(cell.iso)}: কোনো সেশন নেই`
                          : `${formatDateBnEn(cell.iso)}: ${toBanglaDigits(cell.pct)}% (${toBanglaDigits(cell.count)} রেকর্ড)`
                      }
                      className={`flex aspect-square items-center justify-center rounded-lg text-[11px] font-bold tabular-nums ${bg}`}
                    >
                      {toBanglaDigits(cell.dayNum)}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="list-card rounded-[24px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#059669]" />
                <div>
                  <h2 className="text-base font-bold text-[#10231C]">মাসিক ও সার্বিক উপস্থিতির হার</h2>
                  <p className="text-xs text-[#47635A]">
                    মোট সেশন: {toBanglaDigits(memberStats.totalSessions)} · নির্বাচন ও টুর্নামেন্টে ৭৫%+ উপস্থিতি সুপারিশকৃত
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  aria-label="মাস নির্বাচন"
                  className="min-h-[42px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C]"
                >
                  <option value="all">সব মাস (মোট)</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthLabel(ym)}
                    </option>
                  ))}
                </select>
                {memberStats.totalSessions > 0 && memberStats.rows.length > 0 && (
                  <button
                    type="button"
                    onClick={exportStatsCsv}
                    className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#065F46] hover:bg-[#ECFDF5]"
                  >
                    <Download className="h-4 w-4" />
                    <span>রিপোর্ট CSV</span>
                  </button>
                )}
              </div>
            </div>

            {memberStats.totalSessions === 0 || memberStats.rows.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                title={
                  memberStats.totalSessions === 0
                    ? 'এখনো কোনো হাজিরা নথিভুক্ত হয়নি'
                    : 'কোনো সক্রিয় সদস্য পাওয়া যায়নি'
                }
                description="QR স্ক্যান বা টিক তালিকা থেকে প্রথম হাজিরা নিলেই প্রতিটি সদস্যের উপস্থিতির হার এখানে দেখা যাবে।"
              />
            ) : (
              <>
                <HorizontalBarChart
                  items={memberStats.rows
                    .slice()
                    .sort((a, b) => b.pct - a.pct)
                    .slice(0, 12)
                    .map((r) => ({
                      key: r.member.id,
                      label: r.member.name,
                      sublabel: `${toBanglaDigits(r.present)}/${toBanglaDigits(r.total)}`,
                      value: r.pct,
                      color: r.total > 0 && !r.eligible ? CHART_COLORS.warning : CHART_COLORS.income,
                    }))}
                  maxValue={100}
                  valueFormat="percent"
                  thresholdValue={75}
                  thresholdLabel="৭৫%"
                />

                <div className="divide-y divide-[#10231C]/8 border-t border-[#10231C]/8 pt-2">
                  {memberStats.rows.map(({ member, present, total, pct, eligible }) => (
                    <div key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#10231C]">{member.name}</p>
                        <p className="text-xs tabular-nums text-[#47635A]">
                          {member.memberNumber} · উপস্থিত {toBanglaDigits(present)}/{toBanglaDigits(total)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {total > 0 && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              eligible
                                ? 'bg-[#ECFDF5] text-[#065F46]'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {eligible ? 'নির্বাচন/টুর্নামেন্ট যোগ্য' : 'উপস্থিতি কম (<৭৫%)'}
                          </span>
                        )}
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold tabular-nums text-[#065F46]">
                          <UserCheck className="h-3.5 w-3.5" />
                          {toBanglaDigits(pct)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
