import { deriveClubMonogram } from './clubBranding';
import { toBanglaDigits } from './format';
import { buildPdfFromJpegPages, dataUrlToUint8Array } from './simplePdf';
import type { ClubPost, UniversalReportPayload } from '../types/feed';

export interface ReportBrandMeta {
  clubNameBn: string;
  clubNameEn?: string;
  clubLogoUrl?: string | null;
}

const FONT_STACK =
  "'Hind Siliguri', 'Noto Sans Bengali', system-ui, -apple-system, BlinkMacSystemFont, sans-serif";

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function drawLogoOrMonogram(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  clubNameBn: string,
  x: number,
  y: number,
  size: number,
) {
  ctx.save();
  roundRectPath(ctx, x, y, size, size, size * 0.28);
  ctx.clip();
  if (logoImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, size, size);
    const scale = Math.max(size / logoImg.width, size / logoImg.height);
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    ctx.drawImage(logoImg, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, '#047857');
    grad.addColorStop(1, '#10B981');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(size * 0.36)}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(deriveClubMonogram('', clubNameBn, 'CL'), x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

function drawChartBlock(
  ctx: CanvasRenderingContext2D,
  payload: UniversalReportPayload,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  // Card container
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 95, 70, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Chart Header
  ctx.fillStyle = '#10231C';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, payload.chartTitle, w - 40), x + 20, y + 16);

  if (payload.isEmpty || payload.series.length === 0) {
    ctx.fillStyle = '#47635A';
    ctx.font = `600 16px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      payload.emptyMessage || 'এই সময়কালে কোনো তথ্য পাওয়া যায়নি।',
      x + w / 2,
      y + h / 2 + 10,
    );
    ctx.restore();
    return;
  }

  const innerX = x + 20;
  const innerY = y + 50;
  const innerW = w - 40;
  const innerH = h - 66;

  if (payload.chartKind === 'donut') {
    const total = payload.series.reduce((s, it) => s + Math.max(0, it.value), 0);
    const radius = Math.min(72, Math.floor(innerH * 0.42));
    const cx = innerX + radius + 14;
    const cy = innerY + innerH / 2;

    if (total <= 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 18;
      ctx.stroke();
    } else {
      let startAngle = -Math.PI / 2;
      for (const item of payload.series) {
        const val = Math.max(0, item.value);
        if (val <= 0) continue;
        const sweep = (val / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, startAngle, startAngle + sweep);
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 20;
        ctx.lineCap = 'butt';
        ctx.stroke();
        startAngle += sweep;
      }
      const primaryPct = Math.round((Math.max(0, payload.series[0]?.value || 0) / total) * 100);
      ctx.fillStyle = '#065F46';
      ctx.font = `800 22px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${toBanglaDigits(primaryPct)}%`, cx, cy);
    }

    // Legend rows on right
    const legX = cx + radius + 34;
    const legW = Math.max(120, innerX + innerW - legX);
    const rowCount = Math.min(5, payload.series.length);
    const rowStep = Math.min(42, innerH / Math.max(1, rowCount));
    const startY = cy - ((rowCount - 1) * rowStep) / 2;

    payload.series.slice(0, 5).forEach((item, idx) => {
      const ry = startY + idx * rowStep;
      ctx.fillStyle = item.color;
      roundRectPath(ctx, legX, ry - 6, 12, 12, 4);
      ctx.fill();

      ctx.fillStyle = '#10231C';
      ctx.font = `700 15px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.label, legW * 0.56), legX + 20, ry);

      ctx.fillStyle = '#065F46';
      ctx.font = `700 15px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText(truncateText(ctx, item.displayValue, legW * 0.4), innerX + innerW, ry);
    });
    ctx.restore();
    return;
  }

  if (payload.chartKind === 'line') {
    const pts = payload.series.slice(0, 10);
    const maxVal = Math.max(
      1,
      ...pts.map((p) => Math.max(p.value || 0, p.secondaryValue || 0)),
    );
    const padL = 16;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = innerW - padL - padR;
    const plotH = innerH - padT - padB;
    const baseX = innerX + padL;
    const baseY = innerY + padT;

    // Horizontal grid lines
    ctx.strokeStyle = 'rgba(16, 35, 28, 0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g += 1) {
      const gy = baseY + (plotH * g) / 3;
      ctx.beginPath();
      ctx.moveTo(baseX, gy);
      ctx.lineTo(baseX + plotW, gy);
      ctx.stroke();
    }

    const coords = pts.map((p, idx) => {
      const px = pts.length === 1 ? baseX + plotW / 2 : baseX + (plotW * idx) / (pts.length - 1);
      const py = baseY + plotH - (Math.max(0, p.value) / maxVal) * plotH;
      return { px, py, p };
    });

    // Area fill
    if (coords.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(coords[0].px, baseY + plotH);
      coords.forEach((c) => ctx.lineTo(c.px, c.py));
      ctx.lineTo(coords[coords.length - 1].px, baseY + plotH);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, baseY, 0, baseY + plotH);
      grad.addColorStop(0, 'rgba(5, 150, 105, 0.25)');
      grad.addColorStop(1, 'rgba(5, 150, 105, 0.02)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Primary line
      ctx.beginPath();
      coords.forEach((c, idx) => (idx === 0 ? ctx.moveTo(c.px, c.py) : ctx.lineTo(c.px, c.py)));
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Secondary line if present (e.g. expense vs income)
    if (pts.some((p) => (p.secondaryValue ?? 0) > 0) && pts.length >= 2) {
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const px = baseX + (plotW * idx) / (pts.length - 1);
        const py = baseY + plotH - (Math.max(0, p.secondaryValue || 0) / maxVal) * plotH;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = '#E11D48';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Dots & x-labels
    coords.forEach((c) => {
      ctx.beginPath();
      ctx.arc(c.px, c.py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#059669';
      ctx.stroke();

      ctx.fillStyle = '#47635A';
      ctx.font = `600 13px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(c.p.label, c.px, baseY + plotH + 10);
    });
    ctx.restore();
    return;
  }

  // Default: horizontal proportional bar chart (max 6 bars)
  const items = payload.series.slice(0, 6);
  const maxVal = Math.max(1, ...items.map((it) => Math.max(0, it.value)));
  const rowGap = Math.min(46, innerH / Math.max(1, items.length));

  items.forEach((item, idx) => {
    const ry = innerY + idx * rowGap;
    ctx.fillStyle = '#10231C';
    ctx.font = `700 14px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, item.label, innerW * 0.58), innerX, ry);

    ctx.fillStyle = '#065F46';
    ctx.font = `700 14px ${FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.fillText(truncateText(ctx, item.displayValue, innerW * 0.4), innerX + innerW, ry);

    const trackY = ry + 20;
    const trackH = 11;
    ctx.fillStyle = '#EEF4F1';
    roundRectPath(ctx, innerX, trackY, innerW, trackH, 6);
    ctx.fill();

    const pct = Math.max(item.value > 0 ? 0.04 : 0, Math.min(1, item.value / maxVal));
    if (pct > 0) {
      ctx.fillStyle = item.color || '#059669';
      roundRectPath(ctx, innerX, trackY, Math.max(10, innerW * pct), trackH, 6);
      ctx.fill();
    }
  });
  ctx.restore();
}

