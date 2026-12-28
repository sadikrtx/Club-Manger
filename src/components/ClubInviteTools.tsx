import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Hash,
  KeyRound,
  Lock,
  MessageCircle,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BottomSheet } from './BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { createSecondaryInvitedAuthUser, db } from '../lib/firebase';
import { generateTemporaryPassword } from '../lib/clubBranding';
import { getAuthErrorMessage } from '../lib/errors';
import { isValidBdMobile, normalizeMobile } from '../lib/members';
import { formatDateTimeUnified } from '../lib/format';
import { ROLE_META } from '../lib/roles';
import { ClubRole } from '../types/club';
import {
  OWNER_CLUB_ID,
  generateClubCode,
  type ClubInviteRecord,
} from '../types/platform';

const INVITE_ROLES: ClubRole[] = [
  ClubRole.MEMBER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.GENERAL_SECRETARY,
];

function generateInviteToken(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const part = (start: number) =>
    Array.from(bytes.slice(start, start + 4))
      .map((b) => alphabet[b % alphabet.length])
      .join('');
  return `INV-${part(0)}-${part(4)}`;
}

interface InviteWithToken extends ClubInviteRecord {
  inviteToken?: string;
  expiresAtIso?: string;
}

interface ClubInviteToolsProps {
  clubId: string;
  clubSlug: string;
  clubNameBn: string;
  clubNameEn?: string;
  clubType?: string;
  memberCount?: number;
  district?: string;
  initialClubCode?: string;
  canManage?: boolean;
  canManageCode?: boolean;
  onCodeChanged?: (nextCode: string) => void;
  onToast?: (type: 'success' | 'error', text: string) => void;
}

