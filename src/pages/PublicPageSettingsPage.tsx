import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Monitor,
  QrCode,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ClubInviteTools } from '../components/ClubInviteTools';
import { CoverCropModal, type CoverVariant } from '../components/CoverCropModal';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useEvents } from '../context/EventsContext';
import { useGallery } from '../context/GalleryContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { logClubAudit } from '../lib/audit';
import { resolveEffectiveClubId } from '../lib/clubScope';
import { deriveClubMonogram } from '../lib/clubBranding';
import { getSaveErrorMessage } from '../lib/errors';
import { BANGLA_MONTHS, getLocalTodayIso, toBanglaDigits } from '../lib/format';
import {
  computeActiveMemberCount,
  syncClubBrandEverywhere,
  syncPublicClubSnapshot,
} from '../lib/publicClubSync';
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

function previewEventDate(raw: string): { day: string; month: string } | null {
  const m = (raw || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const idx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return { day: toBanglaDigits(Number(m[3])), month: (BANGLA_MONTHS[idx] || '').slice(0, 6) };
}

export function PublicPageSettingsPage({ onToast }: PublicPageSettingsPageProps) {
  const { firebaseUser, profile, clubProfile, clubLogoUrl } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const demoRichData = useDemoRichData();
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
  const initialDefaultAbout = (clubProfile as { description?: string } | null)?.description || '';
  const [about, setAbout] = useState(initialDefaultAbout);
  const [savedAbout, setSavedAbout] = useState(initialDefaultAbout);
  const [desktopCoverUrl, setDesktopCoverUrl] = useState('');
  const [savedDesktopCoverUrl, setSavedDesktopCoverUrl] = useState('');
  const [mobileCoverUrl, setMobileCoverUrl] = useState('');
  const [savedMobileCoverUrl, setSavedMobileCoverUrl] = useState('');
  const [cropModal, setCropModal] = useState<{ open: boolean; variant: CoverVariant; imageSrc: string }>({
    open: false,
    variant: 'desktop',
    imageSrc: '',
  });
  const [previewDevice, setPreviewDevice] = useState<CoverVariant>('desktop');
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
      onToast('success', 'লিংক কপি হয়েছে।');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onToast('error', 'লিংক কপি করা যায়নি।');
    }
  };

  const handleDownloadQrPoster = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = resolvedClubCode ? 990 : 910;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#064E3B';
    ctx.fillRect(0, 0, canvas.width, 200);
    ctx.fillStyle = '#D4A843';
    ctx.fillRect(0, 196, canvas.width, 6);

    const drawPosterTextAndQr = () => {
      const posterName = clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(posterName, 360, clubLogoUrl ? 142 : 102);
      ctx.font = '18px sans-serif';
      ctx.fillStyle = '#F5E7BE';
      ctx.fillText('স্ক্যান করে ক্লাবের পাবলিক পেজ দেখুন ও আবেদন করুন', 360, clubLogoUrl ? 174 : 146);

      const qrImg = new Image();
      qrImg.onload = () => {
        ctx.strokeStyle = '#D4A843';
        ctx.lineWidth = 4;
        ctx.strokeRect(140, 260, 440, 440);
        ctx.drawImage(qrImg, 160, 280, 400, 400);
        let textY = 770;
        if (resolvedClubCode) {
          ctx.fillStyle = '#FBF7EC';
          ctx.fillRect(190, 735, 340, 68);
          ctx.fillStyle = '#064E3B';
          ctx.font = 'bold 30px monospace';
          ctx.fillText(`CODE: ${resolvedClubCode}`, 360, 779);
          textY = 855;
        }
        ctx.fillStyle = '#10231C';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(publicUrl.replace(/^https?:\/\//, ''), 360, textY);
        ctx.fillStyle = '#47635A';
        ctx.font = '18px sans-serif';
        ctx.fillText('নিরাপদ পাবলিক ক্লাব পেজ', 360, textY + 46);
        const a = document.createElement('a');
        a.download = `${slug}-qr-poster.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
        onToast('success', 'QR পোস্টার ডাউনলোড হয়েছে।');
      };
      qrImg.src = qrDataUrl;
    };

    if (clubLogoUrl) {
      const logoImg = new Image();
      logoImg.crossOrigin = 'anonymous';
      logoImg.onload = () => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(360, 64, 42, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#D4A843';
        ctx.stroke();
        ctx.clip();
        ctx.drawImage(logoImg, 318, 22, 84, 84);
        ctx.restore();
        drawPosterTextAndQr();
      };
      logoImg.onerror = drawPosterTextAndQr;
      logoImg.src = clubLogoUrl;
    } else {
      drawPosterTextAndQr();
    }
  };

  useEffect(() => {
    if (isDemo && demoRichData) {
      const desc = demoRichData.clubProfile.about || '';
      setAbout(desc);
      setSavedAbout(desc);
      setDesktopCoverUrl('');
      setSavedDesktopCoverUrl('');
      setMobileCoverUrl('');
      setSavedMobileCoverUrl('');
      setPublicSponsors(
        demoRichData.sponsors.slice(0, 6).map((s) => ({ name: s.name })),
      );
      setSlugClubCode('DEMO-2026');
      setPublicClubCode('DEMO-2026');
      setPublishedMeta({
        loaded: true,
        committeeCount: 0,
        committeeSig: '',
        memberCount: demoRichData.members.filter((m) => m.status === MemberStatus.ACTIVE).length,
      });
      return;
    }
    let active = true;
    getDoc(doc(db, 'publicClubPages', slug))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as {
          about?: string;
          coverUrl?: string;
          desktopCoverUrl?: string;
          mobileCoverUrl?: string;
          committee?: Array<{ name: string; roleLabel: string }>;
          memberCount?: number;
        };
        if (typeof data.about === 'string') {
          setAbout(data.about);
          setSavedAbout(data.about);
        }
        const loadedDesktop =
          typeof data.desktopCoverUrl === 'string' && data.desktopCoverUrl
            ? data.desktopCoverUrl
            : typeof data.coverUrl === 'string'
              ? data.coverUrl
              : '';
        const loadedMobile = typeof data.mobileCoverUrl === 'string' ? data.mobileCoverUrl : '';
        setDesktopCoverUrl(loadedDesktop);
        setSavedDesktopCoverUrl(loadedDesktop);
        setMobileCoverUrl(loadedMobile);
        setSavedMobileCoverUrl(loadedMobile);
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
  }, [slug, effectiveClubId, isDemo, demoRichData]);

  useEffect(() => {
    setSlugClubCode('');
    setPublicClubCode('');
    if (isDemo || !slug) return;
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
  }, [slug, effectiveClubId, isDemo]);

  useEffect(() => {
    if (isDemo || !isManager || !publishedMeta.loaded || !firebaseUser?.uid || !slug) return;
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
    const currentActiveCount = computeActiveMemberCount(members);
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
      clubNameBn: clubProfile?.nameBn || activeClub?.nameBn || OFFICIAL_CLUB_NAME_BN,
      clubNameEn: clubProfile?.nameEn || activeClub?.nameEn || OFFICIAL_CLUB_NAME_EN,
      district: activeClub?.district || '',
      clubCode: resolvedClubCode || undefined,
      logoUrl: clubLogoUrl || '',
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
    clubLogoUrl,
    resolvedClubCode,
    activeClub?.nameBn,
    activeClub?.nameEn,
    activeClub?.district,
    members,
    photoMap,
    isDemo,
  ]);

  if (!isManager) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <ShieldAlert className="mx-auto h-9 w-9 text-rose-600" />
        <h2 className="mt-2.5 text-base font-bold text-rose-900">
          শুধু সভাপতি ও সাধারণ সম্পাদকের জন্য
        </h2>
      </div>
    );
  }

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

  const handleCoverPick = (variant: CoverVariant) => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('error', 'শুধু ছবির ফাইল (JPG, PNG, WebP) নির্বাচন করুন।');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      onToast('error', 'ছবির সাইজ অনেক বড় (সর্বোচ্চ ১২ MB)।');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropModal({ open: true, variant, imageSrc: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !profile) return;
    setBusy(true);
    try {
      const cleanAbout = about.trim().slice(0, 800);
      const cleanNameBn = clubProfile?.nameBn || activeClub?.nameBn || OFFICIAL_CLUB_NAME_BN;
      const cleanNameEn = clubProfile?.nameEn || activeClub?.nameEn || OFFICIAL_CLUB_NAME_EN;
      const fallbackCover = desktopCoverUrl || mobileCoverUrl || '';
      const activeCount = computeActiveMemberCount(members);
      const tsVersion = Date.now();
      await setDoc(
        doc(db, 'publicClubPages', slug),
        {
          slug,
          clubId: effectiveClubId,
          clubNameBn: cleanNameBn,
          clubNameEn: cleanNameEn,
          district: activeClub?.district || '',
          about: cleanAbout,
          logoUrl: clubLogoUrl || '',
          logoVersion: tsVersion,
          coverUrl: fallbackCover,
          desktopCoverUrl: desktopCoverUrl || '',
          mobileCoverUrl: mobileCoverUrl || '',
          coverUpdatedAt: tsVersion,
          committee: publicCommittee,
          upcomingEvents,
          gallery: publicGallery,
          achievements: publicAchievements,
          sponsors: publicSponsors,
          memberCount: activeCount,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      const brandRes = await syncClubBrandEverywhere({
        clubId: effectiveClubId,
        slug,
        isOwnerClub: isOwnerClubActive,
        nameBn: cleanNameBn,
        nameEn: cleanNameEn,
        district: activeClub?.district || '',
        clubCode: resolvedClubCode || undefined,
        memberCount: activeCount,
        hasLogo: Boolean(clubLogoUrl),
        logoDataUrl: clubLogoUrl || '',
        desktopCoverUrl: desktopCoverUrl || '',
        mobileCoverUrl: mobileCoverUrl || '',
        coverUrl: fallbackCover,
        updateClubDoc: effectiveRole === ClubRole.PRESIDENT,
        updatedBy: firebaseUser.uid,
        verifyPublicRead: true,
      });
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
      setSavedAbout(about);
      setSavedDesktopCoverUrl(desktopCoverUrl);
      setSavedMobileCoverUrl(mobileCoverUrl);
      setPublishedMeta({
        loaded: true,
        committeeCount: publicCommittee.length,
        committeeSig: publicCommittee
          .map((m) => `${(m.name || '').trim()}|${(m.roleLabel || '').trim()}`)
          .sort()
          .join('||'),
        memberCount: activeCount,
      });
      if (!brandRes.verified) {
        onToast('error', brandRes.error || 'পাবলিক পেজে পরিবর্তন যাচাই করা যায়নি।');
        return;
      }
      onToast('success', 'পাবলিক ক্লাব পেজ প্রকাশিত হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const clubNameBn = clubProfile?.nameBn || activeClub?.nameBn || OFFICIAL_CLUB_NAME_BN;
  const monogram = deriveClubMonogram(clubProfile?.nameEn || activeClub?.nameEn, clubNameBn);
  const activeMemberCount = computeActiveMemberCount(members);
  const liveCommitteeSig = publicCommittee
    .map((m) => `${(m.name || '').trim()}|${(m.roleLabel || '').trim()}`)
    .sort()
    .join('||');
  const hasUnpublishedCommitteeDiff =
    publishedMeta.loaded &&
    (publishedMeta.committeeCount !== publicCommittee.length ||
      publishedMeta.committeeSig !== liveCommitteeSig ||
      publishedMeta.memberCount !== activeMemberCount);
  const isDirty =
    about !== savedAbout ||
    desktopCoverUrl !== savedDesktopCoverUrl ||
    mobileCoverUrl !== savedMobileCoverUrl;
  const showStickySave = isDirty || hasUnpublishedCommitteeDiff;
  const effectiveDesktopPreview = desktopCoverUrl || mobileCoverUrl || '';
  const effectiveMobilePreview = mobileCoverUrl || desktopCoverUrl || '';

  const presidentLabel = (ROLE_META.president?.label || 'সভাপতি').trim();
  const previewPresident =
    publicCommittee.length > 0 && publicCommittee[0].roleLabel.trim() === presidentLabel
      ? publicCommittee[0]
      : null;
  const previewRestCommittee = previewPresident ? publicCommittee.slice(1) : publicCommittee;

  return (
    <div className={`space-y-5 ${showStickySave ? 'pb-24' : 'pb-8'}`}>
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <a
            href={`/c/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-3.5 text-xs font-semibold text-white hover:bg-[#053D2E]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>লাইভ পেজ</span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopyPublicLink()}
            className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-[#065F46]" /> : <Copy className="h-3.5 w-3.5 text-[#065F46]" />}
            <span>{copiedLink ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handlePublish()}
          className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#064E3B]/20 bg-white px-3.5 text-xs font-bold text-[#064E3B] hover:bg-[#F3F6F5] disabled:opacity-60"
        >
          <UploadCloud className="h-4 w-4" />
          <span>{busy ? 'প্রকাশ হচ্ছে…' : 'প্রকাশ / সিঙ্ক'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Grouped Editor Settings */}
        <div className="space-y-4 lg:col-span-6">
          {/* Group 1: Content */}
          <section className="space-y-4 rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5">
            <h2 className="border-b border-[#10231C]/8 pb-2 text-sm font-bold text-[#10231C]">
              পেজ কনটেন্ট
            </h2>

            <div className="space-y-3.5">
              {/* Desktop Cover */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10231C]">
                    <Monitor className="h-3.5 w-3.5 text-[#064E3B]" />
                    <span>ডেস্কটপ কভার</span>
                  </label>
                  <span className="text-[11px] font-medium text-[#47635A]">প্রস্তাবিত: ২৪০০×৬০০</span>
                </div>
                {desktopCoverUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-[#10231C]/10 bg-[#064E3B]">
                    <img src={desktopCoverUrl} alt="ডেস্কটপ কভার" className="aspect-[4/1] w-full object-cover" />
                    <div className="absolute right-2 top-2 flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#064E3B] shadow-xs">
                        <Upload className="h-3 w-3" />
                        <span>বদলান</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleCoverPick('desktop')}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setDesktopCoverUrl('')}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[11px] font-semibold text-rose-700 shadow-xs"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>সরান</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex min-h-[70px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#064E3B]/25 bg-[#F6F8F7] px-4 text-xs font-semibold text-[#064E3B] hover:bg-[#ECF2EF]">
                    <Upload className="h-4 w-4" />
                    <span>ডেস্কটপ কভার আপলোড</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverPick('desktop')}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              {/* Mobile Cover */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10231C]">
                    <Smartphone className="h-3.5 w-3.5 text-[#064E3B]" />
                    <span>মোবাইল কভার</span>
                  </label>
                  <span className="text-[11px] font-medium text-[#47635A]">প্রস্তাবিত: ১২০০×৯০০</span>
                </div>
                {mobileCoverUrl ? (
                  <div className="relative overflow-hidden rounded-xl border border-[#10231C]/10 bg-[#064E3B]">
                    <img src={mobileCoverUrl} alt="মোবাইল কভার" className="mx-auto aspect-[4/3] max-h-44 w-full object-cover" />
                    <div className="absolute right-2 top-2 flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#064E3B] shadow-xs">
                        <Upload className="h-3 w-3" />
                        <span>বদলান</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleCoverPick('mobile')}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setMobileCoverUrl('')}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[11px] font-semibold text-rose-700 shadow-xs"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>সরান</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex min-h-[70px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#064E3B]/25 bg-[#F6F8F7] px-4 text-xs font-semibold text-[#064E3B] hover:bg-[#ECF2EF]">
                    <Upload className="h-4 w-4" />
                    <span>মোবাইল কভার আপলোড</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverPick('mobile')}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#47635A]">
                ক্লাব পরিচিতি
              </label>
              <textarea
                rows={3}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="ক্লাবের সংক্ষিপ্ত পরিচিতি"
                className="w-full rounded-xl border border-[#10231C]/15 bg-white px-3.5 py-2.5 text-sm text-[#10231C] focus:border-[#064E3B] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#10231C]/8 pt-3 text-[11px] font-medium text-[#47635A]">
              <span>কমিটি: {toBanglaDigits(publicCommittee.length)}</span>
              <span>·</span>
              <span>অনুষ্ঠান: {toBanglaDigits(upcomingEvents.length)}</span>
              <span>·</span>
              <span>অর্জন: {toBanglaDigits(publicAchievements.length)}</span>
              <span>·</span>
              <span>ছবি: {toBanglaDigits(publicGallery.length)}</span>
              <span>·</span>
              <span>স্পন্সর: {toBanglaDigits(publicSponsors.length)}</span>
            </div>
          </section>

          {/* Group 2: Slug & Link Warning */}
          <section className="space-y-3 rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5">
            <h2 className="border-b border-[#10231C]/8 pb-2 text-sm font-bold text-[#10231C]">
              পাবলিক লিংক ও স্লাগ
            </h2>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F8F7] px-3 py-2.5">
              <span className="truncate font-mono text-xs font-semibold text-[#064E3B]">
                /c/{slug}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyPublicLink()}
                className="shrink-0 text-xs font-semibold text-[#064E3B] hover:underline"
              >
                {copiedLink ? 'কপি হয়েছে' : 'কপি'}
              </button>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>স্লাগ/লিংক পরিবর্তন করলে পুরোনো শেয়ার করা লিংক ও QR কাজ করবে না।</span>
            </div>
          </section>

          {/* Group 3: QR Poster */}
          <section className="flex flex-col gap-4 rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:flex-row sm:items-center sm:p-5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="পাবলিক পেজ QR কোড"
                className="h-24 w-24 shrink-0 rounded-xl border border-[#10231C]/10 bg-white p-1.5"
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-[#F6F8F7] text-[#064E3B]">
                <QrCode className="h-8 w-8" />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm font-bold text-[#10231C]">QR পোস্টার</p>
              {resolvedClubCode && (
                <p className="inline-flex rounded-lg border border-[#D4A843]/45 bg-[#FBF7EC] px-2.5 py-0.5 font-mono text-xs font-bold tracking-widest text-[#064E3B]">
                  {resolvedClubCode}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadQrPoster}
                  disabled={!qrDataUrl}
                  className="tap-scale inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-3 text-xs font-semibold text-white hover:bg-[#053D2E] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>পোস্টার ডাউনলোড</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Faithful Live Preview matching ClubSlugPublicPage */}
        <section className="rounded-2xl border border-[#10231C]/10 bg-white p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#10231C]/8 pb-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#064E3B]">
              <Eye className="h-4 w-4" />
              <span>লাইভ প্রিভিউ</span>
            </span>
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#10231C]/10 bg-[#F6F8F7] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  previewDevice === 'desktop'
                    ? 'bg-white text-[#064E3B] shadow-2xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <Monitor className="h-3 w-3" />
                <span>ডেস্কটপ</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  previewDevice === 'mobile'
                    ? 'bg-white text-[#064E3B] shadow-2xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <Smartphone className="h-3 w-3" />
                <span>মোবাইল</span>
              </button>
            </div>
          </div>

          <div
            className={`mx-auto overflow-hidden border bg-[#F6F8F7] transition-all ${
              previewDevice === 'mobile'
                ? 'max-w-[290px] rounded-[26px] border-[5px] border-[#10231C] shadow-md'
                : 'rounded-xl border-[#10231C]/10'
            }`}
          >
            {previewDevice === 'mobile' && (
              <div className="flex h-5 items-center justify-center bg-[#10231C]">
                <span className="h-1.5 w-12 rounded-full bg-white/25" />
              </div>
            )}
            {/* Matching Hero */}
            <div className="relative overflow-hidden border-b-2 border-[#D4A843]/70 bg-[#064E3B] px-4 py-5 text-white">
              {(previewDevice === 'desktop' ? effectiveDesktopPreview : effectiveMobilePreview) ? (
                <>
                  <img
                    src={previewDevice === 'desktop' ? effectiveDesktopPreview : effectiveMobilePreview}
                    alt="প্রিভিউ কভার"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#042A20]/90 via-[#064E3B]/68 to-[#064E3B]/35"
                  />
                </>
              ) : clubLogoUrl ? (
                <img
                  src={clubLogoUrl}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 rounded-full object-cover opacity-[0.09] grayscale"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-4 -top-4 text-7xl font-black text-white/[0.05]"
                >
                  {monogram}
                </span>
              )}

              <div className={`relative flex gap-3 ${previewDevice === 'mobile' ? 'flex-col items-start' : 'items-end'}`}>
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#D4A843]/70 bg-white">
                  {clubLogoUrl ? (
                    <img src={clubLogoUrl} alt={clubNameBn} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#053D2E] text-xs font-black text-[#E8C97A]">
                      {monogram}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold text-white">{clubNameBn}</p>
                  <p className="truncate text-[11px] text-[#F5E7BE]">
                    {[
                      activeClub?.district,
                      activeMemberCount > 0 ? `${toBanglaDigits(activeMemberCount)} জন সদস্য` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {about.trim() && (
                <p className="relative mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-white/90">
                  {about.trim()}
                </p>
              )}

              <div className={`relative mt-3 flex gap-2 ${previewDevice === 'mobile' ? 'flex-col' : 'items-center'}`}>
                <span
                  className={`inline-flex items-center justify-center rounded-lg bg-[#D4A843] px-3 py-1.5 text-[11px] font-bold text-[#042A20] ${
                    previewDevice === 'mobile' ? 'w-full' : ''
                  }`}
                >
                  সদস্য হতে আবেদন করুন
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex flex-1 items-center justify-center rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-white">
                    কোড ও QR
                  </span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-[10px] text-white">
                    ↗
                  </span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-[10px] text-white">
                    ✆
                  </span>
                </div>
              </div>
            </div>

            {/* Matching Body */}
            <div className="space-y-3 p-3.5 text-xs">
              {publicCommittee.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-[#10231C]">কার্যনির্বাহী কমিটি</p>
                  {previewPresident && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#D4A843]/45 bg-white p-2.5">
                      {previewPresident.photoUrl ? (
                        <img src={previewPresident.photoUrl} alt={previewPresident.name} className="h-9 w-9 rounded-lg object-cover" />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#064E3B] text-xs font-bold text-[#E8C97A]">
                          {(previewPresident.name[0] || '?').toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-[#9A7119]">{previewPresident.roleLabel}</p>
                        <p className="truncate text-xs font-bold text-[#10231C]">{previewPresident.name}</p>
                      </div>
                    </div>
                  )}
                  {previewRestCommittee.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {previewRestCommittee.slice(0, 6).map((m, i) => (
                        <div key={i} className="overflow-hidden rounded-lg border border-[#10231C]/8 bg-white p-1.5">
                          <p className="truncate text-[10px] font-bold text-[#10231C]">{m.name}</p>
                          <p className="truncate text-[9px] text-[#065F46]">{m.roleLabel}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {upcomingEvents.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#10231C]/8 bg-white p-2.5">
                  <p className="text-[11px] font-bold text-[#10231C]">আসন্ন অনুষ্ঠান</p>
                  {upcomingEvents.slice(0, 2).map((ev, i) => {
                    const b = previewEventDate(ev.date);
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-lg bg-[#064E3B] text-[9px] font-bold leading-none text-white">
                          {b ? b.day : '•'}
                        </span>
                        <span className="truncate text-[11px] font-semibold text-[#10231C]">{ev.name}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {publicGallery.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5">
                  {publicGallery.slice(0, 3).map((g, i) => (
                    <img key={i} src={g.imageUrl} alt={g.title} className="aspect-[4/3] w-full rounded-lg object-cover" />
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#10231C]/8 bg-white px-3.5 py-2 text-[10px] text-[#47635A]">
              <span className="truncate font-semibold text-[#10231C]">{clubNameBn}</span>
              <span>Developed by XADIK</span>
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

      {/* Sticky Save Bar when Dirty or Out-of-Sync */}
      {showStickySave && (
        <div className="fixed bottom-16 left-0 right-0 z-40 px-4 lg:bottom-4 lg:pl-72">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-[#D4A843]/50 bg-[#064E3B] px-4 py-3 text-white shadow-lg">
            <span className="truncate text-xs font-semibold">
              {isDirty ? 'অসংরক্ষিত পরিবর্তন আছে' : 'লাইভ পেজ সিঙ্ক করা প্রয়োজন'}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {isDirty && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setAbout(savedAbout);
                    setDesktopCoverUrl(savedDesktopCoverUrl);
                    setMobileCoverUrl(savedMobileCoverUrl);
                  }}
                  className="min-h-[36px] rounded-xl px-3 text-xs font-semibold text-white/85 hover:bg-white/10"
                >
                  বাতিল
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePublish()}
                className="tap-scale min-h-[36px] rounded-xl bg-[#D4A843] px-4 text-xs font-bold text-[#042A20] hover:bg-[#E0B95A] disabled:opacity-60"
              >
                {busy ? 'সংরক্ষণ হচ্ছে…' : 'প্রকাশ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      <CoverCropModal
        open={cropModal.open}
        variant={cropModal.variant}
        imageSrc={cropModal.imageSrc}
        clubNameBn={clubNameBn}
        clubNameEn={clubProfile?.nameEn}
        clubLogoUrl={clubLogoUrl}
        otherVariantCoverUrl={
          cropModal.variant === 'desktop' ? mobileCoverUrl : desktopCoverUrl
        }
        onCancel={() => setCropModal((prev) => ({ ...prev, open: false, imageSrc: '' }))}
        onSave={(croppedDataUrl) => {
          if (cropModal.variant === 'desktop') {
            setDesktopCoverUrl(croppedDataUrl);
            setPreviewDevice('desktop');
          } else {
            setMobileCoverUrl(croppedDataUrl);
            setPreviewDevice('mobile');
          }
          setCropModal((prev) => ({ ...prev, open: false, imageSrc: '' }));
        }}
      />
    </div>
  );
}