const TONE_PALETTE: Record<
  NonNullable<UniversalReportPayload['metrics'][number]['tone']>,
  { bg: string; border: string; label: string; value: string }
> = {
  emerald: { bg: '#ECFDF5', border: '#A7F3D0', label: '#065F46', value: '#065F46' },
  rose: { bg: '#FFF1F2', border: '#FECDD3', label: '#9F1239', value: '#BE123C' },
  amber: { bg: '#FFFBEB', border: '#FDE68A', label: '#92400E', value: '#B45309' },
  blue: { bg: '#F0F9FF', border: '#BAE6FD', label: '#075985', value: '#0369A1' },
  slate: { bg: '#F8FAFC', border: '#E2E8F0', label: '#475569', value: '#1E293B' },
};

/**
 * Renders the canonical Report Chart Card onto an HTML5 Canvas and returns PNG/JPEG DataURL.
 * Ensures Feed, Chat, Download PNG, and Print look 100% consistent.
 */
export async function renderReportCardDataUrl(
  payload: UniversalReportPayload,
  brand: ReportBrandMeta,
  options?: { format?: 'png' | 'jpeg'; maxChars?: number },
): Promise<string> {
  const format = options?.format || 'png';
  const maxChars = options?.maxChars || 0;
  const W = 900;
  const rowCount = Math.min(6, Math.max(2, payload.series.length));
  const chartH =
    payload.isEmpty ? 150 : payload.chartKind === 'bar' ? 76 + rowCount * 46 : 256;
  const hasMetrics = payload.metrics.length > 0;
  const H = 128 + (hasMetrics ? 98 : 0) + chartH + 46;

  const canvas = document.createElement('canvas');
  const dpr = format === 'png' ? 2 : 1.5;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ক্যানভাস তৈরি করা যায়নি।');
  ctx.scale(dpr, dpr);

  // Outer card background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#F6FCF9');
  bgGrad.addColorStop(0.55, '#FFFFFF');
  bgGrad.addColorStop(1, '#EDF7F2');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Top green header band
  const hdrH = 104;
  const hdrGrad = ctx.createLinearGradient(0, 0, W, hdrH);
  hdrGrad.addColorStop(0, '#065F46');
  hdrGrad.addColorStop(1, '#059669');
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(0, 0, W, hdrH);

  const logoImg = await loadImageSafe(brand.clubLogoUrl || '');
  drawLogoOrMonogram(ctx, logoImg, brand.clubNameBn, 28, 22, 60);

  // Club Name + Title in Header
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 15px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, brand.clubNameBn || 'ক্লাব ম্যানেজার', 480), 104, 24);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 25px ${FONT_STACK}`;
  ctx.fillText(truncateText(ctx, payload.title, 480), 104, 48);

  // Period Pill at top-right
  const pText = payload.periodLabel || '';
  ctx.font = `700 15px ${FONT_STACK}`;
  const pWidth = Math.min(260, ctx.measureText(pText).width + 32);
  roundRectPath(ctx, W - pWidth - 28, 32, pWidth, 38, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, pText, pWidth - 18), W - pWidth / 2 - 28, 51);

  let cursorY = hdrH + 22;

  // Metrics row
  if (hasMetrics) {
    const ms = payload.metrics.slice(0, 4);
    const gap = 14;
    const tileW = (W - 56 - gap * (ms.length - 1)) / ms.length;
    ms.forEach((m, i) => {
      const tx = 28 + i * (tileW + gap);
      const tone = TONE_PALETTE[m.tone || 'emerald'];
      roundRectPath(ctx, tx, cursorY, tileW, 82, 14);
      ctx.fillStyle = tone.bg;
      ctx.fill();
      ctx.strokeStyle = tone.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = tone.label;
      ctx.font = `600 13px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(truncateText(ctx, m.label, tileW - 24), tx + 14, cursorY + 14);

      ctx.fillStyle = tone.value;
      ctx.font = `800 22px ${FONT_STACK}`;
      ctx.fillText(truncateText(ctx, m.value, tileW - 24), tx + 14, cursorY + 38);
    });
    cursorY += 98;
  }

  // Main Chart Block
  drawChartBlock(ctx, payload, 28, cursorY, W - 56, chartH);
  cursorY += chartH + 14;

  // Footer
  ctx.fillStyle = '#47635A';
  ctx.font = `600 12px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`প্রস্তুত তারিখ: ${payload.generatedDate}`, 30, cursorY);
  ctx.textAlign = 'right';
  ctx.fillText(brand.clubNameBn || 'ক্লাব ম্যানেজার', W - 30, cursorY);

  if (format === 'png') {
    return canvas.toDataURL('image/png');
  }

  // Auto-compress JPEG below maxChars for Firestore rules (chat photos limit 240,000 chars)
  const targetMax = maxChars || 195000;
  for (const q of [0.88, 0.78, 0.68, 0.56]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= targetMax) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.48);
}

/**
 * Renders full A4 Printable Report Page onto Canvas (1240 x 1754) for zero-dependency PDF download.
 */
async function renderReportA4Canvas(
  payload: UniversalReportPayload,
  brand: ReportBrandMeta,
): Promise<HTMLCanvasElement> {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PDF ক্যানভাস তৈরি করা যায়নি।');

  // Crisp pure white paper
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Top emerald accent bar
  ctx.fillStyle = '#065F46';
  ctx.fillRect(0, 0, W, 16);

  // Official Club Header
  const logoImg = await loadImageSafe(brand.clubLogoUrl || '');
  drawLogoOrMonogram(ctx, logoImg, brand.clubNameBn, 64, 52, 84);

  ctx.fillStyle = '#065F46';
  ctx.font = `800 34px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, brand.clubNameBn || 'ক্লাব রিপোর্ট', 820), 170, 56);

  if (brand.clubNameEn) {
    ctx.fillStyle = '#47635A';
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText(brand.clubNameEn, 170, 100);
  }

  // Right-aligned title & date box
  ctx.textAlign = 'right';
  ctx.fillStyle = '#10231C';
  ctx.font = `800 24px ${FONT_STACK}`;
  ctx.fillText(payload.title, W - 64, 58);

  ctx.fillStyle = '#059669';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(`সময়কাল: ${payload.periodLabel}`, W - 64, 92);

  ctx.fillStyle = '#47635A';
  ctx.font = `600 15px ${FONT_STACK}`;
  ctx.fillText(`প্রস্তুত তারিখ: ${payload.generatedDate}`, W - 64, 120);

  // Divider line
  ctx.strokeStyle = '#065F46';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(64, 158);
  ctx.lineTo(W - 64, 158);
  ctx.stroke();

  let y = 186;

  // Metrics strip
  if (payload.metrics.length > 0) {
    const ms = payload.metrics.slice(0, 4);
    const gap = 18;
    const tileW = (W - 128 - gap * (ms.length - 1)) / ms.length;
    ms.forEach((m, i) => {
      const tx = 64 + i * (tileW + gap);
      const tone = TONE_PALETTE[m.tone || 'emerald'];
      roundRectPath(ctx, tx, y, tileW, 106, 16);
      ctx.fillStyle = tone.bg;
      ctx.fill();
      ctx.strokeStyle = tone.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = tone.label;
      ctx.font = `700 16px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(truncateText(ctx, m.label, tileW - 32), tx + 18, y + 18);

      ctx.fillStyle = tone.value;
      ctx.font = `800 28px ${FONT_STACK}`;
      ctx.fillText(truncateText(ctx, m.value, tileW - 32), tx + 18, y + 48);
    });
    y += 132;
  }

  // Embedded identical chart
  const chartH = payload.isEmpty ? 180 : 340;
  drawChartBlock(ctx, payload, 64, y, W - 128, chartH);
  y += chartH + 34;

  // Full numeric breakdown table
  if (payload.tableHeaders && payload.tableRows && payload.tableRows.length > 0) {
    const cols = payload.tableHeaders.length;
    const tableW = W - 128;
    const colW = tableW / cols;
    const headerH = 48;
    const rowH = 44;

    ctx.fillStyle = '#10231C';
    ctx.font = `800 21px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('বিস্তারিত বিবরণ ও পরিসংখ্যান', 64, y);
    y += 34;

    // Header bar
    roundRectPath(ctx, 64, y, tableW, headerH, 10);
    ctx.fillStyle = '#065F46';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 16px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    payload.tableHeaders.forEach((hText, ci) => {
      ctx.textAlign = ci === 0 ? 'left' : 'right';
      const tx = ci === 0 ? 64 + 16 : 64 + (ci + 1) * colW - 16;
      ctx.fillText(truncateText(ctx, hText, colW - 24), tx, y + headerH / 2);
    });
    y += headerH;

    const maxRows = Math.min(payload.tableRows.length, 15);
    for (let ri = 0; ri < maxRows; ri += 1) {
      const row = payload.tableRows[ri];
      ctx.fillStyle = ri % 2 === 0 ? '#FFFFFF' : '#F8FBFA';
      ctx.fillRect(64, y, tableW, rowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(64, y + rowH);
      ctx.lineTo(64 + tableW, y + rowH);
      ctx.stroke();

      ctx.fillStyle = '#10231C';
      ctx.font = `600 15px ${FONT_STACK}`;
      ctx.textBaseline = 'middle';
      row.forEach((cell, ci) => {
        ctx.textAlign = ci === 0 ? 'left' : 'right';
        const tx = ci === 0 ? 64 + 16 : 64 + (ci + 1) * colW - 16;
        ctx.fillText(truncateText(ctx, cell || '—', colW - 24), tx, y + rowH / 2);
      });
      y += rowH;
    }
  }

  // Bottom signature row
  const sigY = H - 120;
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(84, sigY);
  ctx.lineTo(364, sigY);
  ctx.moveTo(W - 364, sigY);
  ctx.lineTo(W - 84, sigY);
  ctx.stroke();

  ctx.fillStyle = '#47635A';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('দায়িত্বপ্রাপ্ত কর্মকর্তা', 224, sigY + 10);
  ctx.fillText('সভাপতি / সাধারণ সম্পাদক', W - 224, sigY + 10);

  return canvas;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function safeFileSlug(title: string, periodKey: string): string {
  const clean = `${title}_${periodKey}`
    .replace(/\s+/g, '_')
    .replace(/[^\w\u0980-\u09FF_-]/g, '');
  return clean || 'club_report';
}

export async function downloadReportPng(
  payload: UniversalReportPayload,
  brand: ReportBrandMeta,
): Promise<void> {
  const dataUrl = await renderReportCardDataUrl(payload, brand, { format: 'png' });
  const bytes = dataUrlToUint8Array(dataUrl);
  triggerBlobDownload(
    new Blob([bytes as unknown as BlobPart], { type: 'image/png' }),
    `${safeFileSlug(payload.title, payload.periodKey)}.png`,
  );
}

export async function downloadReportPdf(
  payload: UniversalReportPayload,
  brand: ReportBrandMeta,
): Promise<void> {
  const a4Canvas = await renderReportA4Canvas(payload, brand);
  const jpegUrl = a4Canvas.toDataURL('image/jpeg', 0.9);
  const bytes = dataUrlToUint8Array(jpegUrl);
  const pdfBlob = buildPdfFromJpegPages([
    {
      bytes,
      widthPx: a4Canvas.width,
      heightPx: a4Canvas.height,
    },
  ]);
  triggerBlobDownload(pdfBlob, `${safeFileSlug(payload.title, payload.periodKey)}.pdf`);
}

/**
 * Helper to resolve UniversalReportPayload from any ClubPost (handles both new reportPayload and legacy reportData).
 */
export function extractReportFromPost(
  post: ClubPost,
  normalizer: (r: NonNullable<ClubPost['reportData']>) => UniversalReportPayload,
): UniversalReportPayload | null {
  if (post.reportPayload) return post.reportPayload;
  if (post.reportData) return normalizer(post.reportData);
  return null;
}
