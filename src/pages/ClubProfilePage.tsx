import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  MapPin,
  Palette,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { BrandMark } from '../components/BrandMark';
import { ClubQuickLinksCard } from '../components/ClubQuickLinks';
import { DEFAULT_CLUB_PROFILE, useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useCardApplication } from '../context/CardApplicationContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useMembers } from '../context/MembersContext';
import { usePlatform } from '../context/PlatformContext';
import { useClubAccess } from '../lib/accessControl';
import { db, handleFirestoreError } from '../lib/firebase';
import { getSaveErrorMessage } from '../lib/errors';
import { compressImageToDataUrl } from '../lib/image';
import {
  ID_CARD_THEME_LIST,
  saveClubIdCardTheme,
  useClubIdCardTheme,
  type IdCardThemeKey,
} from '../lib/idCardTheme';
import { deriveClubMonogram } from '../lib/clubBranding';
import { formatCount, toBanglaDigits } from '../lib/format';
import { computeActiveMemberCount, syncClubBrandEverywhere } from '../lib/publicClubSync';
import {
  ClubRole,
  FIELD_LIMITS,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  OperationType,
} from '../types/club';
import { OWNER_CLUB_ID, OWNER_CLUB_SLUG } from '../types/platform';

interface ClubProfilePageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function ClubProfilePage({ onToast }: ClubProfilePageProps) {
  const { firebaseUser, clubProfile, clubLogoUrl } = useAuth();
  const { effectiveRole } = useRoleView();
  const { syncPublicClubInfo } = useCardApplication();
  const { members } = useMembers();
  const { activeClub } = usePlatform();
  const { isDemo, triggerReadOnly } = useDemoMode();
  const clubSlug = activeClub?.slug || OWNER_CLUB_SLUG;
  const clubIdForMeta = activeClub?.id || OWNER_CLUB_ID;
  const cardTheme = useClubIdCardTheme(clubSlug, isDemo);
  const [savingTheme, setSavingTheme] = useState<IdCardThemeKey | null>(null);
  const [heroCover, setHeroCover] = useState<{ desktop?: string; mobile?: string; fallback?: string }>({});
  const clubAccess = useClubAccess(OWNER_CLUB_ID, effectiveRole, firebaseUser?.uid);
  const activeMemberCount = computeActiveMemberCount(members);
  const isPresident = effectiveRole === ClubRole.PRESIDENT;

