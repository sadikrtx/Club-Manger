import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Award,
  CalendarHeart,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Images,
  QrCode,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Users,
} from 'lucide-react';
import QRCode from 'qrcode';
import { collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { BrandMark } from '../components/BrandMark';
import { ClubInviteTools } from '../components/ClubInviteTools';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useEvents } from '../context/EventsContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { deriveClubMonogram } from '../lib/clubBranding';
import { getSaveErrorMessage } from '../lib/errors';
import { getLocalTodayIso, toBanglaDigits } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { syncPublicClubSnapshot } from '../lib/publicClubSync';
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
  const { effectiveRole } = useRoleView();
  const { activeClub, isOwnerClubActive } = usePlatform();
  const effectiveClubId = resolveEffectiveClubId(activeClub?.id);
  const { members, photoMap } = useMembers();
  const { events } = useEvents();
  const { awards, photos } = useGallery();

  const isManager =
    effectiveRole === ClubRole.PRESIDENT ||
    effectiveRole === ClubRole.GENERAL_SECRETARY;

  const slug = (activeClub?.slug || (isOwnerClubActive ? OWNER_CLUB_SLUG : '')).toLowerCase();
  const [about, setAbout] = useState(
    (clubProfile as { description?: string } | null)?.description || '',
  );
  const [coverUrl, setCoverUrl] = useState('');
  const [publicSponsors, setPublicSponsors] = useState<Array<{ name: string; logoDataUrl?: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [slugClubCode, setSlugClubCode] = useState('');
  const [publicClubCode, setPublicClubCode] = useState('');
  const [publishedMeta, setPublishedMeta] = useState<{
    loaded: boolean;
    committeeCount: number;
    committeeSig: string;
    memberCount: number;
  }>({ loaded: false, committeeCount: 0, committeeSig: '', memberCount: 0 });
  const autoSyncSigRef = useRef<string>('');
  const resolvedClubCode =
    publicClubCode || slugClubCode || (activeClub?.clubCode || '').trim().toUpperCase();

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/c/${slug}`
      : `https://clubmanager-bd.web.app/c/${slug}`;

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(publicUrl, {
      width: 480,
      margin: 2,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [publicUrl]);

  const handleCopyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      onToast('success', 'পাবলিক পেজের লিংক কপি হয়েছে।');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onToast('error', 'লিংক কপি করা যায়নি।');
    }
  };

  const handleDownloadQrPoster = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = resolvedClubCode ? 980 : 900;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#065F46';
    ctx.fillRect(0, 0, canvas.width, 190);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN, 360, 96);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#D1FAE5';
    ctx.fillText('স্ক্যান করে ক্লাবের পাবলিক পেজ দেখুন ও আবেদন করুন', 360, 142);

    const img = new Image();
    img.onload = () => {
      ctx.strokeStyle = '#A7F3D0';
      ctx.lineWidth = 4;
      ctx.strokeRect(140, 250, 440, 440);
      ctx.drawImage(img, 160, 270, 400, 400);
      let textY = 760;
      if (resolvedClubCode) {
        ctx.fillStyle = '#ECFDF5';
        ctx.fillRect(190, 725, 340, 68);
        ctx.fillStyle = '#065F46';
        ctx.font = 'bold 30px monospace';
        ctx.fillText(`CODE: ${resolvedClubCode}`, 360, 769);
        textY = 845;
      }
      ctx.fillStyle = '#10231C';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(publicUrl.replace(/^https?:\/\//, ''), 360, textY);
      ctx.fillStyle = '#47635A';
      ctx.font = '18px sans-serif';
      ctx.fillText('নিরাপদ পাবলিক ক্লাব পেজ', 360, textY + 48);
      const a = document.createElement('a');
      a.download = `${slug}-qr-poster.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      onToast('success', 'QR পোস্টার ডাউনলোড হয়েছে।');
    };
    img.src = qrDataUrl;
  };

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'publicClubPages', slug))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as {
          about?: string;
          coverUrl?: string;
          committee?: Array<{ name: string; roleLabel: string }>;
          memberCount?: number;
        };
        if (data.about && !about) setAbout(data.about);
        if (data.coverUrl) setCoverUrl(data.coverUrl);
        const pubList = Array.isArray(data.committee) ? data.committee : [];
        const sig = pubList
          .map((m) => `${(m.name || '').trim()}|${(m.roleLabel || '').trim()}`)
          .sort()
          .join('||');
        setPublishedMeta({
          loaded: true,
          committeeCount: pubList.length,
          committeeSig: sig,
          memberCount: Number(data.memberCount || 0),
        });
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

  useEffect(() => {
    setSlugClubCode('');
    setPublicClubCode('');
    if (!slug) return;
    const unsubSlug = onSnapshot(
      doc(db, 'clubSlugs', slug),
      (snap) => {
        if (!snap.exists()) {
          setSlugClubCode('');
          return;
        }
        const data = snap.data() as { clubId?: string; clubCode?: string };
        const matchesClub = !data.clubId || !effectiveClubId || data.clubId === effectiveClubId;
        setSlugClubCode(matchesClub ? String(data.clubCode || '').trim().toUpperCase() : '');
      },
      () => {},
    );
    const unsubPub = onSnapshot(
      doc(db, 'publicClubPages', slug),
      (snap) => {
        if (!snap.exists()) {
          setPublicClubCode('');
          return;
        }
        const data = snap.data() as { clubId?: string; clubCode?: string };
        const matchesClub = !data.clubId || !effectiveClubId || data.clubId === effectiveClubId;
        setPublicClubCode(matchesClub ? String(data.clubCode || '').trim().toUpperCase() : '');
      },
      () => {},
    );
    return () => {
      unsubSlug();
      unsubPub();
    };
  }, [slug, effectiveClubId]);

  useEffect(() => {
    if (!isManager || !publishedMeta.loaded || !firebaseUser?.uid || !slug) return;
    const currentCommittee = members
      .filter((m) => m.status === MemberStatus.ACTIVE && COMMITTEE_ROLES.includes(m.role))
      .sort((a, b) => COMMITTEE_ROLES.indexOf(a.role) - COMMITTEE_ROLES.indexOf(b.role))
      .map((m) => ({
        name: m.name,
        roleLabel: ROLE_META[m.role]?.label || 'কমিটি',
      }));
    const currentSig = currentCommittee
      .map((m) => `${(m.name || '').trim()}|${(m.roleLabel || '').trim()}`)
      .sort()
      .join('||');
    const currentActiveCount = members.filter((m) => m.status === MemberStatus.ACTIVE).length;
    const needsSync =
      publishedMeta.committeeCount !== currentCommittee.length ||
      publishedMeta.committeeSig !== currentSig ||
      publishedMeta.memberCount !== currentActiveCount;
    const syncKey = `${slug}:${currentCommittee.length}:${currentActiveCount}:${currentSig}`;
    if (!needsSync || autoSyncSigRef.current === syncKey) return;
    autoSyncSigRef.current = syncKey;
    void syncPublicClubSnapshot({
      slug,
      clubId: effectiveClubId,
      clubNameBn: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
      clubNameEn: clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN,
      district: activeClub?.district || '',
      members,
      photoMap,
      updatedBy: firebaseUser.uid,
    }).then(() => {
      setPublishedMeta({
        loaded: true,
        committeeCount: currentCommittee.length,
        committeeSig: currentSig,
        memberCount: currentActiveCount,
      });
    });
  }, [
    isManager,
    publishedMeta.loaded,
    publishedMeta.committeeCount,
    publishedMeta.committeeSig,
    publishedMeta.memberCount,
    firebaseUser?.uid,
    slug,
    effectiveClubId,
    clubProfile?.nameBn,
    clubProfile?.nameEn,
    activeClub?.district,
    members,
    photoMap,
  ]);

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
    .sort((a, b) => COMMITTEE_ROLES.indexOf(a.role) - COMMITTEE_ROLES.indexOf(b.role))
    .map((m) => ({
      name: m.name,
      roleLabel: ROLE_META[m.role]?.label || 'কমিটি',
      photoUrl: m.hasPhoto && photoMap[m.id] ? photoMap[m.id] : '',
    }));

  const todayIso = getLocalTodayIso();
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
          memberCount: members.filter((m) => m.status === MemberStatus.ACTIVE).length,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await setDoc(
        doc(db, 'clubSlugs', slug),
        {
          memberCount: members.filter((m) => m.status === MemberStatus.ACTIVE).length,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ).catch(() => {});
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
      setPublishedMeta({
        loaded: true,
        committeeCount: publicCommittee.length,
        committeeSig: publicCommittee
          .map((m) => `${(m.name || '').trim()}|${(m.roleLabel || '').trim()}`)
          .sort()
          .join('||'),
        memberCount: members.filter((m) => m.status === MemberStatus.ACTIVE).length,
      });
      onToast('success', 'পাবলিক ক্লাব পেজ সফলভাবে প্রকাশিত হয়েছে!');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const clubNameBn = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const activeMemberCount = members.filter((m) => m.status === MemberStatus.ACTIVE).length;
  const liveCommitteeSig = publicCommittee
    .map((m) => `${(m.name || '').trim()}|${(m.roleLabel || '').trim()}`)
    .sort()
    .join('||');
  const hasUnpublishedCommitteeDiff =
    publishedMeta.loaded &&
    (publishedMeta.committeeCount !== publicCommittee.length ||
      publishedMeta.committeeSig !== liveCommitteeSig ||
      publishedMeta.memberCount !== activeMemberCount);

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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyPublicLink()}
            className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            {copiedLink ? <Check className="h-4 w-4 text-[#059669]" /> : <Copy className="h-4 w-4 text-[#059669]" />}
            <span>{copiedLink ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
          </button>
          <a
            href={`/c/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-4 text-xs font-bold text-[#065F46]"
          >
            <ExternalLink className="h-4 w-4" />
            <span>লাইভ পেজ দেখুন</span>
          </a>
        </div>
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
            <p>• কমিটির {toBanglaDigits(publicCommittee.length)} জনের নাম, পদবি ও ছবি</p>
            <p>• আসন্ন {toBanglaDigits(upcomingEvents.length)}টি অনুষ্ঠান, {toBanglaDigits(publicAchievements.length)}টি অর্জন ও {toBanglaDigits(publicGallery.length)}টি ছবি</p>
            <p>• {toBanglaDigits(publicSponsors.length)} জন অনুমোদিত স্পন্সর ও অনলাইন সদস্য আবেদন ফর্ম</p>
            <p className="pt-1 font-bold text-rose-700">
              গোপন থাকবে: মোবাইল নম্বর, ইমেইল, ঠিকানা, তহবিলের টাকা, চ্যাট ও নোট।
            </p>
          </div>

          {hasUnpublishedCommitteeDiff && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950">
              পাবলিক পেজে প্রকাশিত তথ্য বর্তমান প্রিভিউয়ের সাথে মিলছে না (প্রকাশিত কমিটি:{' '}
              {toBanglaDigits(publishedMeta.committeeCount)} জন · বর্তমান প্রিভিউ:{' '}
              {toBanglaDigits(publicCommittee.length)} জন)। লাইভ পেজ সিঙ্ক করতে নিচের বোতামে চাপুন।
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublish()}
            className="tap-scale flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
          >
            <UploadCloud className="h-5 w-5" />
            <span>{busy ? 'প্রকাশ হচ্ছে…' : 'পাবলিক পেজ প্রকাশ / আপডেট করুন'}</span>
          </button>

          {/* Share & QR Poster Card */}
          <div className="rounded-2xl border border-[#10231C]/10 bg-[#F4F7F6]/70 p-4 flex flex-col gap-4 sm:flex-row sm:items-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="পাবলিক পেজ QR কোড"
                className="h-24 w-24 shrink-0 rounded-xl border border-[#065F46]/15 bg-white p-1.5"
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-white text-[#059669]">
                <QrCode className="h-8 w-8" />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm font-bold text-[#10231C]">QR কোড পোস্টার</p>
              <p className="truncate text-xs text-[#47635A]">{publicUrl}</p>
              {resolvedClubCode && (
                <p className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-extrabold tracking-widest text-[#065F46]">
                  কোড: {resolvedClubCode}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadQrPoster}
                  disabled={!qrDataUrl}
                  className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>পোস্টার ডাউনলোড</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPublicLink()}
                  className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#10231C] hover:bg-emerald-50"
                >
                  <Copy className="h-3.5 w-3.5 text-[#059669]" />
                  <span>লিংক কপি</span>
                </button>
              </div>
            </div>
          </div>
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
                <BrandMark
                  logoUrl={clubLogoUrl}
                  monogram={deriveClubMonogram(clubProfile?.nameEn, clubNameBn)}
                  size="sm"
                />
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
                    কমিটি ({toBanglaDigits(publicCommittee.length)})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {publicCommittee.map((m, i) => (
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
                    অর্জন ({toBanglaDigits(publicAchievements.length)})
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
                    আসন্ন অনুষ্ঠান ({toBanglaDigits(upcomingEvents.length)})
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
                    গ্যালারি ({toBanglaDigits(publicGallery.length)}টি ছবি)
                  </p>
                </div>
              )}

              {publicSponsors.length > 0 && (
                <div className="rounded-xl bg-white p-3 space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold text-[#10231C]">
                    <Sparkles className="h-3.5 w-3.5 text-[#059669]" />
                    স্পন্সর ({toBanglaDigits(publicSponsors.length)})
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

      <ClubInviteTools
        clubId={effectiveClubId}
        clubSlug={slug}
        clubNameBn={clubNameBn}
        clubNameEn={clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN}
        clubType={activeClub?.clubType || ''}
        memberCount={activeMemberCount}
        district={activeClub?.district || ''}
        initialClubCode={resolvedClubCode}
        canManage={isManager}
        canManageCode={effectiveRole === ClubRole.PRESIDENT}
        onToast={onToast}
      />
    </div>
  );
}
