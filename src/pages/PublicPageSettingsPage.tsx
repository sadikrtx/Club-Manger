import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Award,
  CalendarHeart,
  ExternalLink,
  Eye,
  Globe,
  Images,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Users,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { BrandMark } from '../components/BrandMark';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useEvents } from '../context/EventsContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { getSaveErrorMessage } from '../lib/errors';
import { compressImageToDataUrl } from '../lib/image';
import { ROLE_META } from '../lib/roles';
import {
  COMMITTEE_ROLES,
  ClubRole,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';
import { AlbumVisibility, GalleryPhotoStatus } from '../types/gallery';
import { OWNER_CLUB_SLUG } from '../types/platform';

interface PublicPageSettingsPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function PublicPageSettingsPage({ onToast }: PublicPageSettingsPageProps) {
  const { firebaseUser, profile, clubProfile, clubLogoUrl } = useAuth();
  const { activeClub } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClub?.id);
  const { members, photoMap } = useMembers();
  const { events } = useEvents();
  const { awards, photos } = useGallery();

  const isManager =
    profile?.role === ClubRole.PRESIDENT ||
    profile?.role === ClubRole.GENERAL_SECRETARY;

  const slug = (activeClub?.slug || OWNER_CLUB_SLUG).toLowerCase();
  const [about, setAbout] = useState(
    (clubProfile as { description?: string } | null)?.description || '',
  );
  const [coverUrl, setCoverUrl] = useState('');
  const [publicSponsors, setPublicSponsors] = useState<Array<{ name: string; logoDataUrl?: string }>>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'publicClubPages', slug))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as { about?: string; coverUrl?: string };
        if (data.about && !about) setAbout(data.about);
        if (data.coverUrl) setCoverUrl(data.coverUrl);
      })
      .catch(() => {});

    getDocs(
      query(
        collection(db, 'fundraisingCampaigns'),
        where('clubId', '==', effectiveClubId),
        where('showOnPublicPage', '==', true),
      ),
    )
      .then((snap) => {
        if (!active) return;
        const list: Array<{ name: string; logoDataUrl?: string }> = [];
        snap.forEach((d) => {
          const data = d.data() as { sponsors?: Array<{ name: string; logoDataUrl?: string }> };
          (data.sponsors || []).forEach((s) => {
            if (s.name) list.push({ name: s.name, logoDataUrl: s.logoDataUrl || '' });
          });
        });
        setPublicSponsors(list.slice(0, 12));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [slug, effectiveClubId]);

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

  const publicGallery = photos
    .filter(
      (p) =>
        p.status === GalleryPhotoStatus.APPROVED &&
        p.albumVisibility === AlbumVisibility.ALL &&
        Boolean(p.thumbDataUrl),
    )
    .slice(0, 6)
    .map((p) => ({
      title: p.caption || 'ক্লাব মুহূর্ত',
      imageUrl: p.thumbDataUrl,
    }));

  const publicAchievements = awards.slice(0, 6).map((aw) => ({
    title: aw.title,
    recipientName: aw.recipientName,
    awardedDate: aw.awardedDate,
  }));

  const handleCoverPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 140000, 720);
      setCoverUrl(compressed);
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      e.target.value = '';
    }
  };

  const handlePublish = async () => {
    if (!firebaseUser || !profile) return;
    setBusy(true);
    try {
      await setDoc(
        doc(db, 'publicClubPages', slug),
        {
          slug,
          clubId: effectiveClubId,
          clubNameBn: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
          clubNameEn: clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN,
          district: activeClub?.district || '',
          about: about.trim().slice(0, 800),
          logoUrl: clubLogoUrl || '',
          coverUrl: coverUrl || '',
          committee: publicCommittee,
          upcomingEvents,
          gallery: publicGallery,
          achievements: publicAchievements,
          sponsors: publicSponsors,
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

  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#065F46]">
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
          className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-4 text-xs font-bold text-[#065F46]"
        >
          <ExternalLink className="h-4 w-4" />
          <span>লাইভ পেজ দেখুন</span>
        </a>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Editor */}
        <section className="list-card rounded-[24px] p-5 space-y-4 lg:col-span-6">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[#10231C]">
              কভার ব্যানার ছবি (ঐচ্ছিক)
            </label>
            {coverUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-[#10231C]/10">
                <img src={coverUrl} alt="কভার" className="h-36 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setCoverUrl('')}
                  className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-xl bg-white/90 px-2.5 py-1.5 text-xs font-bold text-rose-700 shadow"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  সরান
                </button>
              </div>
            ) : (
              <label className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#059669]/25 bg-[#ECFDF5]/40 p-3 text-center">
                <Upload className="h-5 w-5 text-[#059669]" />
                <span className="text-xs font-bold text-[#065F46]">
                  ক্লাবের কভার ছবি আপলোড করুন
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleCoverPick(e)}
                  className="sr-only"
                />
              </label>
            )}
          </div>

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
            <p>• ক্লাবের নাম, লোগো, কভার ছবি ও পরিচিতি</p>
            <p>• কমিটির {publicCommittee.length} জনের নাম, পদবি ও ছবি</p>
            <p>• আসন্ন {upcomingEvents.length}টি অনুষ্ঠান, {publicAchievements.length}টি অর্জন ও {publicGallery.length}টি ছবি</p>
            <p>• {publicSponsors.length} জন অনুমোদিত স্পন্সর ও অনলাইন সদস্য আবেদন ফর্ম</p>
            <p className="pt-1 font-bold text-rose-700">
              গোপন থাকবে: মোবাইল নম্বর, ইমেইল, ঠিকানা, তহবিলের টাকা, চ্যাট ও নোট।
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublish()}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            <UploadCloud className="h-5 w-5" />
            <span>{busy ? 'প্রকাশ হচ্ছে…' : 'পাবলিক পেজ প্রকাশ / আপডেট করুন'}</span>
          </button>
        </section>

        {/* Live Preview */}
        <section className="list-card rounded-[24px] p-5 space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-[#10231C]/8 pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#065F46]">
              <Eye className="h-4 w-4" />
              লাইভ প্রিভিউ
            </span>
            <span className="text-[11px] text-[#47635A]">দর্শকেরা যেমন দেখবেন</span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6]">
            {coverUrl && (
              <img src={coverUrl} alt="প্রিভিউ কভার" className="h-32 w-full object-cover" />
            )}
            <div className="p-4 text-center space-y-2 bg-white">
              <div className="flex justify-center">
                <BrandMark logoUrl={clubLogoUrl} size="sm" />
              </div>
              <h2 className="text-lg font-bold text-[#065F46]">{clubNameBn}</h2>
              <p className="text-xs leading-relaxed text-[#47635A]">
                {about.trim() || 'ক্লাব সম্পর্কে সংক্ষিপ্ত বিবরণ এখানে প্রদর্শিত হবে।'}
              </p>
              <span className="inline-flex rounded-xl bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white">
                নতুন সদস্য হিসেবে যোগ দিন
              </span>
            </div>

            <div className="space-y-3 p-4 text-xs">
              {publicCommittee.length > 0 && (
                <div className="rounded-xl bg-white p-3 space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold text-[#10231C]">
                    <Users className="h-3.5 w-3.5 text-[#059669]" />
                    কমিটি ({publicCommittee.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {publicCommittee.slice(0, 4).map((m, i) => (
                      <span key={i} className="rounded-lg bg-[#F3F6F5] px-2 py-1 text-[11px]">
                        {m.name} ({m.roleLabel})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {publicAchievements.length > 0 && (
                <div className="rounded-xl bg-white p-3 space-y-1">
                  <p className="flex items-center gap-1.5 font-bold text-[#10231C]">
                    <Award className="h-3.5 w-3.5 text-[#059669]" />
                    অর্জন ({publicAchievements.length})
                  </p>
                  {publicAchievements.slice(0, 2).map((a, i) => (
                    <p key={i} className="truncate text-[11px] text-[#47635A]">
                      • {a.title} — {a.recipientName}
                    </p>
                  ))}
                </div>
              )}

              {upcomingEvents.length > 0 && (
                <div className="rounded-xl bg-white p-3 space-y-1">
                  <p className="flex items-center gap-1.5 font-bold text-[#10231C]">
                    <CalendarHeart className="h-3.5 w-3.5 text-[#059669]" />
                    আসন্ন অনুষ্ঠান ({upcomingEvents.length})
                  </p>
                  {upcomingEvents.slice(0, 2).map((ev, i) => (
                    <p key={i} className="truncate text-[11px] text-[#47635A]">
                      • {ev.name} ({ev.date})
                    </p>
                  ))}
                </div>
              )}

              {publicGallery.length > 0 && (
                <div className="rounded-xl bg-white p-3 space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold text-[#10231C]">
                    <Images className="h-3.5 w-3.5 text-[#059669]" />
                    গ্যালারি ({publicGallery.length}টি ছবি)
                  </p>
                </div>
              )}

              {publicSponsors.length > 0 && (
                <div className="rounded-xl bg-white p-3 space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold text-[#10231C]">
                    <Sparkles className="h-3.5 w-3.5 text-[#059669]" />
                    স্পন্সর ({publicSponsors.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {publicSponsors.map((sp, i) => (
                      <span key={i} className="rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[11px] text-[#065F46]">
                        {sp.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
