import { useState } from 'react';
import { ExternalLink, Globe, ShieldAlert, UploadCloud } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { getSaveErrorMessage } from '../lib/errors';
import { ROLE_META } from '../lib/roles';
import {
  COMMITTEE_ROLES,
  ClubRole,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import { OWNER_CLUB_SLUG } from '../types/platform';

interface PublicPageSettingsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function PublicPageSettingsPage({ onToast }: PublicPageSettingsPageProps) {
  const { firebaseUser, profile, clubProfile, clubLogoUrl } = useAuth();
  const { activeClub } = usePlatform();
  const { members, photoMap } = useMembers();
  const { events } = useEvents();

  const isManager =
    profile?.role === ClubRole.PRESIDENT ||
    profile?.role === ClubRole.GENERAL_SECRETARY;

  const slug = (activeClub?.slug || OWNER_CLUB_SLUG).toLowerCase();
  const [about, setAbout] = useState(
    (clubProfile as { description?: string } | null)?.description || '',
  );
  const [busy, setBusy] = useState(false);

  if (!isManager) {
    return (
      <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">
          শুধু সভাপতি ও সাধারণ সম্পাদকের জন্য
        </h2>
      </div>
    );
  }

  // Strictly sanitized public-only snapshot (ZERO mobile, email, address, money, chat, notes)
  const publicCommittee = members
    .filter((m) => m.status === MemberStatus.ACTIVE && COMMITTEE_ROLES.includes(m.role))
    .map((m) => ({
      name: m.name,
      roleLabel: ROLE_META[m.role]?.label || 'কমিটি',
      photoUrl: m.hasPhoto && photoMap[m.id] ? photoMap[m.id] : '',
    }));

  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingEvents = events
    .filter((ev) => (ev.date || '') >= todayIso)
    .slice(0, 6)
    .map((ev) => ({
      name: ev.name,
      date: ev.date || '',
      place: ev.place || '',
    }));

  const handlePublish = async () => {
    if (!firebaseUser || !profile) return;
    setBusy(true);
    try {
      await setDoc(
        doc(db, 'publicClubPages', slug),
        {
          slug,
          clubId: activeClub?.id || OWNER_CLUB_SLUG,
          clubNameBn: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
          clubNameEn: clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN,
          district: activeClub?.district || '',
          about: about.trim().slice(0, 800),
          logoUrl: clubLogoUrl || '',
          committee: publicCommittee,
          upcomingEvents,
          gallery: [],
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      void logClubAudit({
        action: 'public_page_published',
        category: 'public_page',
        targetId: slug,
        targetName: slug,
        summary: `পাবলিক ক্লাব পেজ (/c/${slug}) আপডেট হয়েছে (${publicCommittee.length} কমিটি, ${upcomingEvents.length} অনুষ্ঠান)`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
      });
      onToast('success', 'পাবলিক ক্লাব পেজ সফলভাবে প্রকাশিত হয়েছে!');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
            <Globe className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">পাবলিক ক্লাব পেজ</h1>
            <p className="text-xs text-[#47635A]">
              কোনো ব্যক্তিগত তথ্য (মোবাইল, ইমেইল, ঠিকানা, টাকা বা চ্যাট) কখনো প্রকাশ হয় না।
            </p>
          </div>
        </div>
        <a
          href={`/c/${slug}`}
          target="_blank"
          rel="noreferrer"
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-4 text-xs font-bold text-[#065F46]"
        >
          <ExternalLink className="h-4 w-4" />
          <span>/c/{slug} দেখুন</span>
        </a>
      </section>

      <section className="list-card rounded-[24px] p-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
            ক্লাব সম্পর্কে (পাবলিক বিবরণ)
          </label>
          <textarea
            rows={4}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            placeholder="ক্লাবের লক্ষ্য, কার্যক্রম ও পরিচিতি সংক্ষেপে লিখুন…"
            className="w-full rounded-2xl border border-[#10231C]/15 bg-white px-4 py-3 text-sm"
          />
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-[#065F46] space-y-1">
          <p className="font-bold">যা প্রকাশিত হবে (নিরাপদ তথ্যমাত্র):</p>
          <p>• ক্লাবের নাম, লোগো ও পরিচিতি</p>
          <p>• কমিটির {publicCommittee.length} জনের নাম, পদবি ও ছবি</p>
          <p>• আসন্ন {upcomingEvents.length}টি অনুষ্ঠানের নাম, তারিখ ও স্থান</p>
          <p className="pt-1 font-bold text-rose-700">
            গোপন থাকবে: মোবাইল নম্বর, ইমেইল, ঠিকানা, তহবিলের টাকা, চ্যাট ও নোট।
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handlePublish()}
          className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
        >
          <UploadCloud className="h-5 w-5" />
          <span>{busy ? 'প্রকাশ হচ্ছে…' : 'পাবলিক পেজ প্রকাশ / আপডেট করুন'}</span>
        </button>
      </section>
    </div>
  );
}
