import { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, Pencil, Save } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { EmptyState } from '../components/DesignSystem';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { usePlatform } from '../context/PlatformContext';
import { useMembers } from '../context/MembersContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { db } from '../lib/firebase';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateUnified, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { COMMITTEE_ROLES, MemberStatus } from '../types/club';
import type { ConstitutionAck, ConstitutionDoc } from '../types/features2';

interface Props {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function ConstitutionPage({ onToast }: Props) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const isCommittee = COMMITTEE_ROLES.includes(effectiveRole);
  const { members } = useMembers();

  const [docData, setDocData] = useState<ConstitutionDoc | null>(null);
  const [acks, setAcks] = useState<ConstitutionAck[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ackBusy, setAckBusy] = useState(false);

  const [title, setTitle] = useState('ক্লাবের গঠনতন্ত্র ও বিধিমালা');
  const [version, setVersion] = useState('1.0');
  const [effectiveDate, setEffectiveDate] = useState(getLocalTodayIso());
  const [body, setBody] = useState('');

  useEffect(() => {
    if (isDemo && demoRichData) {
      const d = demoRichData.constitutionDoc;
      setDocData(d);
      setTitle(d.title);
      setVersion(d.version);
      setEffectiveDate(d.effectiveDate || getLocalTodayIso());
      setBody(d.body);
      setAcks([...demoRichData.constitutionAcks]);
      return;
    }
    if (!activeClubId || !firebaseUser) return;
    const unsubDoc = onSnapshot(
      doc(db, 'constitutionDocs', activeClubId),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as ConstitutionDoc;
          setDocData(d);
          setTitle(d.title);
          setVersion(d.version);
          setEffectiveDate(d.effectiveDate || getLocalTodayIso());
          setBody(d.body);
        } else {
          setDocData(null);
        }
      },
      () => setDocData(null),
    );
    const unsubAcks = onSnapshot(
      query(collection(db, 'constitutionAcks'), where('clubId', '==', activeClubId), limit(300)),
      (snap) => setAcks(snap.docs.map((d) => d.data() as ConstitutionAck)),
      () => setAcks([]),
    );
    return () => {
      unsubDoc();
      unsubAcks();
    };
  }, [activeClubId, firebaseUser, isDemo, demoRichData]);

  const activeMembersCount = Math.max(1, members.filter((m) => m.status === MemberStatus.ACTIVE).length);
  const currentVersionAcks = docData ? acks.filter((a) => a.version === docData.version) : [];
  const myAck = docData && firebaseUser ? currentVersionAcks.find((a) => a.uid === firebaseUser.uid) : null;
  const pct = Math.min(100, Math.round((currentVersionAcks.length / activeMembersCount) * 100));

  const handleSave = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!activeClubId || !firebaseUser || !body.trim() || !version.trim()) {
      onToast('error', 'সংস্করণ ও গঠনতন্ত্রের মূল লেখা পূরণ করুন।');
      return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'constitutionDocs', activeClubId), {
        clubId: activeClubId,
        version: version.trim().slice(0, 40),
        title: (title.trim() || 'ক্লাবের গঠনতন্ত্র ও বিধিমালা').slice(0, 160),
        body: body.trim().slice(0, 20000),
        effectiveDate: effectiveDate || getLocalTodayIso(),
        updatedBy: firebaseUser.uid,
        updatedByName: (profile?.name || 'কমিটি').slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      setEditing(false);
      onToast('success', 'গঠনতন্ত্র সংরক্ষিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAcknowledge = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!activeClubId || !firebaseUser || !docData) return;
    setAckBusy(true);
    try {
      const safeVer = docData.version.replace(/[^a-zA-Z0-9._-]/g, '_');
      const ackId = `${activeClubId}_${firebaseUser.uid}_${safeVer}`.slice(0, 220);
      await setDoc(doc(db, 'constitutionAcks', ackId), {
        id: ackId,
        clubId: activeClubId,
        uid: firebaseUser.uid,
        memberName: (profile?.name || 'সদস্য').slice(0, 120),
        version: docData.version,
        ackAt: serverTimestamp(),
      });
      onToast('success', 'গঠনতন্ত্র সম্মতি সফলভাবে রেকর্ড হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setAckBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#47635A]">
          {docData ? (
            <>
              <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[#065F46] tabular-nums">
                সংস্করণ {toBanglaDigits(docData.version)}
              </span>
              <span className="tabular-nums">{formatDateUnified(docData.effectiveDate)}</span>
              <span className="tabular-nums">
                সম্মতি: {toBanglaDigits(currentVersionAcks.length)} ({toBanglaDigits(pct)}%)
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <FileCheck2 className="h-4 w-4 text-[#059669]" />
              <span>অপ্রকাশিত</span>
            </span>
          )}
        </div>
        {isCommittee && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] sm:text-sm"
          >
            <Pencil className="h-4 w-4" />
            <span>{editing ? 'বাতিল' : docData ? 'আপডেট করুন' : 'গঠনতন্ত্র লিখুন'}</span>
          </button>
        )}
      </div>

      {editing ? (
        <section className="list-card rounded-2xl p-4 space-y-3 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="শিরোনাম" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm sm:col-span-2" />
            <input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="সংস্করণ (যেমন: 1.0)" className="min-h-[44px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm" />
          </div>
          <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm sm:w-56" />
          <textarea rows={12} value={body} onChange={(e) => setBody(e.target.value)} placeholder="গঠনতন্ত্র লিখুন..." className="w-full rounded-xl border border-[#10231C]/12 bg-white px-3.5 py-3 text-sm leading-relaxed" />
          <button type="button" disabled={saving} onClick={() => void handleSave()} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white disabled:opacity-60">
            <Save className="h-4 w-4" />
            <span>{saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}</span>
          </button>
        </section>
      ) : !docData ? (
        <EmptyState
          icon={FileCheck2}
          title="গঠনতন্ত্র প্রকাশ করা হয়নি"
          ctaLabel={isCommittee ? 'গঠনতন্ত্র লিখুন' : undefined}
          onCtaClick={isCommittee ? () => setEditing(true) : undefined}
        />
      ) : (
        <div className="space-y-4">
          <article className="list-card rounded-2xl p-5 space-y-4">
            <div className="border-b border-[#10231C]/8 pb-3">
              <h2 className="text-lg font-bold text-[#065F46]">{docData.title}</h2>
              <p className="text-xs text-[#47635A]">সর্বশেষ হালনাগাদ: {docData.updatedByName}</p>
            </div>
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#10231C]">
              {docData.body}
            </div>
            <div className="border-t border-[#10231C]/8 pt-4">
              {myAck ? (
                <div className="inline-flex items-center gap-2 rounded-xl bg-[#ECFDF5] px-4 py-2.5 text-sm font-bold text-[#065F46]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>আপনি সংস্করণ {toBanglaDigits(docData.version)}-এ সম্মতি দিয়েছেন</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={ackBusy}
                  onClick={() => void handleAcknowledge()}
                  className="tap-scale inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#059669] px-5 text-sm font-bold text-white disabled:opacity-60"
                >
                  <FileCheck2 className="h-4 w-4" />
                  <span>{ackBusy ? 'সংরক্ষণ হচ্ছে…' : 'সম্মতি দিন'}</span>
                </button>
              )}
            </div>
          </article>

          {currentVersionAcks.length > 0 && (
            <section className="list-card rounded-2xl p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-[#10231C]">
                সম্মতি দিয়েছেন ({toBanglaDigits(currentVersionAcks.length)} জন)
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {currentVersionAcks.map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1 rounded-md bg-[#ECFDF5] px-2.5 py-1 text-xs font-semibold text-[#065F46]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>{a.memberName}</span>
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
