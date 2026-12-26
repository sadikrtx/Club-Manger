import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  CheckSquare,
  Clock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { BanglaDateInput } from '../components/BanglaDateInput';
import { BottomSheet } from '../components/BottomSheet';
import { EmptyState } from '../components/DesignSystem';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { pushClubNotification, resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage, normalizeEmail } from '../lib/errors';
import { formatDateBnEn } from '../lib/finance';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES, ClubRole, MemberStatus } from '../types/club';

type TaskPriority = 'high' | 'medium' | 'low';
type TaskStatus = 'todo' | 'in_progress' | 'done';

interface ClubTaskRecord {
  id: string;
  clubId: string;
  title: string;
  description: string;
  assigneeMemberId: string;
  assigneeUid: string;
  assigneeName: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  reminderSentAt?: Timestamp | null;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const PRIORITY_META: Record<TaskPriority, { label: string; cls: string }> = {
  high: { label: 'জরুরি', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  medium: { label: 'মাঝারি', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  low: { label: 'সাধারণ', cls: 'bg-[#F3F6F5] text-[#47635A] border-[#10231C]/10' },
};

const STATUS_META: Record<TaskStatus, { label: string; cls: string }> = {
  todo: { label: 'বাকি', cls: 'bg-[#F3F6F5] text-[#47635A]' },
  in_progress: { label: 'চলছে', cls: 'bg-amber-50 text-amber-800' },
  done: { label: 'শেষ', cls: 'bg-[#ECFDF5] text-[#065F46]' },
};

export function TasksPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error', text: string) => void;
}) {
  const [searchParams] = useSearchParams();
  const { firebaseUser, profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { members } = useMembers();
  const { activeClubId } = usePlatform();
  const clubId = resolveEffectiveClubId(activeClubId);

  const role = effectiveRole;
  const isPresident = role === ClubRole.PRESIDENT;
  const isCommittee = Boolean(role && COMMITTEE_ROLES.includes(role));

  const [tasks, setTasks] = useState<ClubTaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'my' | 'all'>(() =>
    isPresident ? 'all' : 'my',
  );
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(() => Boolean(searchParams.get('due')));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeMemberId, setAssigneeMemberId] = useState('');
  const [dueDate, setDueDate] = useState(
    () => searchParams.get('due') || getLocalTodayIso(),
  );
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [busy, setBusy] = useState(false);

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) => a.name.localeCompare(b.name, 'bn')),
    [members],
  );

  const myMember = useMemo(() => {
    const em = profile?.email ? normalizeEmail(profile.email) : '';
    if (!em) return null;
    return members.find((m) => m.email && normalizeEmail(m.email) === em) || null;
  }, [members, profile?.email]);

  useEffect(() => {
    const q = query(
      collection(db, 'clubTasks'),
      where('clubId', '==', clubId),
      orderBy('createdAt', 'desc'),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ClubTaskRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<ClubTaskRecord, 'id'>) });
        });
        setTasks(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      },
    );
    return () => unsub();
  }, [clubId]);

  const todayIso = useMemo(() => getLocalTodayIso(), []);

  const summary = useMemo(() => {
    const todo = tasks.filter((t) => t.status === 'todo').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const overdue = tasks.filter(
      (t) => t.status !== 'done' && t.dueDate && t.dueDate < todayIso,
    ).length;
    return { todo, inProgress, done, overdue };
  }, [tasks, todayIso]);

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (tab === 'my') {
        const isMine =
          t.assigneeUid === firebaseUser?.uid ||
          (myMember && t.assigneeMemberId === myMember.id);
        if (!isMine) return false;
      }
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        return (
          t.title.toLowerCase().includes(q) ||
          t.assigneeName.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, tab, firebaseUser?.uid, myMember, statusFilter, search]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !isCommittee) return;
    if (!title.trim()) {
      onToast('error', 'কাজের শিরোনাম লিখুন।');
      return;
    }
    const chosen = activeMembers.find((m) => m.id === assigneeMemberId);
    setBusy(true);
    try {
      const ref = doc(collection(db, 'clubTasks'));
      await setDoc(ref, {
        id: ref.id,
        clubId,
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 1000),
        assigneeMemberId: chosen?.id || '',
        assigneeUid: '',
        assigneeName: chosen?.name || 'কমিটি / সবার জন্য',
        dueDate: dueDate || '',
        priority,
        status: 'todo',
        reminderSentAt: null,
        createdBy: firebaseUser.uid,
        createdByName: profile.name || 'কমিটি',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushClubNotification({
        clubId,
        audience: chosen ? 'all' : 'committee',
        type: 'task',
        title: `নতুন কাজ: ${title.trim()}`,
        body: chosen
          ? `দায়িত্বে: ${chosen.name}${dueDate ? ` · শেষ তারিখ: ${formatDateBnEn(dueDate)}` : ''}`
          : 'কমিটির নতুন কাজ নির্ধারিত হয়েছে',
        linkTo: '/tasks',
        createdBy: firebaseUser.uid,
        createdByName: profile.name || 'কমিটি',
      }).catch(() => {});
      void logClubAudit({
        action: 'task_created',
        category: 'committee',
        targetId: ref.id,
        targetName: title.trim(),
        summary: `নতুন কাজ: ${title.trim()} (${chosen?.name || 'কমিটি'})`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
        clubId,
      });
      setTitle('');
      setDescription('');
      setAssigneeMemberId('');
      setFormOpen(false);
      onToast('success', 'নতুন কাজ যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (task: ClubTaskRecord, next: TaskStatus) => {
    try {
      await updateDoc(doc(db, 'clubTasks', task.id), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      onToast('success', `কাজের অবস্থা "${STATUS_META[next].label}" করা হয়েছে।`);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  const handleSendReminder = async (task: ClubTaskRecord) => {
    if (!firebaseUser || !profile || !isCommittee) return;
    try {
      await updateDoc(doc(db, 'clubTasks', task.id), {
        reminderSentAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await pushClubNotification({
        clubId,
        audience: 'all',
        type: 'reminder',
        title: `কাজের রিমাইন্ডার: ${task.title}`,
        body: `${task.assigneeName || 'সদস্য'}, অনুগ্রহ করে কাজটি সম্পন্ন করুন${task.dueDate ? ` (শেষ তারিখ: ${formatDateBnEn(task.dueDate)})` : ''}।`,
        linkTo: '/tasks',
        createdBy: firebaseUser.uid,
        createdByName: profile.name || 'কমিটি',
      });
      onToast('success', 'বিজ্ঞপ্তির মাধ্যমে রিমাইন্ডার পাঠানো হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  const handleDelete = async (task: ClubTaskRecord) => {
    if (!isPresident) return;
    try {
      await deleteDoc(doc(db, 'clubTasks', task.id));
      onToast('success', 'কাজটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Tabs */}
      <section className="glass-surface flex flex-col gap-3 rounded-[22px] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex rounded-xl border border-[#10231C]/10 bg-[#F3F6F5] p-1">
          <button
            type="button"
            onClick={() => setTab('my')}
            className={`min-h-[40px] flex-1 rounded-lg px-4 text-xs font-bold sm:flex-none ${
              tab === 'my' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
            }`}
          >
            আমার কাজ
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`min-h-[40px] flex-1 rounded-lg px-4 text-xs font-bold sm:flex-none ${
              tab === 'all' ? 'bg-white text-[#065F46] shadow-xs' : 'text-[#47635A]'
            }`}
          >
            {isPresident ? 'সব কাজ (সভাপতি)' : 'সকল কাজ'}
          </button>
        </div>

        {isCommittee && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#065F46]"
          >
            <Plus className="h-4 w-4" />
            <span>নতুন কাজ</span>
          </button>
        )}
      </section>

      {/* Summary Strip (only shown when tasks exist) */}
      {tasks.length > 0 && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="list-card rounded-[18px] p-3.5">
            <p className="text-xs font-semibold text-[#47635A]">বাকি</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#10231C]">
              {toBanglaDigits(summary.todo)}
            </p>
          </div>
          <div className="list-card rounded-[18px] p-3.5">
            <p className="text-xs font-semibold text-amber-800">চলছে</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
              {toBanglaDigits(summary.inProgress)}
            </p>
          </div>
          <div className="list-card rounded-[18px] p-3.5">
            <p className="text-xs font-semibold text-[#065F46]">শেষ হয়েছে</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#065F46]">
              {toBanglaDigits(summary.done)}
            </p>
          </div>
          <div
            className={`rounded-[18px] border p-3.5 ${
              summary.overdue > 0
                ? 'border-rose-200 bg-rose-50'
                : 'list-card'
            }`}
          >
            <p
              className={`text-xs font-semibold ${
                summary.overdue > 0 ? 'text-rose-700' : 'text-[#47635A]'
              }`}
            >
              সময় পেরিয়েছে
            </p>
            <p
              className={`mt-1 text-2xl font-bold tabular-nums ${
                summary.overdue > 0 ? 'text-rose-700' : 'text-[#10231C]'
              }`}
            >
              {toBanglaDigits(summary.overdue)}
            </p>
          </div>
        </section>
      )}

      {/* Search & Status Filter (hidden until tasks exist) */}
      {tasks.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="কাজ বা দায়িত্বপ্রাপ্তের নাম খুঁজুন…"
              className="min-h-[42px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-4 text-sm text-[#10231C]"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', label: 'সব' },
                { key: 'todo', label: 'বাকি' },
                { key: 'in_progress', label: 'চলছে' },
                { key: 'done', label: 'শেষ' },
              ] as const
            ).map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStatusFilter(st.key)}
                className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold ${
                  statusFilter === st.key
                    ? 'bg-[#059669] text-white'
                    : 'border border-[#10231C]/10 bg-white text-[#47635A]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Task List */}
      {!loading && visibleTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={
            tab === 'my'
              ? 'আপনার নামে কোনো কাজ নেই'
              : 'এখনো কোনো কাজ নির্ধারণ করা হয়নি'
          }
          description={
            isCommittee
              ? 'কমিটি বা সদস্যদের দায়িত্ব ভাগ করে দিতে নিচের টেমপ্লেট বা "নতুন কাজ" বেছে নিন।'
              : 'আপনার নামে কোনো দায়িত্ব দেওয়া হলে এখানে দেখতে পাবেন।'
          }
          ctaLabel={isCommittee ? 'নতুন কাজ তৈরি করুন' : undefined}
          onCtaClick={isCommittee ? () => setFormOpen(true) : undefined}
          templates={
            isCommittee
              ? [
                  {
                    id: 'task-tpl-meeting',
                    label: 'মাসিক সভা আয়োজন',
                    onClick: () => {
                      setTitle('মাসিক সাধারণ সভা আয়োজন ও আলোচ্যসূচি প্রস্তুত');
                      setPriority('high');
                      setDescription('সদস্যদের নোটিশ, বসার ব্যবস্থা ও উপস্থিতি খাতা প্রস্তুত রাখা।');
                      setFormOpen(true);
                    },
                  },
                  {
                    id: 'task-tpl-chanda',
                    label: 'চাঁদা সংগ্রহ তাগাদা',
                    onClick: () => {
                      setTitle('চলতি মাসের বকেয়া চাঁদা সংগ্রহ ও রসিদ আপডেট');
                      setPriority('medium');
                      setDescription('বকেয়া সদস্যদের সাথে যোগাযোগ করে হিসাব হালনাগাদ করা।');
                      setFormOpen(true);
                    },
                  },
                  {
                    id: 'task-tpl-field',
                    label: 'মাঠ পরিষ্কার',
                    onClick: () => {
                      setTitle('খেলার মাঠ পরিষ্কার ও সরঞ্জাম যাচাই');
                      setPriority('low');
                      setDescription('অনুশীলনের আগে মাঠ, বল ও নেট পরীক্ষা করা।');
                      setFormOpen(true);
                    },
                  },
                ]
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleTasks.map((task) => {
            const isOverdue =
              task.status !== 'done' && Boolean(task.dueDate) && task.dueDate < todayIso;
            const canToggle =
              isCommittee ||
              task.assigneeUid === firebaseUser?.uid ||
              (myMember && task.assigneeMemberId === myMember.id);
            const pMeta = PRIORITY_META[task.priority];
            const sMeta = STATUS_META[task.status];

            return (
              <article
                key={task.id}
                className={`rounded-[20px] border p-4 space-y-3 transition-colors ${
                  isOverdue
                    ? 'border-rose-300 bg-rose-50/75'
                    : 'list-card bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${pMeta.cls}`}
                      >
                        {pMeta.label}
                      </span>
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${sMeta.cls}`}>
                        {sMeta.label}
                      </span>
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                          <AlertTriangle className="h-3 w-3" />
                          মেয়াদ পেরিয়েছে
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-base font-bold text-[#10231C]">
                      {task.title}
                    </h2>
                    {task.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[#47635A]">
                        {task.description}
                      </p>
                    )}
                  </div>
                  {isPresident && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(task)}
                      aria-label="কাজ মুছুন"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#47635A] hover:bg-rose-100 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#47635A]">
                  <span>দায়িত্বে: <strong className="text-[#10231C]">{task.assigneeName}</strong></span>
                  {task.dueDate && (
                    <span className={`inline-flex items-center gap-1 tabular-nums ${isOverdue ? 'font-bold text-rose-700' : ''}`}>
                      <Clock className="h-3.5 w-3.5" />
                      শেষ তারিখ: {formatDateBnEn(task.dueDate)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#10231C]/8 pt-2.5">
                  {canToggle && (
                    <div className="flex gap-1.5">
                      {(
                        [
                          { key: 'todo', label: 'বাকি' },
                          { key: 'in_progress', label: 'চলছে' },
                          { key: 'done', label: 'শেষ' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => void handleStatusChange(task, opt.key)}
                          className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                            task.status === opt.key
                              ? 'bg-[#059669] text-white'
                              : 'border border-[#10231C]/12 bg-white text-[#47635A] hover:text-[#10231C]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {isCommittee && task.status !== 'done' && (
                    <button
                      type="button"
                      onClick={() => void handleSendReminder(task)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#059669]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span>রিমাইন্ডার</span>
                    </button>
                  )}

                  {task.status === 'done' && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#065F46]">
                      <CheckCircle2 className="h-4 w-4" />
                      সম্পন্ন
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={formOpen}
        onClose={() => !busy && setFormOpen(false)}
        title="নতুন কাজ ও দায়িত্ব"
        subtitle="কমিটি বা সদস্যদের জন্য কাজের দায়িত্ব নির্ধারণ করুন"
        footer={
          <button
            type="submit"
            form="task-create-form"
            disabled={busy}
            className="tap-scale flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#059669] text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'কাজ সংরক্ষণ করুন'}
          </button>
        }
      >
        <form id="task-create-form" onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">
              কাজের শিরোনাম <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              placeholder="যেমন: মাঠ পরিষ্কার ও সাউন্ড সিস্টেম ঠিক করা"
              className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">
                দায়িত্বপ্রাপ্ত সদস্য
              </label>
              <select
                value={assigneeMemberId}
                onChange={(e) => setAssigneeMemberId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm"
              >
                <option value="">কমিটি / সবার জন্য</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.memberNumber})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">
                শেষ তারিখ
              </label>
              <BanglaDateInput
                value={dueDate}
                onChange={setDueDate}
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">
              গুরুত্ব
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'high', label: 'জরুরি' },
                  { key: 'medium', label: 'মাঝারি' },
                  { key: 'low', label: 'সাধারণ' },
                ] as const
              ).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPriority(p.key)}
                  className={`min-h-[42px] rounded-xl border text-xs font-bold ${
                    priority === p.key
                      ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#10231C]/12 bg-white text-[#47635A]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">
              বিস্তারিত (ঐচ্ছিক)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="করণীয় কাজের সংক্ষিপ্ত বিবরণ…"
              className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
