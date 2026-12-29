import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  Check,
  CheckSquare,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FolderOpen,
  Globe,
  HandCoins,
  ImagePlus,
  Plus,
  Save,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BrandMark } from '../BrandMark';
import { deriveClubMonogram } from '../../lib/clubBranding';
import {
  CLUB_THEME_PRESETS,
  compressImageToDataUrl,
  getClubThemePreset,
} from '../../lib/clubTheme';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { syncClubBrandEverywhere, syncPublicClubSnapshot } from '../../lib/publicClubSync';
import { ClubRole } from '../../types/club';
import { CLUB_TYPE_LABELS, type ClubType } from '../../types/platform';
import { HelpCircle, ShieldCheck } from 'lucide-react';
import { MonthlyRolePerformanceReport } from '../MonthlyRolePerformanceReport';
import { TenantRoleHistoryAndTransfer } from '../TenantRoleHistoryAndTransfer';
import { ROLE_META } from '../../lib/roles';
import type { TenantSectionSharedProps, TenantTab } from './tenantTypes';

interface Props extends TenantSectionSharedProps {
  mode: 'clubProfile' | 'publicPage' | 'help' | 'tools';
  qrDataUrl?: string;
  onSelectTab?: (tab: TenantTab) => void;
}

interface SimpleTask {
  id: string;
  clubId: string;
  title: string;
  assigneeName: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'in_progress' | 'done';
}

interface SimpleCampaign {
  id: string;
  clubId: string;
  title: string;
  description: string;
  targetAmount: number;
  deadline: string;
  status: 'active' | 'completed' | 'closed';
}

interface SimpleDocument {
  id: string;
  clubId?: string;
  title: string;
  urlOrNote: string;
  visibility: 'all' | 'committee';
}

export function TenantClubProfileAndToolsSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  members,
  qrDataUrl,
  onSelectTab: _onSelectTab,
  showNotice,
}: Props) {
  const isPresident = userRole === ClubRole.PRESIDENT;
  const canManage =
    isPresident || userRole === ClubRole.GENERAL_SECRETARY;

  // Club Profile edit state
  const [nameBn, setNameBn] = useState(club.nameBn);
  const [nameEn, setNameEn] = useState(club.nameEn);
  const [district, setDistrict] = useState(club.district);
  const [clubType, setClubType] = useState<ClubType>(club.clubType);
  const [mobile, setMobile] = useState(club.mobile || '');
  const [about, setAbout] = useState(club.about || '');
  const [foundedDate, setFoundedDate] = useState(club.foundedDate || '');
  const [themeColor, setThemeColor] = useState(club.themeColor || '#059669');
  const [logoDataUrl, setLogoDataUrl] = useState(club.logoDataUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Tools sub-tab state
  const [toolTab, setToolTab] = useState<'tasks' | 'fundraising' | 'vault'>('tasks');
  const [tasks, setTasks] = useState<SimpleTask[]>([]);
  const [campaigns, setCampaigns] = useState<SimpleCampaign[]>([]);
  const [docsList, setDocsList] = useState<SimpleDocument[]>([]);
  const [constitutionBody, setConstitutionBody] = useState('');
  const [constitutionVersion, setConstitutionVersion] = useState('১.০');

  // Task create
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDue, setTaskDue] = useState(getTodayIso());
  const [taskBusy, setTaskBusy] = useState(false);

  // Campaign create
  const [campTitle, setCampTitle] = useState('');
  const [campTarget, setCampTarget] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campBusy, setCampBusy] = useState(false);

  // Vault doc create
  const [docTitle, setDocTitle] = useState('');
  const [docNote, setDocNote] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [savingConst, setSavingConst] = useState(false);

  useEffect(() => {
    setNameBn(club.nameBn);
    setNameEn(club.nameEn);
    setDistrict(club.district);
    setClubType(club.clubType);
    setMobile(club.mobile || '');
    setAbout(club.about || '');
    setFoundedDate(club.foundedDate || '');
    setThemeColor(club.themeColor || '#059669');
    setLogoDataUrl(club.logoDataUrl || '');
  }, [club]);

  useEffect(() => {
    if (mode !== 'tools' || !club.id) return;
    const uTasks = onSnapshot(
      query(collection(db, 'clubTasks'), where('clubId', '==', club.id), limit(60)),
      (s) => setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SimpleTask, 'id'>) }))),
      () => setTasks([]),
    );
    const uCamp = onSnapshot(
      query(collection(db, 'fundraisingCampaigns'), where('clubId', '==', club.id), limit(30)),
      (s) => setCampaigns(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SimpleCampaign, 'id'>) }))),
      () => setCampaigns([]),
    );
    const uDocs = onSnapshot(
      query(collection(db, 'clubDocuments'), where('clubId', '==', club.id), limit(40)),
      (s) => setDocsList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SimpleDocument, 'id'>) }))),
      () => setDocsList([]),
    );
    const uConst = onSnapshot(
      doc(db, 'constitutionDocs', club.id),
      (s) => {
        if (s.exists()) {
          const data = s.data() as { body?: string; version?: string };
          setConstitutionBody(data.body || '');
          setConstitutionVersion(data.version || '১.০');
        }
      },
      () => {},
    );
    return () => {
      uTasks();
      uCamp();
      uDocs();
      uConst();
    };
  }, [mode, club.id]);

  const handleLogoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 360, 150000);
      setLogoDataUrl(compressed);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'লোগো প্রক্রিয়া করা যায়নি।');
    }
  };

  const handleSaveClubProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPresident || isReadOnly || !nameBn.trim() || !nameEn.trim()) return;
    setSavingProfile(true);
    try {
      const batch = writeBatch(db);
      const cleanNameBn = nameBn.trim().slice(0, 140);
      const cleanNameEn = nameEn.trim().slice(0, 120);
      const cleanDistrict = district.trim().slice(0, 100);
      const cleanTheme = getClubThemePreset(themeColor).hex;
      batch.update(doc(db, 'clubs', club.id), {
        nameBn: cleanNameBn,
        nameEn: cleanNameEn,
        district: cleanDistrict,
        clubType,
        mobile: mobile.trim().slice(0, 30),
        about: about.trim().slice(0, 2000),
        foundedDate: foundedDate.trim().slice(0, 30),
        themeColor: cleanTheme,
        hasLogo: Boolean(logoDataUrl),
        logoDataUrl,
        updatedAt: serverTimestamp(),
      });
      if (club.slug) {
        batch.set(
          doc(db, 'clubSlugs', club.slug),
          {
            slug: club.slug,
            clubId: club.id,
            clubNameBn: cleanNameBn,
            clubNameEn: cleanNameEn,
            district: cleanDistrict,
            clubType,
            hasLogo: Boolean(logoDataUrl),
            logoDataUrl,
            themeColor: cleanTheme,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
      await batch.commit();
      if (club.slug) {
        const brandRes = await syncClubBrandEverywhere({
          clubId: club.id,
          slug: club.slug,
          nameBn: cleanNameBn,
          nameEn: cleanNameEn,
          district: cleanDistrict,
          clubCode: club.clubCode,
          hasLogo: Boolean(logoDataUrl),
          logoDataUrl: logoDataUrl || '',
          updateClubDoc: false,
          updatedBy: uid,
          verifyPublicRead: true,
        });
        await syncPublicClubSnapshot({
          slug: club.slug,
          clubId: club.id,
          clubNameBn: cleanNameBn,
          clubNameEn: cleanNameEn,
          district: cleanDistrict,
          logoUrl: logoDataUrl || '',
          members,
          updatedBy: uid,
          createIfMissing: true,
        });
        if (!brandRes.verified) {
          showNotice('error', brandRes.error || 'পাবলিক পেজে লোগো যাচাই করা যায়নি।');
          return;
        }
      }
      showNotice('success', 'ক্লাব প্রোফাইল ও পাবলিক পেজ আপডেট হয়েছে!');
    } catch {
      showNotice('error', 'প্রোফাইল সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || isReadOnly || !taskTitle.trim()) return;
    setTaskBusy(true);
    try {
      const assignee = members.find((m) => m.id === taskAssigneeId);
      const ref = doc(collection(db, 'clubTasks'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: taskTitle.trim().slice(0, 160),
        description: '',
        assigneeMemberId: assignee?.id || '',
        assigneeUid: assignee?.uid || '',
        assigneeName: assignee?.name || 'কমিটি',
        dueDate: taskDue || '',
        priority: 'medium',
        status: 'todo',
        reminderSentAt: null,
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTaskTitle('');
      showNotice('success', 'নতুন কাজ যুক্ত হয়েছে।');
    } catch {
      showNotice('error', 'কাজ সংরক্ষণ করা যায়নি।');
    } finally {
      setTaskBusy(false);
    }
  };

  const handleAddCampaign = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPresident || isReadOnly || !campTitle.trim()) return;
    const target = Number(campTarget);
    if (!Number.isFinite(target) || target <= 0) {
      showNotice('error', 'সঠিক লক্ষ্যমাত্রা লিখুন।');
      return;
    }
    setCampBusy(true);
    try {
      const ref = doc(collection(db, 'fundraisingCampaigns'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: campTitle.trim().slice(0, 160),
        description: campDesc.trim().slice(0, 2000),
        targetAmount: target,
        fundId: 'main',
        deadline: '',
        status: 'active',
        showOnPublicPage: true,
        sponsors: [],
        createdBy: uid,
        createdByName: userName.slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCampTitle('');
      setCampTarget('');
      setCampDesc('');
      showNotice('success', 'ফান্ডরেইজিং ক্যাম্পেইন চালু হয়েছে।');
    } catch {
      showNotice('error', 'ক্যাম্পেইন তৈরি করা যায়নি।');
    } finally {
      setCampBusy(false);
    }
  };

  const handleAddVaultDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || isReadOnly || !docTitle.trim()) return;
    setDocBusy(true);
    try {
      const ref = doc(collection(db, 'clubDocuments'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        title: docTitle.trim().slice(0, 140),
        urlOrNote: docNote.trim().slice(0, 1000),
        visibility: 'all',
        archived: false,
        uploadedByUid: uid,
        uploadedByName: userName,
        createdAt: serverTimestamp(),
      });
      setDocTitle('');
      setDocNote('');
      showNotice('success', 'নথি ভল্টে সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'নথি সংরক্ষণ করা যায়নি।');
    } finally {
      setDocBusy(false);
    }
  };

  const handleSaveConstitution = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || isReadOnly || !constitutionBody.trim()) return;
    setSavingConst(true);
    try {
      await setDoc(doc(db, 'constitutionDocs', club.id), {
        clubId: club.id,
        version: constitutionVersion.trim().slice(0, 40) || '১.০',
        title: `${club.nameBn} — গঠনতন্ত্র ও নিয়মাবলি`.slice(0, 160),
        body: constitutionBody.trim().slice(0, 20000),
        effectiveDate: getTodayIso(),
        updatedBy: uid,
        updatedByName: userName.slice(0, 100),
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'ক্লাব গঠনতন্ত্র সংরক্ষিত হয়েছে।');
    } catch {
      showNotice('error', 'গঠনতন্ত্র সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingConst(false);
    }
  };

  if (mode === 'help') {
    const roleLabel = ROLE_META[userRole]?.label || 'সদস্য';
    return (
      <div className="space-y-4">
        <section className="glass-surface space-y-2 rounded-[22px] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <HelpCircle className="h-5 w-5 text-[#059669]" />
            <span>{canManage ? 'ক্লাব পরিচালনা সাহায্য ও সেটআপ নির্দেশিকা' : 'সদস্য সহায়তা ও নির্দেশিকা'}</span>
          </h2>
          <p className="text-xs text-[#47635A]">
            {club.nameBn}-এ আপনার বর্তমান পদ: <strong className="text-[#065F46]">{roleLabel}</strong>
          </p>
        </section>

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <article className="list-card space-y-1.5 rounded-[20px] p-4 text-xs">
            <h3 className="text-sm font-bold text-[#10231C]">১. সদস্য ও যোগদান প্রক্রিয়া</h3>
            <p className="leading-relaxed text-[#47635A]">
              নতুন সদস্য যোগ করতে "সদস্য" বা "পাবলিক ক্লাব পেজ" থেকে আমন্ত্রণ কোড ও QR শেয়ার করুন। কোনো সদস্য আবেদন করলে সভাপতি ও সাধারণ সম্পাদক "সদস্য আবেদন" থেকে অনুমোদন করবেন।
            </p>
          </article>
          <article className="list-card space-y-1.5 rounded-[20px] p-4 text-xs">
            <h3 className="text-sm font-bold text-[#10231C]">২. স্বচ্ছ তহবিল ও চাঁদা হিসাব</h3>
            <p className="leading-relaxed text-[#47635A]">
              প্রতিটি আয়, ব্যয় ও মাসিক চাঁদা "হিসাব ও চাঁদা" বিভাগে লিপিবদ্ধ হয়। সাধারণ সদস্যরা নিজেদের চাঁদার স্থিতি ও রসিদ দেখতে পারেন; সভাপতি ও কোষাধ্যক্ষ হিসাব পরিচালনা করেন।
            </p>
          </article>
          <article className="list-card space-y-1.5 rounded-[20px] p-4 text-xs">
            <h3 className="text-sm font-bold text-[#10231C]">৩. দায়িত্ব হস্তান্তর ও মাসিক রিপোর্ট</h3>
            <p className="leading-relaxed text-[#47635A]">
              ক্লাবের ডেটা অক্ষুণ্ণ রেখে সভাপতিসহ যেকোনো কমিটির পদ মাস-থেকে-মাস বদলানো যায়। সকল প্রাক্তন ও বর্তমান পদধারীর কাজ ও মাসিক রিপোর্ট ইতিহাসে সংরক্ষিত থাকে।
            </p>
          </article>
          <article className="list-card space-y-1.5 rounded-[20px] p-4 text-xs">
            <h3 className="text-sm font-bold text-[#10231C]">৪. সামাজিক ও ক্রীড়া সমন্বয়</h3>
            <p className="leading-relaxed text-[#47635A]">
              ক্রীড়া সম্পাদক ম্যাচ, টুর্নামেন্ট ও ক্রীড়া সরঞ্জাম পরিচালনা করেন; সমাজকল্যাণ সম্পাদক রক্তদাতা, ত্রাণ ও স্বেচ্ছাসেবক কার্যক্রম পরিচালনা করেন।
            </p>
          </article>
        </section>
      </div>
    );
  }

  if (mode === 'publicPage') {
    const publicUrl = `${window.location.origin}/c/${club.slug}`;
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="glass-surface space-y-4 rounded-[24px] p-5">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-[#059669]" />
            <h2 className="text-base font-bold text-[#10231C]">পাবলিক ক্লাব পেজ ও QR শেয়ার</h2>
          </div>
          <p className="text-xs leading-relaxed text-[#47635A]">
            এই লিংক বা QR কোড শেয়ার করলে এলাকাবাসী ও আগ্রহীরা <strong>{club.nameBn}</strong>-এর পরিচিতি দেখতে এবং সদস্য হিসেবে আবেদন করতে পারবেন।
          </p>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 font-mono text-xs text-[#065F46] break-all">
            {publicUrl}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard?.writeText(publicUrl).then(() =>
                  showNotice('success', 'পাবলিক পেজ লিংক কপি হয়েছে।'),
                )
              }
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>লিংক কপি করুন</span>
            </button>
            <Link
              to={`/c/${club.slug}`}
              target="_blank"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-4 text-xs font-bold text-[#065F46]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>পাবলিক পেজ দেখুন</span>
            </Link>
          </div>
        </section>

        <section className="glass-surface flex flex-col items-center justify-center space-y-3 rounded-[24px] p-5">
          {qrDataUrl && (
            <div className="rounded-2xl border border-[#10231C]/10 bg-white p-4">
              <img src={qrDataUrl} alt="পাবলিক পেজ QR" className="h-44 w-44" />
            </div>
          )}
          <p className="text-center text-xs font-semibold text-[#47635A]">
            স্ক্যান করলেই সরাসরি {club.nameBn}-এর পাবলিক পেজ ও আবেদন ফর্ম খুলবে
          </p>
        </section>
      </div>
    );
  }

  if (mode === 'clubProfile') {
    if (!canManage) {
      const committeeList = members.filter((m) => m.status === 'active' && m.role !== ClubRole.MEMBER);
      return (
        <div className="space-y-5">
          <section className="glass-surface space-y-4 rounded-[24px] p-5">
            <div className="flex flex-wrap items-center gap-3.5">
              <BrandMark
                logoUrl={club.logoDataUrl || undefined}
                monogram={deriveClubMonogram(club.nameEn, club.nameBn)}
                size="md"
              />
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[#10231C]">{club.nameBn}</h2>
                <p className="text-xs text-[#47635A]">
                  {club.nameEn} · {club.district} · {CLUB_TYPE_LABELS[club.clubType]}
                </p>
              </div>
            </div>
            {club.about && <p className="text-sm leading-relaxed text-[#47635A]">{club.about}</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="list-card rounded-xl p-3">
                <p className="text-[11px] font-semibold text-[#47635A]">মোট সক্রিয় সদস্য</p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#065F46]">
                  {toBanglaDigits(members.filter((m) => m.status === 'active').length)} জন
                </p>
              </div>
              <div className="list-card rounded-xl p-3">
                <p className="text-[11px] font-semibold text-[#47635A]">মাসিক চাঁদার হার</p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#059669]">
                  ৳{toBanglaDigits(club.chandaAmount || 0)}
                </p>
              </div>
              <div className="list-card col-span-2 rounded-xl p-3 sm:col-span-1">
                <p className="text-[11px] font-semibold text-[#47635A]">প্রতিষ্ঠাকাল</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#10231C]">{club.foundedDate || '—'}</p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[#10231C]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                <span>বর্তমান নির্বাহী কমিটি</span>
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {committeeList.map((m) => (
                  <div key={m.id} className="list-card rounded-xl px-3.5 py-2.5 text-xs">
                    <p className="font-bold text-[#10231C]">{m.name}</p>
                    <p className="text-[#059669] font-semibold">{ROLE_META[m.role]?.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <TenantRoleHistoryAndTransfer
            club={club}
            members={members}
            isPresident={false}
            onNotice={showNotice}
          />
          <MonthlyRolePerformanceReport
            clubId={club.id}
            clubNameBn={club.nameBn}
          />
        </div>
      );
    }

    const publicUrl = `${window.location.origin}/c/${club.slug}`;
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.85fr]">
          <form onSubmit={handleSaveClubProfile} className="glass-surface space-y-4 rounded-[24px] p-5">
            <div className="flex items-center gap-3">
              <BrandMark
                logoUrl={logoDataUrl || undefined}
                monogram={deriveClubMonogram(nameEn, nameBn)}
                size="md"
              />
              <div>
                <h2 className="text-base font-bold text-[#10231C]">ক্লাব প্রোফাইল ও ব্র্যান্ডিং</h2>
                <p className="text-xs text-[#47635A]">
                  {isPresident
                    ? 'ক্লাবের নাম, লোগো, রঙ ও পরিচিতি এখান থেকে হালনাগাদ করুন'
                    : 'ক্লাবের তথ্য ও পরিচিতি (সম্পাদনা শুধু সভাপতির জন্য)'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">ক্লাবের নাম (বাংলা)</label>
                <input
                  type="text"
                  disabled={!isPresident}
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">ক্লাবের নাম (ইংরেজি)</label>
                <input
                  type="text"
                  disabled={!isPresident}
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">এলাকা / জেলা</label>
                <input
                  type="text"
                  disabled={!isPresident}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">ক্লাবের ধরন</label>
                <select
                  disabled={!isPresident}
                  value={clubType}
                  onChange={(e) => setClubType(e.target.value as ClubType)}
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm disabled:bg-slate-50"
                >
                  {(Object.keys(CLUB_TYPE_LABELS) as ClubType[]).map((k) => (
                    <option key={k} value={k}>
                      {CLUB_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">যোগাযোগ মোবাইল</label>
                <input
                  type="tel"
                  disabled={!isPresident}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#47635A]">প্রতিষ্ঠার তারিখ / সাল</label>
                <input
                  type="text"
                  disabled={!isPresident}
                  value={foundedDate}
                  onChange={(e) => setFoundedDate(e.target.value)}
                  placeholder="যেমন: ২০২৪"
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#47635A]">ক্লাব পরিচিতি</label>
              <textarea
                rows={3}
                disabled={!isPresident}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="আপনার ক্লাবের লক্ষ্য, উদ্দেশ্য ও কার্যক্রম লিখুন…"
                className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm disabled:bg-slate-50"
              />
            </div>

            {isPresident && !isReadOnly && (
              <>
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-[#47635A]">থিম রঙ ও লোগো</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {CLUB_THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setThemeColor(preset.hex)}
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-white ${
                          themeColor.toLowerCase() === preset.hex.toLowerCase()
                            ? 'border-[#10231C] scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                        title={preset.label}
                      >
                        {themeColor.toLowerCase() === preset.hex.toLowerCase() && <Check className="h-4 w-4" />}
                      </button>
                    ))}
                    <label className="ml-2 inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs font-bold text-[#065F46]">
                      <ImagePlus className="h-4 w-4" />
                      <span>লোগো পরিবর্তন</span>
                      <input type="file" accept="image/*" onChange={handleLogoFile} className="hidden" />
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="tap-scale inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingProfile ? 'সংরক্ষণ হচ্ছে…' : 'প্রোফাইল সংরক্ষণ করুন'}</span>
                </button>
              </>
            )}
          </form>

          {/* Public Page & Invite Card */}
          <section className="glass-surface space-y-4 rounded-[24px] p-5">
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-[#059669]" />
              <h2 className="text-base font-bold text-[#10231C]">পাবলিক পোর্টাল ও QR</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#47635A]">
              এই লিংক বা QR কোড শেয়ার করলে যেকোনো নতুন মানুষ আপনার ক্লাবের তথ্য দেখতে ও সদস্য হওয়ার আবেদন করতে পারবেন।
            </p>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 font-mono text-xs text-[#065F46] break-all">
              {publicUrl}
            </div>
            {qrDataUrl && (
              <div className="flex justify-center rounded-2xl border border-[#10231C]/10 bg-white p-4">
                <img src={qrDataUrl} alt="পাবলিক পেজ QR" className="h-40 w-40" />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void navigator.clipboard?.writeText(publicUrl).then(() =>
                    showNotice('success', 'পাবলিক পেজ লিংক কপি হয়েছে।'),
                  )
                }
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>লিংক কপি</span>
              </button>
              <Link
                to={`/c/${club.slug}`}
                target="_blank"
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-4 text-xs font-bold text-[#065F46]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>দেখুন</span>
              </Link>
            </div>
          </section>
        </div>

        <TenantRoleHistoryAndTransfer
          club={club}
          members={members}
          isPresident={isPresident}
          onNotice={showNotice}
        />
        <MonthlyRolePerformanceReport
          clubId={club.id}
          clubNameBn={club.nameBn}
        />
      </div>
    );
  }

  // TOOLS HUB (Tasks, Fundraising, Vault & Constitution)
  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'tasks' as const, label: 'কাজ ও দায়িত্ব', icon: CheckSquare },
          { id: 'fundraising' as const, label: 'ফান্ডরেইজিং ক্যাম্পেইন', icon: HandCoins },
          { id: 'vault' as const, label: 'নথি ভল্ট ও গঠনতন্ত্র', icon: FolderOpen },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setToolTab(item.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold ${
                toolTab === item.id
                  ? 'border-[#059669] bg-[#059669] text-white'
                  : 'border-[#065F46]/15 bg-white text-[#47635A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {toolTab === 'tasks' && (
        <div className="space-y-4">
          {canManage && !isReadOnly && (
            <form onSubmit={handleAddTask} className="glass-surface space-y-3 rounded-[24px] p-5">
              <h3 className="text-base font-bold text-[#10231C]">সদস্যকে নতুন কাজ দিন</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="কাজের বিবরণ *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
                />
                <select
                  value={taskAssigneeId}
                  onChange={(e) => setTaskAssigneeId(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                >
                  <option value="">দায়িত্বপ্রাপ্ত নির্বাচন</option>
                  {members.filter((m) => m.status === 'active').map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={taskBusy || !taskTitle.trim()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{taskBusy ? 'সংরক্ষণ হচ্ছে…' : 'কাজ যোগ করুন'}</span>
              </button>
            </form>
          )}
          <section className="space-y-2">
            {tasks.length === 0 ? (
              <div className="glass-surface rounded-[24px] p-8 text-center">
                <ClipboardCheck className="mx-auto h-9 w-9 text-[#059669]/50" />
                <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো কাজ বণ্টন করা হয়নি</p>
              </div>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="list-card flex flex-wrap items-center justify-between gap-2 rounded-2xl p-4 text-xs">
                  <div>
                    <p className="text-sm font-bold text-[#10231C]">{t.title}</p>
                    <p className="text-[#47635A]">
                      দায়িত্ব: {t.assigneeName} {t.dueDate ? `· শেষ তারিখ: ${t.dueDate}` : ''}
                    </p>
                  </div>
                  {canManage && !isReadOnly ? (
                    <button
                      type="button"
                      onClick={() =>
                        void updateDoc(doc(db, 'clubTasks', t.id), {
                          status: t.status === 'done' ? 'todo' : 'done',
                          updatedAt: serverTimestamp(),
                        })
                      }
                      className={`rounded-xl px-3 py-1.5 font-bold ${
                        t.status === 'done'
                          ? 'bg-emerald-100 text-[#065F46]'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {t.status === 'done' ? 'সম্পন্ন ✓' : 'চলমান (সম্পন্ন করুন)'}
                    </button>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-[#065F46]">
                      {t.status === 'done' ? 'সম্পন্ন' : 'চলমান'}
                    </span>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {toolTab === 'fundraising' && (
        <div className="space-y-4">
          {isPresident && !isReadOnly && (
            <form onSubmit={handleAddCampaign} className="glass-surface space-y-3 rounded-[24px] p-5">
              <h3 className="text-base font-bold text-[#10231C]">নতুন ফান্ডরেইজিং ক্যাম্পেইন</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={campTitle}
                  onChange={(e) => setCampTitle(e.target.value)}
                  placeholder="ক্যাম্পেইনের নাম *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <input
                  type="number"
                  value={campTarget}
                  onChange={(e) => setCampTarget(e.target.value)}
                  placeholder="লক্ষ্যমাত্রা (৳) *"
                  className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={campDesc}
                onChange={(e) => setCampDesc(e.target.value)}
                placeholder="উদ্দেশ্য ও বিবরণ…"
                className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
              />
              <button
                type="submit"
                disabled={campBusy}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>ক্যাম্পেইন চালু করুন</span>
              </button>
            </form>
          )}
          <section className="space-y-2.5">
            {campaigns.length === 0 ? (
              <div className="glass-surface rounded-[24px] p-8 text-center">
                <HandCoins className="mx-auto h-9 w-9 text-[#059669]/50" />
                <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো ফান্ডরেইজিং ক্যাম্পেইন নেই</p>
              </div>
            ) : (
              campaigns.map((c) => (
                <article key={c.id} className="list-card rounded-[22px] p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#10231C]">{c.title}</h4>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      লক্ষ্য: ৳{toBanglaDigits(c.targetAmount)}
                    </span>
                  </div>
                  {c.description && <p className="text-xs text-[#47635A]">{c.description}</p>}
                </article>
              ))
            )}
          </section>
        </div>
      )}

      {toolTab === 'vault' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            {canManage && !isReadOnly && (
              <form onSubmit={handleAddVaultDoc} className="glass-surface space-y-3 rounded-[24px] p-5">
                <h3 className="text-base font-bold text-[#10231C]">ডকুমেন্ট ভল্টে নথি যোগ</h3>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="নথির শিরোনাম *"
                  className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
                <textarea
                  rows={2}
                  value={docNote}
                  onChange={(e) => setDocNote(e.target.value)}
                  placeholder="গুগল ড্রাইভ লিংক বা নোট…"
                  className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={docBusy || !docTitle.trim()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>ভল্টে সংরক্ষণ</span>
                </button>
              </form>
            )}
            <section className="glass-surface space-y-2 rounded-[24px] p-5">
              <h4 className="text-sm font-bold text-[#10231C]">সংরক্ষিত নথি ({toBanglaDigits(docsList.length)})</h4>
              {docsList.length === 0 ? (
                <p className="text-xs text-[#47635A]">কোনো নথি যোগ হয়নি।</p>
              ) : (
                docsList.map((d) => (
                  <div key={d.id} className="rounded-xl border border-[#10231C]/10 bg-white p-3 text-xs">
                    <p className="font-bold text-[#10231C]">{d.title}</p>
                    {d.urlOrNote && <p className="mt-0.5 text-[#47635A] break-all">{d.urlOrNote}</p>}
                  </div>
                ))
              )}
            </section>
          </div>

          <form onSubmit={handleSaveConstitution} className="glass-surface space-y-3 rounded-[24px] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                <BookOpen className="h-5 w-5 text-[#059669]" />
                <span>ক্লাব গঠনতন্ত্র ও নিয়মাবলি</span>
              </h3>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                সংস্করণ {constitutionVersion}
              </span>
            </div>
            <textarea
              rows={8}
              disabled={!canManage || isReadOnly}
              value={constitutionBody}
              onChange={(e) => setConstitutionBody(e.target.value)}
              placeholder="আপনার ক্লাবের গঠনতন্ত্র ও সদস্যদের আচরণবিধি লিখুন…"
              className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-xs leading-relaxed disabled:bg-slate-50"
            />
            {canManage && !isReadOnly && (
              <button
                type="submit"
                disabled={savingConst}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white"
              >
                <Building2 className="h-4 w-4" />
                <span>{savingConst ? 'সংরক্ষণ হচ্ছে…' : 'গঠনতন্ত্র সংরক্ষণ'}</span>
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
