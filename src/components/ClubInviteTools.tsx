import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Hash,
  MessageCircle,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  UserPlus,
} from 'lucide-react';
import QRCode from 'qrcode';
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
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { isValidBdMobile, normalizeMobile } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import { ClubRole } from '../types/club';
import {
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

interface ClubInviteToolsProps {
  clubId: string;
  clubSlug: string;
  clubNameBn: string;
  district?: string;
  initialClubCode?: string;
  canManage?: boolean;
  onToast?: (type: 'success' | 'error', text: string) => void;
}

export function ClubInviteTools({
  clubId,
  clubSlug,
  clubNameBn,
  district = '',
  initialClubCode = '',
  canManage = false,
  onToast,
}: ClubInviteToolsProps) {
  const { firebaseUser, profile } = useAuth();
  const [clubCode, setClubCode] = useState(initialClubCode);
  const [codeBusy, setCodeBusy] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState<'page' | 'apply' | 'code' | null>(null);

  // Committee invite by mobile/email with preselected role
  const [invites, setInvites] = useState<ClubInviteRecord[]>([]);
  const [targetName, setTargetName] = useState('');
  const [targetMobile, setTargetMobile] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [targetRole, setTargetRole] = useState<ClubRole>(ClubRole.MEMBER);
  const [inviteBusy, setInviteBusy] = useState(false);

  useEffect(() => {
    setClubCode(initialClubCode);
  }, [initialClubCode]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://clubmanager-bd.web.app';
  const clubPageUrl = `${origin}/c/${clubSlug}`;
  const clubApplyUrl = `${origin}/c/${clubSlug}/apply`;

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
    if (!canManage || !clubId) return;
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
  }, [canManage, clubId]);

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

  const handleGenerateCode = async () => {
    if (!canManage) return;
    setCodeBusy(true);
    try {
      const nextCode = generateClubCode();
      await setDoc(doc(db, 'clubCodes', nextCode), {
        code: nextCode,
        slug: clubSlug,
        clubId,
        clubNameBn,
        district,
        active: true,
        updatedAt: serverTimestamp(),
      });
      await setDoc(
        doc(db, 'clubSlugs', clubSlug),
        { clubCode: nextCode, updatedAt: serverTimestamp() },
        { merge: true },
      ).catch(() => {});
      await updateDoc(doc(db, 'clubs', clubId), {
        clubCode: nextCode,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      setClubCode(nextCode);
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
    if (!canManage || !firebaseUser) return;
    const cleanEmail = targetEmail.trim().toLowerCase();
    const cleanMobile = normalizeMobile(targetMobile.trim());
    if (!cleanEmail && !isValidBdMobile(cleanMobile)) {
      notify('error', 'আমন্ত্রণের জন্য সঠিক ইমেইল অথবা ১১ সংখ্যার মোবাইল নম্বর দিন।');
      return;
    }
    setInviteBusy(true);
    try {
      const ref = doc(collection(db, 'clubInvites'));
      await setDoc(ref, {
        id: ref.id,
        clubId,
        clubSlug,
        clubNameBn: clubNameBn.slice(0, 140),
        role: targetRole,
        targetName: targetName.trim().slice(0, 100),
        targetEmail: cleanEmail.slice(0, 128),
        targetMobile: cleanMobile.slice(0, 30),
        status: 'pending',
        invitedByUid: firebaseUser.uid,
        invitedByName: (profile?.name || firebaseUser.displayName || 'কমিটি').slice(0, 100),
        acceptedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTargetName('');
      setTargetMobile('');
      setTargetEmail('');
      notify('success', 'কমিটি আমন্ত্রণ লিংক তৈরি হয়েছে। নিচে থেকে WhatsApp বা কপি করুন।');
    } catch {
      notify('error', 'আমন্ত্রণ তৈরি করা যায়নি।');
    } finally {
      setInviteBusy(false);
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
              <p className="mt-0.5 text-xs text-[#47635A]">
                এই QR স্ক্যান করলে সরাসরি {clubNameBn}-এর পাবলিক পেজ ও আবেদন ফর্ম খুলবে।
              </p>
            </div>

            {/* Club Code Box */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5">
              <Hash className="h-4 w-4 text-[#059669]" />
              <span className="text-xs font-semibold text-[#47635A]">ক্লাব কোড:</span>
              {clubCode ? (
                <>
                  <span className="font-mono text-base font-extrabold tracking-widest text-[#065F46]">
                    {clubCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(clubCode, 'code', 'ক্লাব কোড কপি হয়েছে।')}
                    className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-[#065F46] shadow-xs"
                  >
                    {copied === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied === 'code' ? 'কপি' : 'কপি'}</span>
                  </button>
                </>
              ) : (
                <span className="text-xs text-[#47635A]">তৈরি করা হয়নি</span>
              )}
              {canManage && (
                <button
                  type="button"
                  disabled={codeBusy}
                  onClick={() => void handleGenerateCode()}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#059669]/25 bg-white px-2.5 text-xs font-bold text-[#065F46] hover:bg-emerald-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${codeBusy ? 'animate-spin' : ''}`} />
                  <span>{clubCode ? 'নতুন কোড' : 'কোড তৈরি করুন'}</span>
                </button>
              )}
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
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <UserPlus className="h-4.5 w-4.5 text-[#059669]" />
              <span>পদবি নির্ধারণসহ সদস্য/কমিটি আমন্ত্রণ</span>
            </h3>
            <p className="mt-0.5 text-xs text-[#47635A]">
              মোবাইল বা ইমেইল ও পদবি নির্বাচন করে ব্যক্তিগত আমন্ত্রণ লিংক তৈরি করুন।
            </p>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              placeholder="নাম (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <input
              type="tel"
              value={targetMobile}
              onChange={(e) => setTargetMobile(e.target.value)}
              placeholder="মোবাইল (017...)"
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <input
              type="email"
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              placeholder="ইমেইল (ঐচ্ছিক)"
              className="min-h-[44px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <select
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
            <button
              type="submit"
              disabled={inviteBusy}
              className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#065F46] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{inviteBusy ? 'তৈরি হচ্ছে…' : 'আমন্ত্রণ তৈরি'}</span>
            </button>
          </form>

          {invites.length > 0 && (
            <div className="space-y-2 border-t border-[#10231C]/8 pt-3">
              <p className="text-xs font-bold text-[#47635A]">সাম্প্রতিক আমন্ত্রণসমূহ</p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {invites.slice(0, 8).map((inv) => {
                  const invUrl = `${clubPageUrl}?invite=${encodeURIComponent(inv.id)}`;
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
                        </p>
                      </div>
                      {inv.status === 'pending' && (
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyText(invUrl, 'apply', 'আমন্ত্রণ লিংক কপি হয়েছে।')}
                            className="inline-flex min-h-[32px] items-center rounded-lg border border-[#10231C]/12 bg-white px-2 text-[11px] font-bold text-[#065F46]"
                          >
                            কপি
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleWhatsAppShare(
                                invUrl,
                                `\nনির্ধারিত পদবি: ${ROLE_META[inv.role]?.label || inv.role}`,
                              )
                            }
                            className="inline-flex min-h-[32px] items-center rounded-lg bg-[#059669] px-2 text-[11px] font-bold text-white"
                          >
                            WA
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
    </div>
  );
}