  useEffect(() => {
    if (isDemo || !clubSlug) {
      setHeroCover({});
      return;
    }
    let alive = true;
    getDoc(doc(db, 'publicClubPages', clubSlug))
      .then((snap) => {
        if (!alive || !snap.exists()) return;
        const data = snap.data() as {
          desktopCoverUrl?: string;
          mobileCoverUrl?: string;
          coverUrl?: string;
        };
        setHeroCover({
          desktop: data.desktopCoverUrl || '',
          mobile: data.mobileCoverUrl || '',
          fallback: data.coverUrl || '',
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [clubSlug, isDemo]);
  const canEditQuickLinks = isPresident || clubAccess.can('settings', 'edit');

  const handleSelectCardTheme = async (nextKey: IdCardThemeKey) => {
    if (!isPresident) return;
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (nextKey === cardTheme || savingTheme) return;
    setSavingTheme(nextKey);
    try {
      await saveClubIdCardTheme(clubSlug, clubIdForMeta, nextKey);
      onToast('success', 'ID কার্ডের রঙ পরিবর্তন হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setSavingTheme(null);
    }
  };

  const saved = clubProfile || DEFAULT_CLUB_PROFILE;

  const [editOpen, setEditOpen] = useState(false);
  const [nameEn, setNameEn] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [address, setAddress] = useState('');
  const [foundedDate, setFoundedDate] = useState('');
  const [about, setAbout] = useState('');
  const [bkashNumber, setBkashNumber] = useState('');
  const [draftLogoUrl, setDraftLogoUrl] = useState<string | null>(null);
  const [logoChanged, setLogoChanged] = useState(false);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickLogoInputRef = useRef<HTMLInputElement>(null);

  const openEditor = () => {
    setNameEn(saved.nameEn || OFFICIAL_CLUB_NAME_EN);
    setNameBn(saved.nameBn || OFFICIAL_CLUB_NAME_BN);
    setAddress(saved.address || '');
    setFoundedDate(saved.foundedDate || '');
    setAbout(saved.about || '');
    setBkashNumber(saved.bkashNumber || '');
    setDraftLogoUrl(clubLogoUrl);
    setLogoChanged(false);
    setLogoRemoved(false);
    setFormError(null);
    setEditOpen(true);
  };

  const closeEditor = () => {
    if (saving || logoBusy) return;
    setEditOpen(false);
    setFormError(null);
  };

  const handleDraftLogoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setLogoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        200000,
        320,
      );
      setDraftLogoUrl(compressed);
      setLogoChanged(true);
      setLogoRemoved(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ছবিটি নির্বাচন করা যায়নি।');
    } finally {
      setLogoBusy(false);
    }
  };

  const handleQuickLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!file || !firebaseUser || !isPresident) return;

    setLogoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        200000,
        320,
      );
      const clubRef = doc(db, 'club', 'profile');
      const logoRef = doc(db, 'clubAssets', 'logo');
      const clubSnap = await getDoc(clubRef);
      const batch = writeBatch(db);

      batch.set(logoRef, {
        dataUrl: compressed,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });

      if (clubSnap.exists()) {
        batch.update(clubRef, {
          hasLogo: true,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(clubRef, {
          nameEn: saved.nameEn || OFFICIAL_CLUB_NAME_EN,
          nameBn: saved.nameBn || OFFICIAL_CLUB_NAME_BN,
          address: saved.address || '',
          foundedDate: saved.foundedDate || '',
          about: saved.about || '',
          hasLogo: true,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await syncPublicClubInfo({
        hasLogo: true,
        logoDataUrl: compressed,
      });
      const brandRes = await syncClubBrandEverywhere({
        clubId: clubIdForMeta,
        slug: clubSlug,
        isOwnerClub: clubIdForMeta === OWNER_CLUB_ID,
        nameEn: saved.nameEn || OFFICIAL_CLUB_NAME_EN,
        nameBn: saved.nameBn || OFFICIAL_CLUB_NAME_BN,
        district: activeClub?.district || '',
        clubCode: activeClub?.clubCode,
        memberCount: activeMemberCount,
        hasLogo: true,
        logoDataUrl: compressed,
        updatedBy: firebaseUser.uid,
        verifyPublicRead: true,
      });
      if (!brandRes.verified) {
        onToast('error', brandRes.error || 'পাবলিক পেজে নতুন লোগো নিশ্চিত হয়নি।');
        return;
      }
      onToast('success', 'ক্লাবের লোগো সব জায়গায় সংরক্ষিত হয়েছে।');
    } catch (err) {
      if (err instanceof Error && !err.message.includes('permission')) {
        onToast('error', err.message);
      } else {
        onToast('error', getSaveErrorMessage(err));
        handleFirestoreError(err, OperationType.WRITE, 'clubAssets/logo');
      }
    } finally {
      setLogoBusy(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      triggerReadOnly();
      return;
    }
    if (!firebaseUser || !isPresident) return;
    setFormError(null);

    const cleanEn = nameEn.trim();
    const cleanBn = nameBn.trim();
    const cleanAddress = address.trim();
    const cleanDate = foundedDate.trim();
    const cleanAbout = about.trim();

    if (!cleanEn) {
      setFormError('ক্লাবের ইংরেজি নাম লিখুন।');
      return;
    }
    if (!cleanBn) {
      setFormError('ক্লাবের বাংলা নাম লিখুন।');
      return;
    }

    setSaving(true);
    try {
      const clubRef = doc(db, 'club', 'profile');
      const logoRef = doc(db, 'clubAssets', 'logo');
      const clubSnap = await getDoc(clubRef);

      const finalHasLogo = logoRemoved
        ? false
        : logoChanged
          ? Boolean(draftLogoUrl)
          : Boolean(saved.hasLogo);

      const batch = writeBatch(db);
      const payload = {
        nameEn: cleanEn.slice(0, FIELD_LIMITS.CLUB_NAME_EN_MAX),
        nameBn: cleanBn.slice(0, FIELD_LIMITS.CLUB_NAME_BN_MAX),
        address: cleanAddress.slice(0, FIELD_LIMITS.ADDRESS_MAX),
        foundedDate: cleanDate.slice(0, FIELD_LIMITS.FOUNDED_DATE_MAX),
        about: cleanAbout.slice(0, FIELD_LIMITS.CLUB_ABOUT_MAX),
        hasLogo: finalHasLogo,
        bkashNumber: bkashNumber.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      };

      if (clubSnap.exists()) {
        batch.update(clubRef, payload);
      } else {
        batch.set(clubRef, payload);
      }

      if (logoChanged && draftLogoUrl) {
        batch.set(logoRef, {
          dataUrl: draftLogoUrl,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else if (logoRemoved && saved.hasLogo) {
        batch.delete(logoRef);
      }

      const syncedLogoUrl = finalHasLogo
        ? logoChanged
          ? draftLogoUrl || ''
          : clubLogoUrl || ''
        : '';
      await batch.commit();
      await syncPublicClubInfo({
        nameEn: payload.nameEn,
        nameBn: payload.nameBn,
        hasLogo: finalHasLogo,
        logoDataUrl: syncedLogoUrl,
      });
      const brandRes = await syncClubBrandEverywhere({
        clubId: clubIdForMeta,
        slug: clubSlug,
        isOwnerClub: clubIdForMeta === OWNER_CLUB_ID,
        nameEn: payload.nameEn,
        nameBn: payload.nameBn,
        district: activeClub?.district || '',
        clubCode: activeClub?.clubCode,
        memberCount: activeMemberCount,
        hasLogo: finalHasLogo,
        logoDataUrl: syncedLogoUrl,
        updatedBy: firebaseUser.uid,
        verifyPublicRead: true,
      });
      if (!brandRes.verified) {
        setFormError(brandRes.error || 'পাবলিক পেজে পরিবর্তন নিশ্চিত হয়নি।');
        return;
      }
      setEditOpen(false);
      onToast('success', 'ক্লাব প্রোফাইল ও পাবলিক পেজ সংরক্ষিত হয়েছে।');
    } catch (err) {
      setFormError(getSaveErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.WRITE, 'club/profile');
      } catch {
        // Error logged with structured JSON context while keeping sheet open for user
      }
    } finally {
      setSaving(false);
    }
  };

  const hasSavedLogo = Boolean(saved.hasLogo && clubLogoUrl);

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-[360px_1fr] lg:items-start lg:gap-5 lg:space-y-0">
      {/* Hero Club Card */}
      <section className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white lg:sticky lg:top-20">
        <div className="relative h-20 overflow-hidden border-b-2 border-[#D4A843]/60 bg-[#064E3B]">
          {(heroCover.desktop || heroCover.fallback || heroCover.mobile) ? (
            <>
              <img
                src={heroCover.desktop || heroCover.fallback || heroCover.mobile}
                alt=""
                aria-hidden="true"
                className="hidden h-full w-full object-cover sm:block"
              />
              <img
                src={heroCover.mobile || heroCover.fallback || heroCover.desktop}
                alt=""
                aria-hidden="true"
                className="block h-full w-full object-cover sm:hidden"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#042A20]/75 via-[#064E3B]/35 to-transparent"
              />
            </>
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-2 -top-3 select-none text-6xl font-black tracking-tighter text-white/[0.08]"
            >
              {deriveClubMonogram(saved.nameEn, saved.nameBn)}
            </span>
          )}
        </div>
        <div className="-mt-10 px-5 pb-6 text-center sm:px-6">
          <div className="relative flex flex-col items-center">
            <div className="rounded-full bg-white p-1 shadow-sm ring-1 ring-[#D4A843]/50">
              <BrandMark logoUrl={clubLogoUrl} monogram={deriveClubMonogram(saved.nameEn, saved.nameBn)} size="xl" />
            </div>
            <h1 className="mt-3.5 text-xl font-bold leading-snug text-[#10231C] break-words">
              {saved.nameBn || OFFICIAL_CLUB_NAME_BN}
            </h1>
            <p className="mt-0.5 text-sm font-medium text-[#47635A] break-words">
              {saved.nameEn || OFFICIAL_CLUB_NAME_EN}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-[#064E3B]">
              <span className="rounded-lg border border-[#064E3B]/15 bg-[#ECF3F0] px-2.5 py-1 tabular-nums">
                সদস্য: {formatCount(activeMemberCount, 'bn')} জন
              </span>
              {saved.foundedDate && (
                <span className="rounded-lg border border-[#D4A843]/40 bg-[#FBF7EC] px-2.5 py-1 text-[#6B4F10]">
                  প্রতিষ্ঠা: {toBanglaDigits(saved.foundedDate)}
                </span>
              )}
            </div>

            {isPresident && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <input
                  ref={quickLogoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleQuickLogoUpload}
                />
                <button
                  type="button"
                  onClick={() => quickLogoInputRef.current?.click()}
                  disabled={logoBusy}
                  className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-bold text-[#10231C] hover:bg-[#F3F6F5] disabled:opacity-60"
                >
                  <Camera className="h-4 w-4 shrink-0 text-[#064E3B]" />
                  <span>
                    {logoBusy
                      ? 'সংরক্ষণ হচ্ছে…'
                      : hasSavedLogo
                        ? 'লোগো পরিবর্তন'
                        : 'লোগো আপলোড'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openEditor}
                  className="tap-scale inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#064E3B] px-3.5 text-xs font-bold text-white hover:bg-[#053D2E]"
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0" />
                  <span>তথ্য সম্পাদনা</span>
                </button>
              </div>
            )}

            {isPresident && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 text-xs font-medium">
                {hasSavedLogo && (
                  <span className="inline-flex items-center gap-1 text-[#065F46]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>লোগো সংরক্ষিত</span>
                  </span>
                )}
                {!isDemo && clubSlug && (
                  <Link
                    to={`/c/${clubSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#064E3B] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>পাবলিক পেজ দেখুন</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Club Details Column */}
      <div className="space-y-4">
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <article className="rounded-2xl border border-[#10231C]/10 bg-white p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#064E3B]">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">ঠিকানা</h2>
              <p className="mt-1 break-words text-sm font-bold leading-snug text-[#10231C]">
                {saved.address ? saved.address : 'এখনো যুক্ত করা হয়নি'}
              </p>
            </div>
          </div>
        </article>

        <article className="rounded-2xl border border-[#10231C]/10 bg-white p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#064E3B]">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-semibold text-[#47635A]">প্রতিষ্ঠার তারিখ</h2>
              <p className="mt-1 break-words text-sm font-bold leading-snug text-[#10231C]">
                {saved.foundedDate ? toBanglaDigits(saved.foundedDate) : 'এখনো যুক্ত করা হয়নি'}
              </p>
            </div>
          </div>
        </article>
      </section>

      <article className="rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#064E3B]">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xs font-semibold text-[#47635A]">ক্লাব সম্পর্কে</h2>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#10231C]">
              {saved.about ? saved.about : 'ক্লাবের বিবরণ এখনো যুক্ত করা হয়নি।'}
            </p>
            {saved.bkashNumber && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#10231C]/10 bg-[#F3F6F5] px-3 py-1.5 text-xs font-semibold text-[#10231C]">
                bKash: <span className="tabular-nums text-[#064E3B]">{toBanglaDigits(saved.bkashNumber)}</span>
              </p>
            )}
          </div>
        </div>
      </article>

      <ClubQuickLinksCard
        clubId={OWNER_CLUB_ID}
        slug={OWNER_CLUB_SLUG}
        updatedBy={firebaseUser?.uid}
        canEdit={canEditQuickLinks}
        onNotice={onToast}
      />

      {isPresident && (
        <section className="rounded-2xl border border-[#10231C]/10 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#064E3B]">
              <Palette className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold text-[#10231C]">ID কার্ডের রঙ</h2>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ID_CARD_THEME_LIST.map((item) => {
              const active = cardTheme === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={savingTheme !== null}
                  onClick={() => void handleSelectCardTheme(item.key)}
                  className={`tap-scale flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                    active
                      ? 'border-[#064E3B] bg-[#F3F6F5] text-[#064E3B]'
                      : 'border-[#10231C]/10 bg-white text-[#47635A] hover:bg-[#F8FAF9]'
                  }`}
                >
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ring-[#D4A843]/70"
                    style={{ backgroundColor: item.swatch }}
                  >
                    {active && <Check className="h-3 w-3 text-white" />}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <Link
        to="/club/summary"
        className="tap-scale flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-4 text-xs font-bold text-[#064E3B] hover:bg-[#F3F6F5]"
      >
        <Sparkles className="h-4 w-4 text-[#B88A24]" />
        <span>আমাদের ক্লাব সারাংশ দেখুন</span>
      </Link>
      </div>

      {/* Edit Club Bottom Sheet (President only) */}
      <BottomSheet
        open={editOpen}
        size="lg"
        onClose={closeEditor}
        title="ক্লাব প্রোফাইল সম্পাদনা"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={closeEditor}
              disabled={saving || logoBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base font-semibold text-[#47635A] hover:text-[#10231C] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="club-edit-form"
              disabled={saving || logoBusy}
              className="tap-scale min-h-[50px] rounded-2xl bg-[#059669] px-4 text-base font-bold text-white shadow-sm hover:bg-[#065F46] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="club-edit-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {formError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {formError}
            </div>
          )}

          {/* Logo upload section inside sheet */}
          <div className="flex items-center gap-4 rounded-2xl border border-[#065F46]/12 bg-white/85 p-3.5">
            <BrandMark
              logoUrl={logoRemoved ? null : draftLogoUrl}
              monogram={deriveClubMonogram(nameEn || saved.nameEn, nameBn || saved.nameBn)}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#10231C]">
                {!logoRemoved && draftLogoUrl
                  ? 'লোগো আপলোড করা আছে'
                  : 'ক্লাবের লোগো'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleDraftLogoPick}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={logoBusy || saving}
                  className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-200"
                >
                  <Camera className="h-4 w-4" />
                  <span>
                    {logoBusy
                      ? 'প্রক্রিয়া হচ্ছে…'
                      : !logoRemoved && draftLogoUrl
                        ? 'পরিবর্তন করুন'
                        : 'ছবি বেছে নিন'}
                  </span>
                </button>
                {!logoRemoved && draftLogoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftLogoUrl(null);
                      setLogoRemoved(true);
                      setLogoChanged(false);
                    }}
                    disabled={logoBusy || saving}
                    className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>মুছুন</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0">
            <div>
              <label htmlFor="club-name-en" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের নাম (ইংরেজি)
              </label>
              <input
                id="club-name-en"
                type="text"
                maxLength={FIELD_LIMITS.CLUB_NAME_EN_MAX}
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="যেমন: Your Club Name"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="club-name-bn" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ক্লাবের নাম (বাংলা)
              </label>
              <input
                id="club-name-bn"
                type="text"
                maxLength={FIELD_LIMITS.CLUB_NAME_BN_MAX}
                value={nameBn}
                onChange={(e) => setNameBn(e.target.value)}
                placeholder="যেমন: আপনার ক্লাবের বাংলা নাম"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="club-address" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                ঠিকানা
              </label>
              <input
                id="club-address"
                type="text"
                maxLength={FIELD_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="যেমন: এলাকা/বাজার, উপজেলা, জেলা"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>

            <div>
              <label htmlFor="club-founded" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
                প্রতিষ্ঠার তারিখ
              </label>
              <input
                id="club-founded"
                type="text"
                maxLength={FIELD_LIMITS.FOUNDED_DATE_MAX}
                value={foundedDate}
                onChange={(e) => setFoundedDate(e.target.value)}
                placeholder="যেমন: ১৫ জানুয়ারি ২০২৩"
                className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="club-about" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ক্লাব সম্পর্কে
            </label>
            <textarea
              id="club-about"
              rows={4}
              maxLength={FIELD_LIMITS.CLUB_ABOUT_MAX}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="যেমন: শিক্ষা, ক্রীড়া ও সামাজিক উন্নয়নে নিবেদিত একটি ছাত্র সংগঠন।"
              className="w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 py-3 text-base leading-relaxed text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>

          <div>
            <label htmlFor="club-bkash" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
              ক্লাবের bKash নম্বর (ঐচ্ছিক — সাহায্যের জন্য)
            </label>
            <input
              id="club-bkash"
              type="tel"
              inputMode="tel"
              maxLength={FIELD_LIMITS.PHONE_MAX}
              value={bkashNumber}
              onChange={(e) => setBkashNumber(e.target.value)}
              placeholder="যেমন: 017XXXXXXXX"
              className="min-h-[50px] w-full rounded-2xl border border-[#065F46]/15 bg-white px-4 text-base tabular-nums text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