export function ClubInviteTools({
  clubId,
  clubSlug,
  clubNameBn,
  clubNameEn = '',
  clubType = '',
  memberCount,
  district = '',
  initialClubCode = '',
  canManage = false,
  canManageCode,
  onCodeChanged,
  onToast,
}: ClubInviteToolsProps) {
  const { firebaseUser, profile } = useAuth();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const cleanSlug = (clubSlug || '').trim().toLowerCase();
  const allowCodeManage = canManageCode ?? canManage;
  const [savedSlugCode, setSavedSlugCode] = useState('');
  const [savedPublicCode, setSavedPublicCode] = useState('');
  const [pubExists, setPubExists] = useState(false);
  const [slugLoaded, setSlugLoaded] = useState(false);
  const [pubLoaded, setPubLoaded] = useState(false);
  const [createdCode, setCreatedCode] = useState('');
  const [confirmRegenOpen, setConfirmRegenOpen] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState<'page' | 'apply' | 'code' | null>(null);

  const normalizedInitialCode = (initialClubCode || '').trim().toUpperCase();
  const clubCode = createdCode || savedPublicCode || savedSlugCode || normalizedInitialCode;
  const codeLoading = Boolean(cleanSlug) && !clubCode && (!slugLoaded || !pubLoaded);

  // Committee invite by mobile/email with preselected role OR temporary-password account
  const [invites, setInvites] = useState<InviteWithToken[]>([]);
  const [inviteMode, setInviteMode] = useState<'link' | 'temp_password'>('link');
  const [expiryHours, setExpiryHours] = useState<24 | 72 | 168>(72);
  const [targetName, setTargetName] = useState('');
  const [targetMobile, setTargetMobile] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [targetRole, setTargetRole] = useState<ClubRole>(ClubRole.MEMBER);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    id: string;
    name: string;
    role: ClubRole;
    token: string;
    url: string;
    expiresLabel: string;
  } | null>(null);
  const [createdTempAccount, setCreatedTempAccount] = useState<{
    name: string;
    email: string;
    role: ClubRole;
    tempPassword: string;
    token: string;
    loginUrl: string;
    expiresLabel: string;
    ownerAutoApproved: boolean;
  } | null>(null);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);
  const [copiedTempField, setCopiedTempField] = useState<'pw' | 'all' | 'email' | null>(null);

  useEffect(() => {
    setSavedSlugCode('');
    setSavedPublicCode('');
    setPubExists(false);
    setCreatedCode('');
    setSlugLoaded(false);
    setPubLoaded(false);
    setConfirmRegenOpen(false);
  }, [clubId, cleanSlug]);

  useEffect(() => {
    if (isDemo || !cleanSlug) {
      setSlugLoaded(true);
      setPubLoaded(true);
      return;
    }
    const unsubSlug = onSnapshot(
      doc(db, 'clubSlugs', cleanSlug),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { clubId?: string; clubCode?: string };
          const matchesClub = !data.clubId || !clubId || data.clubId === clubId;
          setSavedSlugCode(matchesClub ? String(data.clubCode || '').trim().toUpperCase() : '');
        } else {
          setSavedSlugCode('');
        }
        setSlugLoaded(true);
      },
      () => {
        setSlugLoaded(true);
      },
    );
    const unsubPub = onSnapshot(
      doc(db, 'publicClubPages', cleanSlug),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { clubId?: string; clubCode?: string };
          const matchesClub = !data.clubId || !clubId || data.clubId === clubId;
          setPubExists(matchesClub);
          setSavedPublicCode(matchesClub ? String(data.clubCode || '').trim().toUpperCase() : '');
        } else {
          setPubExists(false);
          setSavedPublicCode('');
        }
        setPubLoaded(true);
      },
      () => {
        setPubLoaded(true);
      },
    );
    return () => {
      unsubSlug();
      unsubPub();
    };
  }, [clubId, cleanSlug, isDemo]);

  useEffect(() => {
    if (!createdCode) return;
    if (savedSlugCode === createdCode && (!pubExists || savedPublicCode === createdCode)) {
      setCreatedCode('');
    }
  }, [createdCode, savedSlugCode, savedPublicCode, pubExists]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://clubmanager-bd.web.app';
  const clubPageUrl = `${origin}/c/${cleanSlug}`;
  const clubApplyUrl = `${origin}/c/${cleanSlug}/apply`;

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(clubPageUrl, {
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
  }, [clubPageUrl]);

  useEffect(() => {
    if (isDemo || !canManage || !clubId) return;
    const q = query(
      collection(db, 'clubInvites'),
      where('clubId', '==', clubId),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ClubInviteRecord, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setInvites(list);
      },
      () => setInvites([]),
    );
    return unsub;
  }, [canManage, clubId, isDemo]);

  const notify = (type: 'success' | 'error', text: string) => {
    onToast?.(type, text);
  };

  const copyText = async (text: string, key: 'page' | 'apply' | 'code', msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      notify('success', msg);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      notify('error', 'কপি করা যায়নি।');
    }
  };

  const handleCodeButtonClick = () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!allowCodeManage || codeBusy || !cleanSlug || !clubId) return;
    if (clubCode) {
      setConfirmRegenOpen(true);
    } else {
      void handleGenerateCode();
    }
  };

  const handleGenerateCode = async () => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!allowCodeManage || !cleanSlug || !clubId) return;
    setCodeBusy(true);
    const previousCode = clubCode;
    const cleanNameBn = (clubNameBn || '').trim().slice(0, 140);
    const cleanNameEn = (clubNameEn || '').trim().slice(0, 140);
    const cleanDistrict = (district || '').trim().slice(0, 120);
    const cleanSlugSafe = cleanSlug.slice(0, 80);

    try {
      // Pick a fresh code that does not collide with another club's existing code.
      let nextCode = '';
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidate = generateClubCode(cleanSlugSafe || cleanNameEn);
        if (candidate === previousCode) continue;
        const existingSnap = await getDoc(doc(db, 'clubCodes', candidate)).catch(() => null);
        if (!existingSnap || !existingSnap.exists() || existingSnap.data()?.clubId === clubId) {
          nextCode = candidate;
          break;
        }
      }
      if (!nextCode) {
        nextCode = generateClubCode('');
      }

      const codePayload: Record<string, unknown> = {
        code: nextCode,
        slug: cleanSlugSafe,
        clubId,
        clubNameBn: cleanNameBn,
        district: cleanDistrict,
        active: true,
        updatedAt: serverTimestamp(),
      };
      if (cleanNameEn) codePayload.clubNameEn = cleanNameEn;
      if (clubType) codePayload.clubType = clubType;
      if (typeof memberCount === 'number' && Number.isFinite(memberCount)) {
        codePayload.memberCount = memberCount;
      }

      // 1) Primary join-by-code lookup record
      await setDoc(doc(db, 'clubCodes', nextCode), codePayload);

      // 2) Public slug lookup record (same source /c/<slug> reads)
      const slugRef = doc(db, 'clubSlugs', cleanSlugSafe);
      const slugSnap = await getDoc(slugRef);
      if (slugSnap.exists()) {
        const existingSlugData = slugSnap.data() as { clubId?: string };
        if (existingSlugData.clubId && existingSlugData.clubId !== clubId) {
          throw new Error('club_slug_mismatch');
        }
        await setDoc(
          slugRef,
          { clubCode: nextCode, updatedAt: serverTimestamp() },
          { merge: true },
        );
      } else {
        const newSlugPayload: Record<string, unknown> = {
          slug: cleanSlugSafe,
          clubId,
          clubNameBn: cleanNameBn,
          district: cleanDistrict,
          clubCode: nextCode,
          active: true,
          updatedAt: serverTimestamp(),
        };
        if (cleanNameEn) newSlugPayload.clubNameEn = cleanNameEn;
        if (clubType) newSlugPayload.clubType = clubType;
        if (typeof memberCount === 'number' && Number.isFinite(memberCount)) {
          newSlugPayload.memberCount = memberCount;
        }
        await setDoc(slugRef, newSlugPayload);
      }

      // 3) Sync publicClubPages/{slug} only if it already exists for this club
      const pubRef = doc(db, 'publicClubPages', cleanSlugSafe);
      const pubSnap = await getDoc(pubRef).catch(() => null);
      if (pubSnap?.exists()) {
        const pubData = pubSnap.data() as { clubId?: string };
        if (!pubData.clubId || pubData.clubId === clubId) {
          await setDoc(
            pubRef,
            { clubId, clubCode: nextCode, updatedAt: serverTimestamp() },
            { merge: true },
          );
        }
      }

      // 4) Sync clubs/{clubId} if the document exists
      const clubRef = doc(db, 'clubs', clubId);
      const clubSnap = await getDoc(clubRef).catch(() => null);
      if (clubSnap?.exists()) {
        await updateDoc(clubRef, {
          clubCode: nextCode,
          updatedAt: serverTimestamp(),
        });
      }

      // 5) Deactivate previous code only if it belongs to this same club
      if (previousCode && previousCode !== nextCode) {
        const oldRef = doc(db, 'clubCodes', previousCode);
        const oldSnap = await getDoc(oldRef).catch(() => null);
        if (oldSnap?.exists() && oldSnap.data()?.clubId === clubId) {
          await setDoc(
            oldRef,
            {
              code: previousCode,
              slug: cleanSlugSafe,
              clubId,
              clubNameBn: cleanNameBn,
              district: cleanDistrict,
              active: false,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        }
      }

      setCreatedCode(nextCode);
      setConfirmRegenOpen(false);
      onCodeChanged?.(nextCode);
      notify('success', `নতুন ক্লাব কোড তৈরি হয়েছে: ${nextCode}`);
    } catch {
      notify('error', 'ক্লাব কোড তৈরি করা যায়নি।');
    } finally {
      setCodeBusy(false);
    }
  };

  const handleDownloadPoster = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 980;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#065F46';
    ctx.fillRect(0, 0, canvas.width, 210);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(clubNameBn, 380, 96);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#D1FAE5';
    ctx.fillText('স্ক্যান করে ক্লাবের পেজ দেখুন ও সদস্য আবেদন করুন', 380, 145);

    const img = new Image();
    img.onload = () => {
      ctx.strokeStyle = '#A7F3D0';
      ctx.lineWidth = 4;
      ctx.strokeRect(160, 260, 440, 440);
      ctx.drawImage(img, 180, 280, 400, 400);

      if (clubCode) {
        ctx.fillStyle = '#ECFDF5';
        ctx.fillRect(210, 735, 340, 70);
        ctx.fillStyle = '#065F46';
        ctx.font = 'bold 30px monospace';
        ctx.fillText(`CODE: ${clubCode}`, 380, 780);
      }

      ctx.fillStyle = '#10231C';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(clubPageUrl.replace(/^https?:\/\//, ''), 380, 865);

      ctx.fillStyle = '#47635A';
      ctx.font = '18px sans-serif';
      ctx.fillText('সদস্য আবেদন: উপরের QR কোডটি স্ক্যান করুন', 380, 912);

      const a = document.createElement('a');
      a.download = `${clubSlug}-join-poster.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      notify('success', 'প্রিন্টযোগ্য QR পোস্টার ডাউনলোড হয়েছে।');
    };
    img.src = qrDataUrl;
  };

  const handlePrintPoster = () => {
    window.print();
  };

  const handleWhatsAppShare = (url = clubPageUrl, extra = '') => {
    const codeLine = clubCode ? `\nক্লাব কোড: ${clubCode}` : '';
    const msg = `${clubNameBn}-এ যোগ দিতে নিচের লিংকে ক্লিক করুন:${codeLine}\n${url}${extra}`;
    window.location.href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!canManage || !firebaseUser) return;
    const cleanEmail = targetEmail.trim().toLowerCase();
    const cleanMobile = normalizeMobile(targetMobile.trim());
    const cleanName = targetName.trim();

    if (inviteMode === 'temp_password') {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        notify('error', 'টেম্পোরারি পাসওয়ার্ডসহ অ্যাকাউন্ট তৈরির জন্য সঠিক ইমেইল দিন।');
        return;
      }
      setInviteBusy(true);
      try {
        const tempPassword = generateTemporaryPassword(12);
        const inviteToken = generateInviteToken();
        const expiresDate = new Date(Date.now() + expiryHours * 60 * 60 * 1000);
        const expiresAtIso = expiresDate.toISOString();
        const expiresLabel = formatDateTimeUnified(expiresDate, 'bn');

        const createdAuth = await createSecondaryInvitedAuthUser({
          email: cleanEmail,
          tempPassword,
          name: cleanName || cleanEmail.split('@')[0] || 'সদস্য',
          phone: cleanMobile,
        });

        // Write active club-scoped membership with forced first-login password change
        await setDoc(doc(db, 'clubMemberships', `${createdAuth.uid}_${clubId}`), {
          id: `${createdAuth.uid}_${clubId}`,
          uid: createdAuth.uid,
          clubId,
          clubSlug,
          clubNameBn: clubNameBn.slice(0, 140),
          role: targetRole,
          status: 'active',
          memberId: '',
          memberNumber: '',
          userName: (cleanName || cleanEmail.split('@')[0] || 'সদস্য').slice(0, 100),
          userEmail: cleanEmail.slice(0, 128),
          mustChangePassword: true,
          tempPasswordExpiresAtIso: expiresAtIso,
          inviteToken,
          invitedByUid: firebaseUser.uid,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // For the owner club, also approve the root user doc & record preApproved (if president)
        let ownerAutoApproved = false;
        if (clubId === OWNER_CLUB_ID) {
          try {
            await updateDoc(doc(db, 'users', createdAuth.uid), {
              role: targetRole,
              status: 'approved',
              updatedAt: serverTimestamp(),
            });
            ownerAutoApproved = true;
          } catch {
            // Fallback: write preApproved entry matching exact V4 rule schema
            await setDoc(doc(db, 'preApproved', cleanEmail), {
              email: cleanEmail,
              displayName: (cleanName || cleanEmail.split('@')[0] || 'সদস্য').slice(0, 100),
              role: targetRole,
              addedBy: firebaseUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }

        // Log invite metadata WITHOUT ever storing plaintext temporary password
        const ref = doc(collection(db, 'clubInvites'));
        await setDoc(ref, {
          id: ref.id,
          clubId,
          clubSlug,
          clubNameBn: clubNameBn.slice(0, 140),
          role: targetRole,
          targetName: cleanName.slice(0, 100),
          targetEmail: cleanEmail.slice(0, 128),
          targetMobile: cleanMobile.slice(0, 30),
          inviteToken,
          expiresAtIso,
          status: 'pending',
          invitedByUid: firebaseUser.uid,
          invitedByName: (profile?.name || firebaseUser.displayName || 'কমিটি').slice(0, 100),
          acceptedByUid: createdAuth.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        const loginUrl = `${origin}/c/${clubSlug}/login`;

        setCreatedTempAccount({
          name: cleanName || cleanEmail.split('@')[0] || 'সদস্য',
          email: cleanEmail,
          role: targetRole,
          tempPassword,
          token: inviteToken,
          loginUrl,
          expiresLabel,
          ownerAutoApproved,
        });
        setCreatedInvite(null);
        setTargetName('');
        setTargetMobile('');
        setTargetEmail('');
        notify('success', 'অ্যাকাউন্ট ও এককালীন টেম্পোরারি পাসওয়ার্ড তৈরি হয়েছে। এখনই কপি করে দিন।');
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/email-already-in-use') {
          notify('error', 'এই ইমেইলে আগেই একটি অ্যাকাউন্ট আছে। "লিংক / কোড" মোড ব্যবহার করুন।');
        } else {
          notify('error', getAuthErrorMessage(err));
        }
      } finally {
        setInviteBusy(false);
      }
      return;
    }

    if (!cleanEmail && !isValidBdMobile(cleanMobile)) {
      notify('error', 'আমন্ত্রণের জন্য সঠিক ইমেইল অথবা ১১ সংখ্যার মোবাইল নম্বর দিন।');
      return;
    }
    setInviteBusy(true);
    try {
      const ref = doc(collection(db, 'clubInvites'));
      const inviteToken = generateInviteToken();
      const expiresDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const expiresAtIso = expiresDate.toISOString();
      const expiresLabel = expiresDate.toLocaleDateString('bn-BD', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      await setDoc(ref, {
        id: ref.id,
        clubId,
        clubSlug,
        clubNameBn: clubNameBn.slice(0, 140),
        role: targetRole,
        targetName: cleanName.slice(0, 100),
        targetEmail: cleanEmail.slice(0, 128),
        targetMobile: cleanMobile.slice(0, 30),
        inviteToken,
        expiresAtIso,
        status: 'pending',
        invitedByUid: firebaseUser.uid,
        invitedByName: (profile?.name || firebaseUser.displayName || 'কমিটি').slice(0, 100),
        acceptedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const invUrl = `${clubApplyUrl}?invite=${encodeURIComponent(ref.id)}&token=${encodeURIComponent(inviteToken)}`;
      setCreatedInvite({
        id: ref.id,
        name: cleanName || cleanMobile || cleanEmail,
        role: targetRole,
        token: inviteToken,
        url: invUrl,
        expiresLabel,
      });
      setCreatedTempAccount(null);
      setTargetName('');
      setTargetMobile('');
      setTargetEmail('');
      notify('success', 'এককালীন আমন্ত্রণ কোড ও লিংক তৈরি হয়েছে। নিচে থেকে কপি বা WhatsApp করুন।');
    } catch {
      notify('error', 'আমন্ত্রণ তৈরি করা যায়নি।');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!canManage) return;
    setRevokingId(inviteId);
    try {
      await updateDoc(doc(db, 'clubInvites', inviteId), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
      notify('success', 'আমন্ত্রণটি বাতিল করা হয়েছে।');
    } catch {
      notify('error', 'আমন্ত্রণ বাতিল করা যায়নি।');
    } finally {
      setRevokingId(null);
    }
  };

  const copyTempField = async (text: string, field: 'pw' | 'all' | 'email', msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTempField(field);
      notify('success', msg);
      window.setTimeout(() => setCopiedTempField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      notify('error', 'কপি করা যায়নি।');
    }
  };

  return (
    <div className="space-y-4">
      {/* QR Poster + Club Code + Quick Share */}
      <section className="list-card rounded-[24px] p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center rounded-2xl border border-[#065F46]/15 bg-white p-3 shrink-0">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt={`${clubNameBn} QR`} className="h-32 w-32" />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center text-[#059669]">
                <QrCode className="h-10 w-10" />
              </div>
            )}
            <span className="mt-1.5 text-[11px] font-bold text-[#065F46]">
              /c/{clubSlug}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#10231C]">
                সদস্য আমন্ত্রণ ও QR পোস্টার
              </h2>
            </div>

            {/* Club Code Box */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/85 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
                  <Hash className="h-4 w-4 text-[#059669]" />
                  <span>ক্লাব কোড</span>
                </span>
                {clubCode && (
                  <a
                    href={`/join?code=${encodeURIComponent(clubCode)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#059669]/20 bg-white px-2 py-1 text-[11px] font-bold text-[#065F46] hover:bg-emerald-100"
                  >
                    <span>/join</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {clubCode ? (
                  <>
                    <span className="select-all rounded-xl border border-[#065F46]/15 bg-white px-3.5 py-2 font-mono text-2xl font-black tracking-[0.16em] text-[#065F46] sm:text-3xl">
                      {clubCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(clubCode, 'code', 'ক্লাব কোড কপি হয়েছে।')}
                      className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#065F46]"
                    >
                      {copied === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span>{copied === 'code' ? 'কপি হয়েছে' : 'কপি'}</span>
                    </button>
                  </>
                ) : codeLoading ? (
                  <span className="text-xs font-semibold text-[#47635A]">লোড হচ্ছে…</span>
                ) : (
                  <span className="text-sm font-semibold text-[#47635A]">তৈরি করা হয়নি</span>
                )}

                {allowCodeManage && (
                  <button
                    type="button"
                    disabled={codeBusy || !cleanSlug}
                    onClick={handleCodeButtonClick}
                    className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#059669]/30 bg-white px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${codeBusy ? 'animate-spin' : ''}`} />
                    <span>{clubCode ? 'নতুন কোড তৈরি করুন' : 'কোড তৈরি করুন'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copyText(clubPageUrl, 'page', 'ক্লাব পেজ লিংক কপি হয়েছে।')}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-emerald-50"
              >
                {copied === 'page' ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5 text-[#059669]" />}
                <span>পেজ লিংক কপি</span>
              </button>
              <button
                type="button"
                onClick={() => void copyText(clubApplyUrl, 'apply', 'আবেদন লিংক কপি হয়েছে।')}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-emerald-50"
              >
                {copied === 'apply' ? <Check className="h-3.5 w-3.5 text-[#059669]" /> : <Copy className="h-3.5 w-3.5 text-[#059669]" />}
                <span>আবেদন লিংক</span>
              </button>
              <button
                type="button"
                onClick={() => handleWhatsAppShare()}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp শেয়ার</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPoster}
                disabled={!qrDataUrl}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#059669]/25 bg-emerald-50 px-3.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>QR পোস্টার</span>
              </button>
              <button
                type="button"
                onClick={handlePrintPoster}
                className="tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-bold text-[#47635A] hover:bg-[#F3F6F5] print:hidden"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>প্রিন্ট</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Committee Invite with Preselected Role */}
      {canManage && (
        <section className="list-card rounded-[24px] p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
                <UserPlus className="h-4.5 w-4.5 text-[#059669]" />
                <span>পদবি নির্ধারণসহ সদস্য/কমিটি আমন্ত্রণ</span>
              </h3>
              <p className="mt-0.5 text-xs text-[#47635A]">
                {inviteMode === 'temp_password'
                  ? 'সরাসরি ইমেইল ও মেয়াদোত্তীর্ণ হয় এমন টেম্পোরারি পাসওয়ার্ড দিয়ে অ্যাকাউন্ট তৈরি করুন। প্রথম লগইনেই পাসওয়ার্ড বদলাতে হবে।'
                  : 'মোবাইল বা ইমেইল ও পদবি নির্বাচন করে ব্যক্তিগত আমন্ত্রণ লিংক তৈরি করুন।'}
              </p>
            </div>
            <div className="inline-flex shrink-0 rounded-xl border border-[#065F46]/15 bg-[#F3F6F5] p-1">
              <button
                type="button"
                onClick={() => setInviteMode('link')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  inviteMode === 'link'
                    ? 'bg-white text-[#065F46] shadow-xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                লিংক / কোড
              </button>
              <button
                type="button"
                onClick={() => setInviteMode('temp_password')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  inviteMode === 'temp_password'
                    ? 'bg-[#059669] text-white shadow-xs'
                    : 'text-[#47635A] hover:text-[#10231C]'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>টেম্পোরারি পাসওয়ার্ড</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleCreateInvite}
            autoComplete="off"
            className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${
              inviteMode === 'temp_password' ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
            }`}
          >
            <input
              type="text"
              name="cm-invite-recipient-name"
              autoComplete="off"
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              placeholder="সদস্যের নাম (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <input
              type="tel"
              name="cm-invite-recipient-phone"
              autoComplete="new-password"
              value={targetMobile}
              onChange={(e) => setTargetMobile(e.target.value)}
              placeholder={inviteMode === 'temp_password' ? 'মোবাইল (ঐচ্ছিক)' : 'মোবাইল (017...)'}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <input
              type="email"
              name="cm-invite-recipient-email"
              autoComplete="new-password"
              required={inviteMode === 'temp_password'}
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              placeholder={inviteMode === 'temp_password' ? 'ইমেইল (আবশ্যক)' : 'ইমেইল (ঐচ্ছিক)'}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <select
              name="cm-invite-recipient-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as ClubRole)}
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              {INVITE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r]?.label || r}
                </option>
              ))}
            </select>
            {inviteMode === 'temp_password' && (
              <select
                name="cm-invite-expiry"
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value) as 24 | 72 | 168)}
                className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value={24}>মেয়াদ: ২৪ ঘণ্টা</option>
                <option value={72}>মেয়াদ: ৭২ ঘণ্টা</option>
                <option value={168}>মেয়াদ: ৭ দিন</option>
              </select>
            )}
            <button
              type="submit"
              disabled={inviteBusy}
              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              {inviteMode === 'temp_password' ? <Lock className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
              <span>
                {inviteBusy
                  ? 'তৈরি হচ্ছে…'
                  : inviteMode === 'temp_password'
                    ? 'অ্যাকাউন্ট তৈরি'
                    : 'আমন্ত্রণ তৈরি'}
              </span>
            </button>
          </form>

          {createdTempAccount && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/95 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-bold text-amber-950">
                  <ShieldAlert className="h-4 w-4 text-amber-700" />
                  <span>এককালীন লগইন তথ্য — এখনই কপি করে নিন</span>
                </p>
                <span className="text-[11px] font-semibold text-amber-800">
                  মেয়াদ: {createdTempAccount.expiresLabel} পর্যন্ত
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-xl border border-amber-200 bg-white p-3">
                <div>
                  <p className="text-[11px] text-[#47635A]">সদস্য ও পদবি</p>
                  <p className="font-bold text-[#10231C]">
                    {createdTempAccount.name} · {ROLE_META[createdTempAccount.role]?.label || createdTempAccount.role}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#47635A]">ইমেইল</p>
                  <p className="font-mono font-bold text-[#10231C] break-all">{createdTempAccount.email}</p>
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 border border-emerald-200">
                  <div>
                    <p className="text-[11px] text-[#47635A]">টেম্পোরারি পাসওয়ার্ড (শুধু এখনই দেখা যাবে)</p>
                    <code className="font-mono text-base font-extrabold tracking-wide text-[#065F46]">
                      {createdTempAccount.tempPassword}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyTempField(
                        createdTempAccount.tempPassword,
                        'pw',
                        'টেম্পোরারি পাসওয়ার্ড কপি হয়েছে।',
                      )
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-3 text-[11px] font-bold text-[#065F46] shadow-xs"
                  >
                    {copiedTempField === 'pw' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>পাসওয়ার্ড কপি</span>
                  </button>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-amber-900">
                নিরাপত্তার জন্য এই পাসওয়ার্ড ডাটাবেস বা ব্রাউজারে সংরক্ষণ করা হয়নি — পেজ রিফ্রেশ করলে আর দেখা যাবে না।
                প্রথমবার লগইন করার সাথে সাথেই ব্যবহারকারীকে নতুন ব্যক্তিগত পাসওয়ার্ড সেট করতে হবে।
                {clubId === OWNER_CLUB_ID && !createdTempAccount.ownerAutoApproved
                  ? ' (মূল ক্লাবে ইমেইল যাচাইয়ের পর অনুমোদন পেজে একবার অনুমোদন করতে হতে পারে।)'
                  : ''}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyTempField(
                      `${clubNameBn}\nপদবি: ${ROLE_META[createdTempAccount.role]?.label || createdTempAccount.role}\nলগইন লিংক: ${createdTempAccount.loginUrl}\nইমেইল: ${createdTempAccount.email}\nঅস্থায়ী পাসওয়ার্ড: ${createdTempAccount.tempPassword}\nমেয়াদ: ${createdTempAccount.expiresLabel} পর্যন্ত\n(প্রথম লগইনেই নতুন পাসওয়ার্ড সেট করতে হবে)`,
                      'all',
                      'সব লগইন তথ্য একসাথে কপি হয়েছে।',
                    )
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 font-bold text-amber-950"
                >
                  {copiedTempField === 'all' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>সব তথ্য কপি</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleWhatsAppShare(
                      createdTempAccount.loginUrl,
                      `\nপদবি: ${ROLE_META[createdTempAccount.role]?.label || createdTempAccount.role}\nইমেইল: ${createdTempAccount.email}\nঅস্থায়ী পাসওয়ার্ড: ${createdTempAccount.tempPassword}\nমেয়াদ: ${createdTempAccount.expiresLabel} পর্যন্ত\n(প্রথম লগইনেই পাসওয়ার্ড পরিবর্তন করতে হবে)`,
                    )
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 font-bold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp পাঠান</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreatedTempAccount(null)}
                  className="ml-auto inline-flex min-h-[38px] items-center rounded-xl px-3 text-[11px] font-bold text-[#47635A] hover:bg-amber-100"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          )}

          {createdInvite && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#065F46]">
                  আমন্ত্রণ তৈরি হয়েছে — {createdInvite.name} ({ROLE_META[createdInvite.role]?.label || createdInvite.role})
                </p>
                <span className="text-[11px] text-[#47635A]">মেয়াদ: {createdInvite.expiresLabel} পর্যন্ত</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 border border-emerald-200/80">
                <span className="font-semibold text-[#47635A]">এককালীন কোড:</span>
                <code className="font-mono text-sm font-extrabold tracking-wider text-[#065F46]">
                  {createdInvite.token}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(createdInvite.token, 'code', 'আমন্ত্রণ কোড কপি হয়েছে।')}
                  className="ml-auto inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#059669]/25 bg-emerald-50 px-2.5 text-[11px] font-bold text-[#065F46]"
                >
                  <Copy className="h-3 w-3" />
                  <span>কোড কপি</span>
                </button>
              </div>
              <p className="text-[11px] text-[#47635A] leading-relaxed">
                নিরাপত্তার জন্য প্লেইনটেক্সট পাসওয়ার্ড সংরক্ষণ করা হয় না। আমন্ত্রিত সদস্যকে এই লিংক ও এককালীন কোড পাঠান; তিনি নিজের অ্যাকাউন্টে সাইন-আপ/লগইন করে <strong>{ROLE_META[createdInvite.role]?.label || createdInvite.role}</strong> হিসেবে যুক্ত হতে পারবেন।
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(createdInvite.url, 'apply', 'আমন্ত্রণ লিংক কপি হয়েছে।')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 font-bold text-[#065F46]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>লিংক কপি</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleWhatsAppShare(
                      createdInvite.url,
                      `\nনির্ধারিত পদবি: ${ROLE_META[createdInvite.role]?.label || createdInvite.role}\nএককালীন আমন্ত্রণ কোড: ${createdInvite.token}\nমেয়াদ: ${createdInvite.expiresLabel} পর্যন্ত`,
                    )
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#059669] px-3 font-bold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp পাঠান</span>
                </button>
              </div>
            </div>
          )}

          {invites.length > 0 && (
            <div className="space-y-2 border-t border-[#10231C]/8 pt-3">
              <p className="text-xs font-bold text-[#47635A]">সাম্প্রতিক আমন্ত্রণসমূহ</p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {invites.slice(0, 8).map((inv) => {
                  const invUrl = inv.inviteToken
                    ? `${clubApplyUrl}?invite=${encodeURIComponent(inv.id)}&token=${encodeURIComponent(inv.inviteToken)}`
                    : `${clubPageUrl}?invite=${encodeURIComponent(inv.id)}`;
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-[#F8FAF9] px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#10231C]">
                          {inv.targetName || inv.targetMobile || inv.targetEmail}
                        </p>
                        <p className="truncate text-[11px] text-[#47635A]">
                          {ROLE_META[inv.role]?.label || inv.role} ·{' '}
                          {inv.status === 'accepted' ? 'গৃহীত' : inv.status === 'revoked' ? 'বাতিল' : 'অপেক্ষমাণ'}
                          {inv.inviteToken ? ` · ${inv.inviteToken}` : ''}
                        </p>
                      </div>
                      {inv.status === 'pending' && (
                        <div className="flex shrink-0 gap-1.5">
                          {inv.inviteToken && (
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard
                                  .writeText(inv.inviteToken || '')
                                  .then(() => {
                                    setCopiedTokenId(inv.id);
                                    notify('success', 'আমন্ত্রণ কোড কপি হয়েছে।');
                                    window.setTimeout(() => setCopiedTokenId((p) => (p === inv.id ? null : p)), 1800);
                                  })
                                  .catch(() => notify('error', 'কপি করা যায়নি।'));
                              }}
                              className="inline-flex min-h-[32px] items-center rounded-lg border border-[#059669]/25 bg-emerald-50 px-2 text-[11px] font-bold text-[#065F46]"
                            >
                              {copiedTokenId === inv.id ? 'কপি' : 'কোড'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void copyText(invUrl, 'apply', 'আমন্ত্রণ লিংক কপি হয়েছে।')}
                            className="inline-flex min-h-[32px] items-center rounded-lg border border-[#10231C]/12 bg-white px-2 text-[11px] font-bold text-[#065F46]"
                          >
                            লিংক
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleWhatsAppShare(
                                invUrl,
                                `\nনির্ধারিত পদবি: ${ROLE_META[inv.role]?.label || inv.role}${inv.inviteToken ? `\nএককালীন কোড: ${inv.inviteToken}` : ''}`,
                              )
                            }
                            className="inline-flex min-h-[32px] items-center rounded-lg bg-[#059669] px-2 text-[11px] font-bold text-white"
                          >
                            WA
                          </button>
                          <button
                            type="button"
                            disabled={revokingId === inv.id}
                            onClick={() => void handleRevokeInvite(inv.id)}
                            aria-label="আমন্ত্রণ বাতিল"
                            className="inline-flex min-h-[32px] items-center rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      <BottomSheet
        open={confirmRegenOpen}
        onClose={() => {
          if (!codeBusy) setConfirmRegenOpen(false);
        }}
        title="নতুন কোড তৈরি করবেন?"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={codeBusy}
              onClick={() => setConfirmRegenOpen(false)}
              className="tap-scale inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-bold text-[#10231C] disabled:opacity-50"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={codeBusy}
              onClick={() => void handleGenerateCode()}
              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${codeBusy ? 'animate-spin' : ''}`} />
              <span>{codeBusy ? 'তৈরি হচ্ছে…' : 'নতুন কোড তৈরি করুন'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          {clubCode && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#47635A]">বর্তমান কোড</span>
              <span className="font-mono text-lg font-black tracking-widest text-[#065F46]">
                {clubCode}
              </span>
            </div>
          )}
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-semibold text-rose-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>নতুন কোড তৈরি করলে পুরনো কোডটি আর কাজ করবে না।</span>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
