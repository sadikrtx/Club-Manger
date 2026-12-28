import QRCode from 'qrcode';
import { DEFAULT_CARD_RULES_BN } from '../components/MemberIdCard';
import { ID_CARD_THEMES, type IdCardThemeKey } from './idCardTheme';
import { formatDateEn, getBloodGroupLabel } from './members';
import { ROLE_META } from './roles';
import { toBanglaDigits } from './format';
import {
  ClubRole,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  type MemberRecord,
} from '../types/club';

function loadImg(src: string, timeoutMs = 3000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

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

export interface RenderCardPngOptions {
  member: MemberRecord;
  photoUrl: string | null;
  clubNameEn?: string;
  clubNameBn?: string;
  clubLogoUrl?: string | null;
  clubAddress?: string;
  emergencyContact?: string;
  clubCode?: string;
  websiteText?: string;
  theme?: IdCardThemeKey;
  verifyUrl: string;
  includeBack?: boolean;
}

const CARD_W = 1011; // 85.6mm @ 300dpi
const CARD_H = 638; // 53.98mm @ 300dpi
const FONT_STACK = '"Hind Siliguri", system-ui, -apple-system, sans-serif';
const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, monospace';

async function drawFrontOnCanvas(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  opts: RenderCardPngOptions,
  logoImg: HTMLImageElement | null,
  photoImg: HTMLImageElement | null,
) {
  const t = ID_CARD_THEMES[opts.theme || 'green'] || ID_CARD_THEMES.green;
  const clubBn = opts.clubNameBn || OFFICIAL_CLUB_NAME_BN;
  const clubEn = opts.clubNameEn || OFFICIAL_CLUB_NAME_EN;
  const monogram = deriveMonogram(clubEn, clubBn);

  ctx.save();
  ctx.translate(ox, oy);

  // Outer rounded card clip + fill
  roundRect(ctx, 0, 0, CARD_W, CARD_H, 36);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = t.surfaceBg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle dot pattern & geometric circle
  ctx.fillStyle = t.watermarkColor;
  for (let py = 148; py < 580; py += 34) {
    for (let px = 24; px < CARD_W; px += 34) {
      ctx.beginPath();
      ctx.arc(px, py, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(910, 340, 220, 0, Math.PI * 2);
  ctx.fill();

  // Faint watermark
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.055;
    const wm = 230;
    ctx.beginPath();
    ctx.arc(CARD_W / 2, 360, wm / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, CARD_W / 2 - wm / 2, 360 - wm / 2, wm, wm);
    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = t.headerBg;
    ctx.font = `900 170px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(monogram, CARD_W / 2, 365);
    ctx.restore();
  }

  // Header band
  const headerH = 128;
  const hGrad = ctx.createLinearGradient(0, 0, CARD_W, headerH);
  hGrad.addColorStop(0, t.headerBg);
  hGrad.addColorStop(1, t.headerBgEnd);
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, CARD_W, headerH);

  // Gold thin rule under header
  ctx.fillStyle = t.goldLine;
  ctx.fillRect(0, headerH - 5, CARD_W, 5);

  // Logo circle left
  const logoCx = 82;
  const logoCy = 61;
  const logoR = 40;
  ctx.save();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR + 3, 0, Math.PI * 2);
  ctx.fillStyle = t.goldLine;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(logoCx, logoCy, logoR, 0, Math.PI * 2);
  ctx.fillStyle = logoImg ? '#FFFFFF' : 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoCx - logoR, logoCy - logoR, logoR * 2, logoR * 2);
  } else {
    ctx.fillStyle = t.headerText;
    ctx.font = `800 28px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(monogram, logoCx, logoCy + 2);
  }
  ctx.restore();

  // Club names
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = t.headerText;
  ctx.font = `700 34px ${FONT_STACK}`;
  ctx.fillText(clubBn, 144, 24, 650);

  ctx.fillStyle = t.headerSub;
  ctx.font = `600 19px ${FONT_STACK}`;
  ctx.fillText(clubEn, 144, 72, 650);

  // Top-right badge
  roundRect(ctx, CARD_W - 184, 38, 144, 46, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.strokeStyle = t.goldLine;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = t.headerText;
  ctx.font = `700 19px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('সদস্য কার্ড', CARD_W - 112, 62);

  // Left: Rounded-square member photo + status pill
  const sidePad = 38;
  const photoX = sidePad;
  const photoY = 166;
  const photoW = 216;
  const photoH = 250;

  ctx.save();
  roundRect(ctx, photoX, photoY, photoW, photoH, 20);
  ctx.fillStyle = t.photoBg;
  ctx.fill();
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.clip();
  if (photoImg) {
    const scale = Math.max(photoW / photoImg.width, photoH / photoImg.height);
    const dw = photoImg.width * scale;
    const dh = photoImg.height * scale;
    ctx.drawImage(photoImg, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 4, dw, dh);
  } else {
    ctx.fillStyle = t.photoText;
    ctx.font = `700 84px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((opts.member.name.trim()[0] || '?').toUpperCase(), photoX + photoW / 2, photoY + photoH / 2 + 4);
  }
  ctx.restore();

  // Status box beneath photo
  const statusY = photoY + photoH + 20;
  roundRect(ctx, photoX, statusY, photoW, 92, 14);
  ctx.fillStyle = t.surfaceAlt;
  ctx.fill();
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  const isActive = opts.member.status === 'active';
  ctx.beginPath();
  ctx.arc(photoX + 68, statusY + 32, 9, 0, Math.PI * 2);
  ctx.fillStyle = isActive ? '#10B981' : '#E11D48';
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = t.textPrimary;
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillText(isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়', photoX + 86, statusY + 33);

  ctx.textAlign = 'center';
  ctx.fillStyle = t.textMuted;
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.fillText(`মেয়াদ: ${toBanglaDigits(new Date().getFullYear())}`, photoX + photoW / 2, statusY + 66);

  // Center info column
  const infoX = 286;
  const qrSize = 212;
  const qrX = CARD_W - sidePad - qrSize;
  const qrY = 278;
  const maxInfoW = qrX - infoX - 24;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = t.textPrimary;
  ctx.font = `700 40px ${FONT_STACK}`;
  ctx.fillText(opts.member.name, infoX, 166, maxInfoW);

  // Role badge (President = gold)
  const isPresident = opts.member.role === ClubRole.PRESIDENT;
  const roleLabel = ROLE_META[opts.member.role]?.label || 'সদস্য';
  ctx.font = `700 21px ${FONT_STACK}`;
  const roleW = Math.min(maxInfoW - 108, Math.max(96, ctx.measureText(roleLabel).width + 32));
  roundRect(ctx, infoX, 228, roleW, 40, 10);
  ctx.fillStyle = isPresident ? t.presidentRoleBg : t.roleBg;
  ctx.fill();
  ctx.fillStyle = isPresident ? t.presidentRoleText : t.roleText;
  ctx.textBaseline = 'middle';
  ctx.fillText(roleLabel, infoX + 16, 249, roleW - 24);

  // Blood group red badge
  const isUnknownBg = !opts.member.bloodGroup || opts.member.bloodGroup === 'unknown';
  const bloodText = isUnknownBg ? getBloodGroupLabel(opts.member.bloodGroup) : opts.member.bloodGroup;
  ctx.font = `700 20px ${FONT_STACK}`;
  const bloodW = Math.max(66, ctx.measureText(bloodText).width + 26);
  roundRect(ctx, infoX + roleW + 12, 228, bloodW, 40, 10);
  ctx.fillStyle = isUnknownBg ? '#64748B' : '#DC2626';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(bloodText, infoX + roleW + 12 + bloodW / 2, 249);

  // Key-value metadata
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'আইডি', value: opts.member.memberNumber, mono: true },
    { label: 'মোবাইল', value: opts.member.mobile || '—' },
  ];
  const areaText = (opts.member.address || '').trim();
  if (areaText) rows.push({ label: 'এলাকা', value: areaText });
  rows.push({ label: 'যোগদান', value: formatDateEn(opts.member.joinedDate) });

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let rowY = 304;
  const rowStep = rows.length === 4 ? 54 : 66;
  for (const r of rows) {
    ctx.fillStyle = t.textMuted;
    ctx.font = `600 21px ${FONT_STACK}`;
    ctx.fillText(r.label, infoX, rowY);

    ctx.fillStyle = t.textPrimary;
    ctx.font = r.mono ? `700 24px ${MONO_STACK}` : `600 23px ${FONT_STACK}`;
    ctx.fillText(r.value, infoX + 94, rowY - 1, maxInfoW - 94);
    rowY += rowStep;
  }

  // Right QR box
  roundRect(ctx, qrX, qrY, qrSize, qrSize, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 3;
  ctx.stroke();

  const qrPad = 14;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, opts.verifyUrl, {
    width: qrSize - qrPad * 2,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  ctx.drawImage(qrCanvas, qrX + qrPad, qrY + qrPad, qrSize - qrPad * 2, qrSize - qrPad * 2);

  ctx.fillStyle = t.textMuted;
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('স্ক্যান করুন', qrX + qrSize / 2, qrY + qrSize + 10);

  // Footer strip
  const footerH = 50;
  ctx.fillStyle = t.footerBg;
  ctx.fillRect(0, CARD_H - footerH, CARD_W, footerH);
  ctx.fillStyle = t.goldLine;
  ctx.fillRect(0, CARD_H - footerH, CARD_W, 3);

  ctx.fillStyle = t.footerText;
  ctx.font = `600 18px ${MONO_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    opts.clubCode ? `ক্লাব কোড: ${opts.clubCode}` : clubEn,
    sidePad,
    CARD_H - footerH / 2 + 1,
    560,
  );

  ctx.textAlign = 'right';
  ctx.fillText(opts.websiteText || 'clubmanager-bd.web.app', CARD_W - sidePad, CARD_H - footerH / 2 + 1, 380);

  ctx.restore();

  // Crisp outer border
  roundRect(ctx, 1, 1, CARD_W - 2, CARD_H - 2, 36);
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawBackOnCanvas(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  opts: RenderCardPngOptions,
) {
  const t = ID_CARD_THEMES[opts.theme || 'green'] || ID_CARD_THEMES.green;
  const clubBn = opts.clubNameBn || OFFICIAL_CLUB_NAME_BN;
  const clubEn = opts.clubNameEn || OFFICIAL_CLUB_NAME_EN;

  ctx.save();
  ctx.translate(ox, oy);

  roundRect(ctx, 0, 0, CARD_W, CARD_H, 36);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = t.surfaceBg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Header band
  const headerH = 86;
  const hGrad = ctx.createLinearGradient(0, 0, CARD_W, headerH);
  hGrad.addColorStop(0, t.headerBg);
  hGrad.addColorStop(1, t.headerBgEnd);
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, CARD_W, headerH);
  ctx.fillStyle = t.goldLine;
  ctx.fillRect(0, headerH - 5, CARD_W, 5);

  ctx.fillStyle = t.headerText;
  ctx.font = `700 28px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(clubBn, 44, 41, 560);

  ctx.fillStyle = t.headerSub;
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText(clubEn, CARD_W - 44, 41, 360);

  // Two info boxes
  const boxW = (CARD_W - 88 - 24) / 2;
  roundRect(ctx, 44, 122, boxW, 112, 16);
  ctx.fillStyle = t.surfaceAlt;
  ctx.fill();
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRect(ctx, 44 + boxW + 24, 122, boxW, 112, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = t.textMuted;
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText('ক্লাবের ঠিকানা', 68, 140);
  ctx.fillStyle = t.textPrimary;
  ctx.font = `600 22px ${FONT_STACK}`;
  ctx.fillText((opts.clubAddress || 'ক্লাব অফিস প্রাঙ্গণ').trim(), 68, 174, boxW - 48);

  const bx2 = 44 + boxW + 24;
  ctx.fillStyle = t.textMuted;
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText('জরুরি যোগাযোগ', bx2 + 24, 140);
  ctx.fillStyle = t.textPrimary;
  ctx.font = `700 26px ${MONO_STACK}`;
  ctx.fillText((opts.emergencyContact || '—').trim(), bx2 + 24, 174, boxW - 48);

  // Rules
  ctx.fillStyle = t.accentText;
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText('নিয়মাবলি', 44, 266);

  ctx.fillStyle = t.textPrimary;
  ctx.font = `500 21px ${FONT_STACK}`;
  DEFAULT_CARD_RULES_BN.forEach((line, idx) => {
    ctx.fillText(line, 44, 308 + idx * 42, CARD_W - 88);
  });

  // Signature line
  ctx.strokeStyle = t.textPrimary;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(CARD_W - 310, 520);
  ctx.lineTo(CARD_W - 44, 520);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = t.textPrimary;
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText('সভাপতি', CARD_W - 177, 532);

  // Footer
  const footerH = 50;
  ctx.fillStyle = t.footerBg;
  ctx.fillRect(0, CARD_H - footerH, CARD_W, footerH);
  ctx.fillStyle = t.goldLine;
  ctx.fillRect(0, CARD_H - footerH, CARD_W, 3);
  ctx.fillStyle = t.footerText;
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Developed by XADIK', 44, CARD_H - footerH / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText('কর্তৃপক্ষ কর্তৃক ইস্যুকৃত', CARD_W - 44, CARD_H - footerH / 2 + 1);

  ctx.restore();

  roundRect(ctx, 1, 1, CARD_W - 2, CARD_H - 2, 36);
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders the exact premium member ID card (front + back by default) to a crisp PNG Blob
 * matching the on-screen MemberIdCard component and print layout identically.
 */
export async function renderMemberCardPngBlob(
  opts: RenderCardPngOptions,
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } catch {
      // ignore
    }
  }

  const includeBack = opts.includeBack !== false;
  const pad = includeBack ? 40 : 0;
  const gap = includeBack ? 36 : 0;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W + pad * 2;
  canvas.height = includeBack ? CARD_H * 2 + gap + pad * 2 : CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');

  if (includeBack) {
    ctx.fillStyle = '#F3F6F5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const [logoImg, photoImg] = await Promise.all([
    opts.clubLogoUrl ? loadImg(opts.clubLogoUrl) : Promise.resolve(null),
    opts.photoUrl ? loadImg(opts.photoUrl) : Promise.resolve(null),
  ]);

  await drawFrontOnCanvas(ctx, pad, pad, opts, logoImg, photoImg);
  if (includeBack) {
    drawBackOnCanvas(ctx, pad, pad + CARD_H + gap, opts);
  }

  return new Promise<Blob>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('png_export_timeout'));
    }, 5500);
    canvas.toBlob(
      (blob) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (blob) resolve(blob);
        else reject(new Error('png_export_failed'));
      },
      'image/png',
      1,
    );
  });
}
