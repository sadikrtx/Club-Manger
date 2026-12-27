import QRCode from 'qrcode';
import { formatDateEn, getBloodGroupLabel } from './members';
import { ROLE_META } from './roles';
import {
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

export interface RenderCardPngOptions {
  member: MemberRecord;
  photoUrl: string | null;
  clubNameEn?: string;
  clubNameBn?: string;
  clubLogoUrl?: string | null;
  verifyUrl: string;
}

/**
 * Renders the exact on-screen solid deep-blue -> emerald ID card to a high-resolution
 * PNG Blob with a crisp, scannable QR square. Zero html2canvas dependencies or color bugs.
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

  const width = 1080;
  const height = 680;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas_unavailable');

  // Clip rounded card
  roundRect(ctx, 0, 0, width, height, 48);
  ctx.clip();

  // Solid deep-blue -> emerald gradient (reads in sunlight & shared images)
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0f2964'); // deep blue
  grad.addColorStop(0.55, '#0b4f7a'); // blue-teal
  grad.addColorStop(1, '#057a55'); // emerald
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric accent arcs
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.arc(width - 60, -40, 290, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-40, height + 30, 240, 0, Math.PI * 2);
  ctx.fill();

  const fontStack = '"Hind Siliguri", system-ui, -apple-system, sans-serif';
  const clubEn = opts.clubNameEn || OFFICIAL_CLUB_NAME_EN;
  const clubBn = opts.clubNameBn || OFFICIAL_CLUB_NAME_BN;

  // Header band (Bangla club name first, English subtitle below)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(0, 0, width, 128);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 127, width, 2);

  let textStartX = 48;
  const logoImg = opts.clubLogoUrl ? await loadImg(opts.clubLogoUrl) : null;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(88, 64, 40, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logoImg, 48, 24, 80, 80);
    ctx.restore();
    textStartX = 148;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 32px ${fontStack}`;
  ctx.textBaseline = 'top';
  ctx.fillText(clubBn, textStartX, 26, width - textStartX - 220);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText(clubEn, textStartX, 72, width - textStartX - 220);

  // Top-right badge: সদস্য কার্ড
  roundRect(ctx, width - 204, 38, 160, 52, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 22px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('সদস্য কার্ড', width - 124, 64);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Right QR geometry strictly <= 28% width (260 / 1080 = 24.07%)
  const sidePad = 44;
  const qrBoxSize = 260;
  const qrBoxX = width - qrBoxSize - sidePad; // 776
  const qrBoxY = height - qrBoxSize - sidePad; // 376
  const leftMaxX = qrBoxX - 40; // 736 (40px guaranteed gap before QR)

  // Member Photo in white-ring circle
  const photoCx = 128;
  const photoCy = 266;
  const photoR = 76;
  ctx.save();
  ctx.beginPath();
  ctx.arc(photoCx, photoCy, photoR + 8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(photoCx, photoCy, photoR, 0, Math.PI * 2);
  ctx.clip();

  const photoImg = opts.photoUrl ? await loadImg(opts.photoUrl) : null;
  if (photoImg) {
    const scale = Math.max((photoR * 2) / photoImg.width, (photoR * 2) / photoImg.height);
    const dw = photoImg.width * scale;
    const dh = photoImg.height * scale;
    ctx.drawImage(photoImg, photoCx - dw / 2, photoCy - dh / 2, dw, dh);
  } else {
    ctx.fillStyle = '#DBEAFE';
    ctx.fillRect(photoCx - photoR, photoCy - photoR, photoR * 2, photoR * 2);
    ctx.fillStyle = '#1E40AF';
    ctx.font = `700 64px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (opts.member.name.trim()[0] || '?').toUpperCase();
    ctx.fillText(initial, photoCx, photoCy + 4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }
  ctx.restore();

  // Member Name + Role Badge (strictly within leftMaxX)
  const infoX = 236;
  const maxInfoW = leftMaxX - infoX; // 500
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 42px ${fontStack}`;
  ctx.fillText(opts.member.name, infoX, 178, maxInfoW);

  const roleLabel = ROLE_META[opts.member.role]?.label || 'সদস্য';
  ctx.font = `700 22px ${fontStack}`;
  const roleW = Math.min(maxInfoW, ctx.measureText(roleLabel).width + 40);
  roundRect(ctx, infoX, 240, roleW, 44, 22);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.fillStyle = '#78350F';
  ctx.textBaseline = 'middle';
  ctx.fillText(roleLabel, infoX + 20, 263);

  // Member Number & Blood Group Pill row (strictly within leftMaxX, above bottom bar)
  ctx.textBaseline = 'top';
  const numText = opts.member.memberNumber;
  ctx.font = `700 26px ${fontStack}`;
  const numW = Math.min(260, ctx.measureText(numText).width + 36);
  roundRect(ctx, infoX, 304, numW, 46, 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(numText, infoX + 18, 327, numW - 24);

  const bgLabel = getBloodGroupLabel(opts.member.bloodGroup);
  const isUnknownBg = !opts.member.bloodGroup || opts.member.bloodGroup === 'unknown';
  const chipText = isUnknownBg ? bgLabel : `রক্ত: ${opts.member.bloodGroup}`;
  ctx.font = `700 22px ${fontStack}`;
  const chipX = infoX + numW + 14;
  const chipAvailW = Math.max(120, leftMaxX - chipX);
  const chipW = Math.min(chipAvailW, Math.max(124, ctx.measureText(chipText).width + 34));
  roundRect(ctx, chipX, 304, chipW, 46, 14);
  ctx.fillStyle = isUnknownBg ? '#475569' : '#E11D48';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(chipText, chipX + chipW / 2, 327, chipW - 18);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Bottom left: joined date + status badge (strictly left of QR with 40px gap)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  roundRect(ctx, sidePad, 488, leftMaxX - sidePad, 148, 28);
  ctx.fill();

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillText('যোগদানের তারিখ', sidePad + 30, 518);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 28px ${fontStack}`;
  ctx.fillText(formatDateEn(opts.member.joinedDate), sidePad + 30, 552, 340);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillText('অবস্থা', sidePad + 420, 518);
  const isActive = opts.member.status === 'active';
  roundRect(ctx, sidePad + 420, 550, isActive ? 140 : 168, 48, 24);
  ctx.fillStyle = isActive ? '#10B981' : '#EF4444';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 24px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়', sidePad + 420 + (isActive ? 70 : 84), 575);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Label cleanly ABOVE white QR square
  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 18px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.fillText('যাচাই করতে স্ক্যান করুন', qrBoxX + qrBoxSize / 2, qrBoxY - 34, qrBoxSize);
  ctx.textAlign = 'left';

  // Crisp white QR square bottom-right with generous quiet zone on all 4 sides
  const qrPad = 20;
  roundRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, opts.verifyUrl, {
    width: qrBoxSize - qrPad * 2,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  ctx.drawImage(
    qrCanvas,
    qrBoxX + qrPad,
    qrBoxY + qrPad,
    qrBoxSize - qrPad * 2,
    qrBoxSize - qrPad * 2,
  );

  return new Promise<Blob>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('png_export_timeout'));
    }, 5000);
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
