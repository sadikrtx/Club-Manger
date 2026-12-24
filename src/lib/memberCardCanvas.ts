import QRCode from 'qrcode';
import { formatDateEn, getBloodGroupLabel } from './members';
import { ROLE_META } from './roles';
import {
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  type MemberRecord,
} from '../types/club';

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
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
      await document.fonts.ready;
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

  // Top header band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(0, 0, width, 128);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 127, width, 2);

  let textStartX = 56;
  const logoImg = opts.clubLogoUrl ? await loadImg(opts.clubLogoUrl) : null;
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(96, 64, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logoImg, 54, 22, 84, 84);
    ctx.restore();
    textStartX = 160;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 30px ${fontStack}`;
  ctx.textBaseline = 'top';
  ctx.fillText(clubEn, textStartX, 30, width - textStartX - 210);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 26px ${fontStack}`;
  ctx.fillText(clubBn, textStartX, 72, width - textStartX - 210);

  // Top-right badge: সদস্য কার্ড
  roundRect(ctx, width - 208, 38, 158, 52, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 22px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('সদস্য কার্ড', width - 129, 64);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Member Photo in white-ring circle
  const photoCx = 148;
  const photoCy = 290;
  const photoR = 96;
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
    // Cover-crop center
    const scale = Math.max((photoR * 2) / photoImg.width, (photoR * 2) / photoImg.height);
    const dw = photoImg.width * scale;
    const dh = photoImg.height * scale;
    ctx.drawImage(photoImg, photoCx - dw / 2, photoCy - dh / 2, dw, dh);
  } else {
    ctx.fillStyle = '#DBEAFE';
    ctx.fillRect(photoCx - photoR, photoCy - photoR, photoR * 2, photoR * 2);
    ctx.fillStyle = '#1E40AF';
    ctx.font = `700 72px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (opts.member.name.trim()[0] || '?').toUpperCase();
    ctx.fillText(initial, photoCx, photoCy + 4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }
  ctx.restore();

  // Member Name + Role Badge
  const infoX = 280;
  const maxInfoW = 470;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${fontStack}`;
  ctx.fillText(opts.member.name, infoX, 188, maxInfoW);

  const roleLabel = ROLE_META[opts.member.role]?.label || 'সদস্য';
  ctx.font = `700 24px ${fontStack}`;
  const roleW = Math.min(maxInfoW, ctx.measureText(roleLabel).width + 44);
  roundRect(ctx, infoX, 256, roleW, 48, 24);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.fillStyle = '#78350F';
  ctx.textBaseline = 'middle';
  ctx.fillText(roleLabel, infoX + 22, 281);

  // Member Number & Blood Group Chip
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#A7F3D0';
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillText('সদস্য নম্বর', infoX, 336);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 32px ${fontStack}`;
  ctx.fillText(opts.member.memberNumber, infoX, 364);

  const bgLabel = getBloodGroupLabel(opts.member.bloodGroup);
  const isUnknownBg = !opts.member.bloodGroup || opts.member.bloodGroup === 'unknown';
  const chipText = isUnknownBg ? bgLabel : `রক্ত: ${opts.member.bloodGroup}`;
  ctx.font = `700 22px ${fontStack}`;
  const chipMaxX = 732;
  const chipX = Math.min(infoX + 216, chipMaxX - 132);
  const chipW = Math.min(chipMaxX - chipX, Math.max(128, ctx.measureText(chipText).width + 32));
  roundRect(ctx, chipX, 354, chipW, 46, 16);
  ctx.fillStyle = isUnknownBg ? '#64748B' : '#E11D48';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(chipText, chipX + chipW / 2, 378, chipW - 18);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Bottom left: joined date + status badge (strictly left of QR with 32px gap)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  roundRect(ctx, 56, 466, 676, 156, 28);
  ctx.fill();

  ctx.fillStyle = '#BFDBFE';
  ctx.font = `600 21px ${fontStack}`;
  ctx.fillText('যোগদানের তারিখ', 88, 496);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 30px ${fontStack}`;
  ctx.fillText(formatDateEn(opts.member.joinedDate), 88, 530, 300);

  ctx.fillStyle = '#BFDBFE';
  ctx.font = `600 21px ${fontStack}`;
  ctx.fillText('অবস্থা', 420, 496);
  const isActive = opts.member.status === 'active';
  roundRect(ctx, 420, 530, isActive ? 140 : 164, 48, 24);
  ctx.fillStyle = isActive ? '#10B981' : '#EF4444';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 24px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়', isActive ? 490 : 502, 555);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Large white QR square bottom-right with generous quiet zone
  const qrBoxSize = 264;
  const qrBoxX = width - qrBoxSize - 52;
  const qrBoxY = height - qrBoxSize - 52;
  const qrPad = 20;
  roundRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, opts.verifyUrl, {
    width: qrBoxSize - qrPad * 2,
    margin: 2,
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

  // Label above QR
  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 18px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.fillText('যাচাই করতে স্ক্যান করুন', qrBoxX + qrBoxSize / 2, qrBoxY - 30);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('png_export_failed'));
      },
      'image/png',
      1,
    );
  });
}
