import { useMemo } from 'react';
import { ID_CARD_THEMES, type IdCardThemeKey } from '../lib/idCardTheme';
import { formatDateEn, getBloodGroupLabel } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import { toBanglaDigits } from '../lib/format';
import {
  ClubRole,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  type MemberRecord,
} from '../types/club';

export interface MemberIdCardProps {
  member: MemberRecord;
  photoUrl?: string | null;
  clubNameBn?: string;
  clubNameEn?: string;
  clubLogoUrl?: string | null;
  clubAddress?: string;
  emergencyContact?: string;
  clubCode?: string;
  websiteText?: string;
  qrDataUrl?: string;
  qrLoading?: boolean;
  theme?: IdCardThemeKey;
  side?: 'front' | 'back';
  flipped?: boolean;
  onFlip?: () => void;
  compact?: boolean;
  id?: string;
}

export const DEFAULT_CARD_RULES_BN = [
  '১. এই কার্ডটি শুধু নির্ধারিত সদস্যের জন্য প্রযোজ্য ও হস্তান্তরযোগ্য নয়।',
  '২. ক্লাবের সভা ও অনুষ্ঠানে কার্ডটি সঙ্গে রাখা ও QR যাচাইয়ে প্রদর্শন করা আবশ্যক।',
  '৩. কার্ডটি হারিয়ে গেলে অনুগ্রহ করে ক্লাব অফিসে বা জরুরি নম্বরে যোগাযোগ করুন।',
];

function deriveMonogram(nameEn: string, nameBn: string): string {
  const cleanEn = nameEn.trim();
  if (cleanEn) {
    const letters = cleanEn
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 3)
      .toUpperCase();
    if (letters) return letters;
  }
  return (nameBn.trim().slice(0, 2) || 'CM').toUpperCase();
}

