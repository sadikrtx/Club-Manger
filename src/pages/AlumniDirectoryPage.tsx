import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  GraduationCap,
  HeartHandshake,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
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
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { usePlatform } from '../context/PlatformContext';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { COMMITTEE_ROLES, ClubRole } from '../types/club';

interface AlumniRecord {
  id: string;
  clubId: string;
  name: string;
  batchYear: string;
  memberNumber: string;
  profession: string;
  city: string;
  allowContact: boolean;
  contactPhone: string;
  email: string;
  bio: string;
  linkedMemberId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

interface AlumniDirectoryPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function AlumniDirectoryPage({ onToast }: AlumniDirectoryPageProps) {
  const { firebaseUser, profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { activeClubId } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClubId);

  const role = effectiveRole;
  const isCommittee = COMMITTEE_ROLES.includes(role);
  const isPresident = role === ClubRole.PRESIDENT;

  const [alumni, setAlumni] = useState<AlumniRecord[]>([]);
  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [batchYear, setBatchYear] = useState('');
  const [memberNumber, setMemberNumber] = useState('');
  const [profession, setProfession] = useState('');
  const [city, setCity] = useState('');
  const [allowContact, setAllowContact] = useState(true);
  const [contactPhone, setContactPhone] = useState('');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const qAl = query(
      collection(db, 'clubAlumni'),
      where('clubId', '==', effectiveClubId),
    );
    const unsub = onSnapshot(
      qAl,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as AlumniRecord)
          .sort((a, b) => b.batchYear.localeCompare(a.batchYear));
        setAlumni(list);
      },
      () => {},
    );
    return () => unsub();
  }, [effectiveClubId]);

  const batches = useMemo(
    () =>
      Array.from(new Set(alumni.map((a) => a.batchYear).filter(Boolean))).sort((a, b) =>
        b.localeCompare(a),
      ),
    [alumni],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alumni.filter((a) => {
      if (batchFilter !== 'all' && a.batchYear !== batchFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.profession.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.batchYear.includes(q)
      );
    });
  }, [alumni, search, batchFilter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !isCommittee) return;
    if (!name.trim() || !batchYear.trim()) {
      onToast('error', 'নাম এবং ব্যাচ/সাল লিখুন।');
      return;
    }
    setBusy(true);
    try {
      const ref = doc(collection(db, 'clubAlumni'));
      await setDoc(ref, {
        id: ref.id,
        clubId: effectiveClubId,
        name: name.trim().slice(0, 120),
        batchYear: batchYear.trim().slice(0, 20),
        memberNumber: memberNumber.trim().slice(0, 30),
        profession: profession.trim().slice(0, 120),
        city: city.trim().slice(0, 120),
        allowContact,
        contactPhone: contactPhone.trim().slice(0, 30),
        email: '',
        bio: bio.trim().slice(0, 500),
        linkedMemberId: '',
        createdBy: firebaseUser.uid,
        createdByName: (profile.name || 'কমিটি').slice(0, 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName('');
      setBatchYear('');
      setMemberNumber('');
      setProfession('');
      setCity('');
      setContactPhone('');
      setBio('');
      setFormOpen(false);
      onToast('success', 'প্রাক্তন সদস্য ডিরেক্টরিতে যুক্ত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: AlumniRecord) => {
    if (!isPresident) return;
    try {
      await deleteDoc(doc(db, 'clubAlumni', item.id));
      onToast('success', 'প্রাক্তন সদস্যের তথ্য সরানো হয়েছে।');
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
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#10231C]">প্রাক্তন সদস্য (অ্যালামনাই)</h1>
              <p className="text-xs text-[#47635A]">
                প্রাক্তন সদস্যদের ব্যাচভিত্তিক ডিরেক্টরি ও ক্লাব উন্নয়নে সহযোগিতার সেতুবন্ধন।
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/fundraising"
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3.5 text-xs font-bold text-[#065F46]"
            >
              <HeartHandshake className="h-4 w-4" />
              <span>ক্লাব তহবিলে অনুদান</span>
            </Link>
            {isCommittee && (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>যুক্ত করুন</span>
              </button>
            )}
          </div>
        </div>

        {alumni.length > 0 && (
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, পেশা বা শহর খুঁজুন…"
                className="min-h-[46px] w-full rounded-xl border border-[#10231C]/12 bg-white pl-10 pr-4 text-sm"
              />
            </div>
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="min-h-[46px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-sm font-semibold"
            >
              <option value="all">সব ব্যাচ/সাল</option>
              {batches.map((b) => (
                <option key={b} value={b}>
                  ব্যাচ {b}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="কোনো প্রাক্তন সদস্য যুক্ত করা হয়নি"
          description={
            isCommittee
              ? 'ক্লাবের প্রাক্তন ও প্রতিষ্ঠাকালীন সদস্যদের তথ্য এখানে সংরক্ষণ করুন।'
              : 'কমিটি প্রাক্তন সদস্যদের তালিকা যুক্ত করলে এখানে দেখতে পাবেন।'
          }
          ctaLabel={isCommittee ? 'প্রথম প্রাক্তন সদস্য যোগ করুন' : undefined}
          onCtaClick={isCommittee ? () => setFormOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article key={item.id} className="list-card rounded-[22px] p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#065F46]">
                    ব্যাচ {item.batchYear}
                  </span>
                  <h2 className="mt-1.5 truncate text-base font-bold text-[#10231C]">{item.name}</h2>
                  {item.profession && (
                    <p className="text-xs font-semibold text-[#47635A]">{item.profession}</p>
                  )}
                </div>
                {isPresident && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    aria-label="মুছুন"
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {item.city && (
                <p className="flex items-center gap-1.5 text-xs text-[#47635A]">
                  <MapPin className="h-3.5 w-3.5 text-[#059669]" />
                  <span>{item.city}</span>
                </p>
              )}

              {item.bio && (
                <p className="text-xs leading-relaxed text-[#47635A]">{item.bio}</p>
              )}

              {item.allowContact && item.contactPhone ? (
                <a
                  href={`tel:${item.contactPhone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 py-1.5 text-xs font-bold tabular-nums text-[#065F46]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>{item.contactPhone}</span>
                </a>
              ) : (
                <p className="text-[11px] text-[#47635A]">যোগাযোগ নম্বর গোপন রাখা হয়েছে</p>
              )}
            </article>
          ))}
        </div>
      )}

      <BottomSheet
        open={formOpen}
        onClose={() => !busy && setFormOpen(false)}
        title="প্রাক্তন সদস্য যুক্ত করুন"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-bold text-[#10231C]">নাম *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">ব্যাচ/সাল *</label>
              <input
                type="text"
                required
                value={batchYear}
                onChange={(e) => setBatchYear(e.target.value)}
                placeholder="2018"
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">পেশা / বর্তমান কাজ</label>
              <input
                type="text"
                value={profession}
                onChange={(e) => setProfession(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#10231C]">বর্তমান শহর/দেশ</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">মোবাইল নম্বর (ঐচ্ছিক)</label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#10231C]">
            <input
              type="checkbox"
              checked={allowContact}
              onChange={(e) => setAllowContact(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
            <span>সদস্যদের জন্য যোগাযোগ নম্বর দৃশ্যমান থাকবে</span>
          </label>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#10231C]">সংক্ষিপ্ত পরিচিতি</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[50px] w-full rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