export function MemberIdCardFront({
  member,
  photoUrl,
  clubNameBn = OFFICIAL_CLUB_NAME_BN,
  clubNameEn = OFFICIAL_CLUB_NAME_EN,
  clubLogoUrl,
  clubCode = '',
  websiteText = 'clubmanager-bd.web.app',
  qrDataUrl,
  qrLoading = false,
  theme = 'green',
  compact = false,
}: Omit<MemberIdCardProps, 'side' | 'flipped' | 'onFlip' | 'clubAddress' | 'emergencyContact' | 'id'>) {
  const t = ID_CARD_THEMES[theme] || ID_CARD_THEMES.green;
  const roleMeta = ROLE_META[member.role] || ROLE_META.member;
  const isPresident = member.role === ClubRole.PRESIDENT;
  const isActive = member.status === MemberStatus.ACTIVE;
  const hasLogo = Boolean(clubLogoUrl);
  const monogram = useMemo(() => deriveMonogram(clubNameEn, clubNameBn), [clubNameEn, clubNameBn]);
  const currentYearBn = toBanglaDigits(new Date().getFullYear());
  const isUnknownBlood = !member.bloodGroup || member.bloodGroup === 'unknown';
  const bloodLabel = isUnknownBlood ? getBloodGroupLabel(member.bloodGroup) : member.bloodGroup;
  const areaText = (member.address || '').trim();

  return (
    <div
      className="relative flex aspect-[1011/638] w-full flex-col overflow-hidden rounded-[18px] shadow-[0_18px_44px_-14px_rgba(10,30,22,0.34)] sm:rounded-[20px] select-none"
      style={{
        backgroundColor: t.surfaceBg,
        border: `1px solid ${t.border}`,
        color: t.textPrimary,
      }}
    >
      {/* Subtle geometric card pattern */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 1011 638"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern id={`card-grid-${t.key}-${compact ? 'c' : 'f'}`} width="34" height="34" patternUnits="userSpaceOnUse">
            <circle cx="17" cy="17" r="1.2" fill={t.watermarkColor} />
          </pattern>
        </defs>
        <rect x="0" y="128" width="1011" height="460" fill={`url(#card-grid-${t.key}-${compact ? 'c' : 'f'})`} />
        <circle cx="910" cy="340" r="220" fill={t.watermarkColor} />
      </svg>

      {/* Faint club logo watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center pt-10"
      >
        {hasLogo && clubLogoUrl ? (
          <img
            src={clubLogoUrl}
            alt=""
            className="h-[46%] w-auto rounded-full object-contain opacity-[0.06] grayscale"
          />
        ) : (
          <span
            className="text-[clamp(48px,18vw,148px)] font-black tracking-tighter opacity-[0.05]"
            style={{ color: t.headerBg }}
          >
            {monogram}
          </span>
        )}
      </div>

      {/* Header Band + Thin Gold Rule */}
      <div
        className="relative flex h-[20%] shrink-0 items-center justify-between gap-2 px-[3.8%]"
        style={{
          background: `linear-gradient(120deg, ${t.headerBg} 0%, ${t.headerBgEnd} 100%)`,
          borderBottom: `3px solid ${t.goldLine}`,
        }}
      >
        <div className="flex min-w-0 items-center gap-[clamp(6px,2vw,12px)]">
          {hasLogo && clubLogoUrl ? (
            <img
              src={clubLogoUrl}
              alt={clubNameBn}
              className="aspect-square h-[68%] max-h-12 shrink-0 rounded-full bg-white object-cover p-[1px]"
              style={{ boxShadow: `0 0 0 2px ${t.goldLine}` }}
            />
          ) : (
            <div
              className="flex aspect-square h-[68%] max-h-12 shrink-0 items-center justify-center rounded-full bg-white/12 text-[clamp(10px,2.4vw,15px)] font-black tracking-tight"
              style={{
                color: t.headerText,
                boxShadow: `inset 0 0 0 1.5px ${t.goldLine}`,
              }}
            >
              {monogram}
            </div>
          )}
          <div className="min-w-0">
            <p
              className="truncate text-[clamp(10px,2.9vw,18px)] font-bold leading-tight"
              style={{ color: t.headerText }}
            >
              {clubNameBn}
            </p>
            <p
              className="truncate text-[clamp(7px,1.7vw,11px)] font-medium leading-tight tracking-wide opacity-90"
              style={{ color: t.headerSub }}
            >
              {clubNameEn}
            </p>
          </div>
        </div>
        <span
          className="shrink-0 whitespace-nowrap rounded-md px-[clamp(6px,1.6vw,10px)] py-[clamp(2px,0.5vw,4px)] text-[clamp(7px,1.6vw,10px)] font-bold tracking-wide"
          style={{
            backgroundColor: 'rgba(255,255,255,0.14)',
            color: t.headerText,
            border: `1px solid ${t.goldLine}88`,
          }}
        >
          সদস্য কার্ড
        </span>
      </div>

      {/* Main Printed Body */}
      <div className="relative flex min-h-0 flex-1 items-stretch gap-[3.2%] px-[3.8%] py-[3.1%]">
        {/* Photo column */}
        <div className="flex w-[22.5%] shrink-0 flex-col items-center justify-between gap-1.5">
          <div
            className="aspect-[4/4.6] w-full overflow-hidden rounded-[10px] sm:rounded-[12px]"
            style={{
              backgroundColor: t.photoBg,
              boxShadow: `0 0 0 2px ${t.border}, 0 6px 16px -8px rgba(0,0,0,0.22)`,
            }}
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={member.name}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-[clamp(22px,6.5vw,42px)] font-bold"
                style={{ color: t.photoText }}
              >
                {(member.name.trim()[0] || '?').toUpperCase()}
              </div>
            )}
          </div>

          <div
            className="flex w-full flex-col items-center rounded-md px-1 py-[3px] text-center"
            style={{ backgroundColor: t.surfaceAlt, border: `1px solid ${t.border}` }}
          >
            <div className="flex items-center gap-1">
              <span
                className="inline-block h-[clamp(5px,1.2vw,7px)] w-[clamp(5px,1.2vw,7px)] rounded-full"
                style={{ backgroundColor: isActive ? '#10B981' : '#E11D48' }}
              />
              <span className="text-[clamp(7px,1.5vw,10px)] font-bold leading-none">
                {isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
              </span>
            </div>
            <span
              className="mt-0.5 text-[clamp(6.5px,1.35vw,9px)] font-semibold leading-none tabular-nums"
              style={{ color: t.textMuted }}
            >
              মেয়াদ: {currentYearBn}
            </span>
          </div>
        </div>

        {/* Center Info column */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <h2
              className="truncate text-[clamp(12px,3.6vw,22px)] font-bold leading-[1.18]"
              style={{ color: t.textPrimary }}
            >
              {member.name}
            </h2>

            <div className="mt-[4px] flex flex-wrap items-center gap-1 sm:gap-1.5">
              <span
                className="inline-flex max-w-full items-center truncate rounded-md px-[clamp(6px,1.5vw,9px)] py-[2px] text-[clamp(7.5px,1.8vw,11px)] font-bold leading-tight"
                style={{
                  backgroundColor: isPresident ? t.presidentRoleBg : t.roleBg,
                  color: isPresident ? t.presidentRoleText : t.roleText,
                }}
              >
                {roleMeta.label}
              </span>
              <span
                data-testid="card-blood-pill"
                className="whitespace-nowrap rounded-md px-[clamp(5px,1.4vw,8px)] py-[2px] text-[clamp(7px,1.7vw,11px)] font-bold leading-tight text-white"
                style={{ backgroundColor: isUnknownBlood ? '#64748B' : '#DC2626' }}
              >
                {bloodLabel}
              </span>
            </div>
          </div>

          <div
            className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-[clamp(2px,0.7vw,5px)] text-[clamp(7.5px,1.85vw,12px)] leading-tight"
          >
            <span className="font-semibold" style={{ color: t.textMuted }}>
              আইডি
            </span>
            <span
              className="truncate font-mono font-bold tracking-wide tabular-nums"
              style={{ color: t.textPrimary }}
            >
              {member.memberNumber}
            </span>

            <span className="font-semibold" style={{ color: t.textMuted }}>
              মোবাইল
            </span>
            <span
              className="truncate font-semibold tabular-nums"
              style={{ color: t.textPrimary }}
            >
              {member.mobile || '—'}
            </span>

            {areaText && (
              <>
                <span className="font-semibold" style={{ color: t.textMuted }}>
                  এলাকা
                </span>
                <span className="truncate font-medium" style={{ color: t.textPrimary }}>
                  {areaText}
                </span>
              </>
            )}

            <span className="font-semibold" style={{ color: t.textMuted }}>
              যোগদান
            </span>
            <span
              className="truncate font-semibold tabular-nums"
              style={{ color: t.textPrimary }}
            >
              {formatDateEn(member.joinedDate)}
            </span>
          </div>
        </div>

        {/* Right QR column */}
        <div className="flex w-[22.5%] max-w-[132px] shrink-0 flex-col items-center justify-end gap-1">
          <div
            data-testid="card-qr-box"
            className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[10px] bg-white p-[6%] sm:rounded-[12px]"
            style={{ border: `1.5px solid ${t.border}` }}
          >
            {qrLoading ? (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-200 border-t-[#059669]" />
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="সদস্য যাচাই QR কোড"
                className="block h-full w-full object-contain"
              />
            ) : (
              <span className="text-center text-[clamp(6.5px,1.5vw,9px)] font-semibold text-slate-400">
                QR
              </span>
            )}
          </div>
          <span
            data-testid="card-scan-label"
            className="whitespace-nowrap text-center text-[clamp(6.5px,1.45vw,9px)] font-bold leading-none"
            style={{ color: t.textMuted }}
          >
            স্ক্যান করুন
          </span>
        </div>
      </div>

      {/* Footer Strip */}
      <div
        className="relative flex h-[7.8%] shrink-0 items-center justify-between gap-2 px-[3.8%] text-[clamp(6.5px,1.5vw,10px)] font-semibold tracking-wide"
        style={{
          backgroundColor: t.footerBg,
          color: t.footerText,
          borderTop: `1.5px solid ${t.goldLine}`,
        }}
      >
        <span className="truncate font-mono">
          {clubCode ? `ক্লাব কোড: ${clubCode}` : clubNameEn}
        </span>
        <span className="truncate opacity-90">{websiteText}</span>
      </div>
    </div>
  );
}

export function MemberIdCardBack({
  clubNameBn = OFFICIAL_CLUB_NAME_BN,
  clubNameEn = OFFICIAL_CLUB_NAME_EN,
  clubAddress = '',
  emergencyContact = '',
  theme = 'green',
}: Pick<MemberIdCardProps, 'clubNameBn' | 'clubNameEn' | 'clubAddress' | 'emergencyContact' | 'theme'>) {
  const t = ID_CARD_THEMES[theme] || ID_CARD_THEMES.green;

  return (
    <div
      className="relative flex aspect-[1011/638] w-full flex-col overflow-hidden rounded-[18px] shadow-[0_18px_44px_-14px_rgba(10,30,22,0.34)] sm:rounded-[20px] select-none"
      style={{
        backgroundColor: t.surfaceBg,
        border: `1px solid ${t.border}`,
        color: t.textPrimary,
      }}
    >
      {/* Top thin band */}
      <div
        className="flex h-[13.5%] shrink-0 items-center justify-between gap-2 px-[4%]"
        style={{
          background: `linear-gradient(120deg, ${t.headerBg} 0%, ${t.headerBgEnd} 100%)`,
          borderBottom: `3px solid ${t.goldLine}`,
        }}
      >
        <span
          className="truncate text-[clamp(9px,2.4vw,14px)] font-bold"
          style={{ color: t.headerText }}
        >
          {clubNameBn}
        </span>
        <span
          className="truncate text-[clamp(7px,1.5vw,10px)] font-medium opacity-85"
          style={{ color: t.headerSub }}
        >
          {clubNameEn}
        </span>
      </div>

      {/* Back body */}
      <div className="flex min-h-0 flex-1 flex-col justify-between px-[4.2%] py-[3.4%]">
        <div className="grid grid-cols-1 gap-[clamp(4px,1.2vw,10px)] sm:grid-cols-2">
          <div
            className="rounded-lg px-[3%] py-[2%]"
            style={{ backgroundColor: t.surfaceAlt, border: `1px solid ${t.border}` }}
          >
            <p className="text-[clamp(6.5px,1.5vw,10px)] font-bold" style={{ color: t.textMuted }}>
              ক্লাবের ঠিকানা
            </p>
            <p className="mt-0.5 line-clamp-2 text-[clamp(7.5px,1.8vw,12px)] font-semibold leading-snug">
              {clubAddress.trim() || 'ক্লাব অফিস প্রাঙ্গণ'}
            </p>
          </div>
          <div
            className="rounded-lg px-[3%] py-[2%]"
            style={{ backgroundColor: t.surfaceAlt, border: `1px solid ${t.border}` }}
          >
            <p className="text-[clamp(6.5px,1.5vw,10px)] font-bold" style={{ color: t.textMuted }}>
              জরুরি যোগাযোগ
            </p>
            <p className="mt-0.5 truncate font-mono text-[clamp(8px,2vw,13px)] font-bold tabular-nums">
              {emergencyContact.trim() || '—'}
            </p>
          </div>
        </div>

        {/* 3 short rules */}
        <div className="space-y-[clamp(2px,0.55vw,4px)] py-[1%]">
          <p className="text-[clamp(7px,1.6vw,10px)] font-bold" style={{ color: t.accentText }}>
            নিয়মাবলি
          </p>
          {DEFAULT_CARD_RULES_BN.map((line) => (
            <p
              key={line}
              className="text-[clamp(7px,1.65vw,11px)] leading-snug"
              style={{ color: t.textPrimary }}
            >
              {line}
            </p>
          ))}
        </div>

        {/* Signature line */}
        <div className="flex items-end justify-end pt-1">
          <div className="w-[34%] min-w-[100px] text-center">
            <div
              className="mx-auto mb-1 h-[1.5px] w-full"
              style={{ backgroundColor: t.textPrimary, opacity: 0.55 }}
            />
            <p className="text-[clamp(7.5px,1.7vw,11px)] font-bold" style={{ color: t.textPrimary }}>
              সভাপতি
            </p>
          </div>
        </div>
      </div>

      {/* Back footer */}
      <div
        className="flex h-[7.8%] shrink-0 items-center justify-between px-[4%] text-[clamp(6.5px,1.45vw,10px)] font-semibold"
        style={{
          backgroundColor: t.footerBg,
          color: t.footerText,
          borderTop: `1.5px solid ${t.goldLine}`,
        }}
      >
        <span>Developed by XADIK</span>
        <span className="opacity-80">কর্তৃপক্ষ কর্তৃক ইস্যুকৃত</span>
      </div>
    </div>
  );
}

/**
 * Interactive flip-capable member ID card matching exact PNG download & print output.
 */
export function MemberIdCard(props: MemberIdCardProps) {
  const { flipped = false, onFlip, id, side } = props;

  if (side === 'front') {
    return (
      <div id={id} className="w-full">
        <MemberIdCardFront {...props} />
      </div>
    );
  }
  if (side === 'back') {
    return (
      <div id={id} className="w-full">
        <MemberIdCardBack
          clubNameBn={props.clubNameBn}
          clubNameEn={props.clubNameEn}
          clubAddress={props.clubAddress}
          emergencyContact={props.emergencyContact}
          theme={props.theme}
        />
      </div>
    );
  }

  return (
    <div
      id={id}
      onClick={onFlip}
      onKeyDown={(e) => {
        if (onFlip && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onFlip();
        }
      }}
      role={onFlip ? 'button' : undefined}
      tabIndex={onFlip ? 0 : undefined}
      aria-label={onFlip ? (flipped ? 'কার্ডের সামনের দিক দেখুন' : 'কার্ডের পিছনের দিক দেখুন') : undefined}
      className={`group relative w-full ${onFlip ? 'cursor-pointer' : ''} [perspective:1400px]`}
    >
      <div
        className="relative w-full transition-transform duration-500 [transform-style:preserve-3d]"
        style={{ transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
      >
        <div className="[backface-visibility:hidden]">
          <MemberIdCardFront {...props} />
        </div>
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <MemberIdCardBack
            clubNameBn={props.clubNameBn}
            clubNameEn={props.clubNameEn}
            clubAddress={props.clubAddress}
            emergencyContact={props.emergencyContact}
            theme={props.theme}
          />
        </div>
      </div>
    </div>
  );
}
