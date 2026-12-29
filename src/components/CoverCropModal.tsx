import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Monitor, RotateCcw, Smartphone, X, ZoomIn, ZoomOut } from 'lucide-react';
import { deriveClubMonogram } from '../lib/clubBranding';

export type CoverVariant = 'desktop' | 'mobile';

interface CoverCropModalProps {
  open: boolean;
  variant: CoverVariant;
  imageSrc: string;
  clubNameBn: string;
  clubNameEn?: string;
  clubLogoUrl?: string | null;
  otherVariantCoverUrl?: string | null;
  onCancel: () => void;
  onSave: (croppedDataUrl: string) => void;
}

const VARIANT_SPEC: Record<
  CoverVariant,
  {
    label: string;
    sizeHint: string;
    outWidth: number;
    outHeight: number;
    aspectClass: string;
    maxBytes: number;
  }
> = {
  desktop: {
    label: 'ডেস্কটপ কভার',
    sizeHint: '২৪০০×৬০০',
    outWidth: 1200,
    outHeight: 300,
    aspectClass: 'aspect-[4/1]',
    maxBytes: 155000,
  },
  mobile: {
    label: 'মোবাইল কভার',
    sizeHint: '১২০০×৯০০',
    outWidth: 800,
    outHeight: 600,
    aspectClass: 'aspect-[4/3]',
    maxBytes: 155000,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeCoverDrawRect(
  natW: number,
  natH: number,
  boxW: number,
  boxH: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): { drawX: number; drawY: number; drawW: number; drawH: number } {
  const imgRatio = natW / Math.max(1, natH);
  const boxRatio = boxW / Math.max(1, boxH);
  const baseW = imgRatio > boxRatio ? boxH * imgRatio : boxW;
  const baseH = imgRatio > boxRatio ? boxH : boxW / imgRatio;
  const drawW = baseW * zoom;
  const drawH = baseH * zoom;
  const maxShiftX = Math.max(0, (drawW - boxW) / 2);
  const maxShiftY = Math.max(0, (drawH - boxH) / 2);
  const centerX = (boxW - drawW) / 2 + clamp(offsetX, -1, 1) * maxShiftX;
  const centerY = (boxH - drawH) / 2 + clamp(offsetY, -1, 1) * maxShiftY;
  return { drawX: centerX, drawY: centerY, drawW, drawH };
}

function renderCroppedDataUrl(
  img: HTMLImageElement,
  outW: number,
  outH: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  maxBytes: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#064E3B';
  ctx.fillRect(0, 0, outW, outH);
  const rect = computeCoverDrawRect(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    outW,
    outH,
    zoom,
    offsetX,
    offsetY,
  );
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, rect.drawX, rect.drawY, rect.drawW, rect.drawH);

  const qualities = [0.84, 0.74, 0.64, 0.54, 0.44];
  let best = canvas.toDataURL('image/jpeg', 0.44);
  for (const q of qualities) {
    const url = canvas.toDataURL('image/jpeg', q);
    best = url;
    if (url.length <= maxBytes) return url;
  }

  // Fallback slight downscale if image is extremely noisy
  const scaled = document.createElement('canvas');
  scaled.width = Math.round(outW * 0.78);
  scaled.height = Math.round(outH * 0.78);
  const sCtx = scaled.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#064E3B';
    sCtx.fillRect(0, 0, scaled.width, scaled.height);
    sCtx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    for (const q of [0.7, 0.58, 0.46]) {
      const url = scaled.toDataURL('image/jpeg', q);
      best = url;
      if (url.length <= maxBytes) return url;
    }
  }
  return best;
}

export function CoverCropModal({
  open,
  variant,
  imageSrc,
  clubNameBn,
  clubNameEn,
  clubLogoUrl,
  otherVariantCoverUrl,
  onCancel,
  onSave,
}: CoverCropModalProps) {
  const spec = VARIANT_SPEC[variant];
  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 1200, h: 600 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !imageSrc) return;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setBusy(false);

    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setNatSize({ w: img.naturalWidth || img.width || 1200, h: img.naturalHeight || img.height || 600 });
    };
    img.src = imageSrc;
  }, [open, imageSrc, variant]);

  if (!open || !imageSrc) return null;

  const monogram = deriveClubMonogram(clubNameEn, clubNameBn);
  const objPosX = 50 - offsetX * 50;
  const objPosY = 50 - offsetY * 50;

  const previewTransformStyle = (isCurrent: boolean) => {
    if (!isCurrent) return undefined;
    return {
      objectPosition: `${clamp(objPosX, 0, 100)}% ${clamp(objPosY, 0, 100)}%`,
      transform: `scale(${zoom})`,
      transformOrigin: `${clamp(objPosX, 0, 100)}% ${clamp(objPosY, 0, 100)}%`,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: offsetX,
      origOffsetY: offsetY,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || drag.pointerId !== e.pointerId) return;

    const rect = stage.getBoundingClientRect();
    const imgRatio = natSize.w / Math.max(1, natSize.h);
    const boxRatio = rect.width / Math.max(1, rect.height);
    const baseW = imgRatio > boxRatio ? rect.height * imgRatio : rect.width;
    const baseH = imgRatio > boxRatio ? rect.height : rect.width / imgRatio;
    const maxShiftX = Math.max(1, (baseW * zoom - rect.width) / 2);
    const maxShiftY = Math.max(1, (baseH * zoom - rect.height) / 2);

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffsetX(clamp(drag.origOffsetX + dx / maxShiftX, -1, 1));
    setOffsetY(clamp(drag.origOffsetY + dy / maxShiftY, -1, 1));
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore release error
      }
    }
  };

  const handleSave = () => {
    const img = imgRef.current;
    if (!img) return;
    setBusy(true);
    try {
      const dataUrl = renderCroppedDataUrl(
        img,
        spec.outWidth,
        spec.outHeight,
        zoom,
        offsetX,
        offsetY,
        spec.maxBytes,
      );
      if (dataUrl) onSave(dataUrl);
    } finally {
      setBusy(false);
    }
  };

  const desktopPreviewSrc = variant === 'desktop' ? imageSrc : otherVariantCoverUrl || imageSrc;
  const mobilePreviewSrc = variant === 'mobile' ? imageSrc : otherVariantCoverUrl || imageSrc;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#041C16]/75 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#10231C]/15 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#10231C]/10 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECF3F0] text-[#064E3B]">
              {variant === 'desktop' ? <Monitor className="h-4.5 w-4.5" /> : <Smartphone className="h-4.5 w-4.5" />}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[#10231C] sm:text-base">{spec.label}</h2>
              <p className="text-[11px] font-medium text-[#47635A]">প্রস্তাবিত: {spec.sizeHint}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#47635A] hover:bg-[#F3F6F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Interactive Drag Stage */}
          <div className="space-y-3">
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative mx-auto w-full cursor-grab overflow-hidden rounded-xl border-2 border-[#D4A843]/70 bg-[#064E3B] touch-none select-none active:cursor-grabbing ${
                variant === 'mobile' ? 'max-w-[380px] aspect-[4/3]' : 'aspect-[4/1]'
              }`}
            >
              <img
                src={imageSrc}
                alt={spec.label}
                draggable={false}
                className="h-full w-full object-cover transition-transform duration-75"
                style={previewTransformStyle(true)}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#042A20]/85 via-[#064E3B]/45 to-transparent"
              />
            </div>

            {/* Zoom Controls */}
            <div className="mx-auto flex max-w-md items-center gap-3">
              <button
                type="button"
                onClick={() => setZoom((z) => clamp(Number((z - 0.1).toFixed(2)), 1, 2.5))}
                aria-label="জুম কমান"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10231C]/15 bg-white text-[#064E3B] hover:bg-[#F3F6F5]"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="h-2 flex-1 cursor-pointer accent-[#064E3B]"
              />
              <button
                type="button"
                onClick={() => setZoom((z) => clamp(Number((z + 0.1).toFixed(2)), 1, 2.5))}
                aria-label="জুম বাড়ান"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10231C]/15 bg-white text-[#064E3B] hover:bg-[#F3F6F5]"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                aria-label="রিসেট"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10231C]/15 bg-white text-[#47635A] hover:bg-[#F3F6F5]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Side-by-side Live Previews: Desktop + Mobile Phone Frame */}
          <div className="grid grid-cols-1 items-start gap-4 border-t border-[#10231C]/10 pt-4 md:grid-cols-[1fr_210px]">
            {/* Desktop Live Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#47635A]">
                <Monitor className="h-3.5 w-3.5 text-[#064E3B]" />
                <span>ডেস্কটপ প্রিভিউ</span>
              </div>
              <div className="relative aspect-[4/1] w-full overflow-hidden rounded-xl border border-[#10231C]/15 bg-[#064E3B]">
                <img
                  src={desktopPreviewSrc}
                  alt="ডেস্কটপ প্রিভিউ"
                  draggable={false}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={previewTransformStyle(variant === 'desktop')}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#042A20]/90 via-[#064E3B]/58 to-[#064E3B]/25"
                />
                <div className="relative flex h-full items-end gap-3 p-3.5 text-white">
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#D4A843]/80 bg-white">
                    {clubLogoUrl ? (
                      <img src={clubLogoUrl} alt={clubNameBn} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#053D2E] text-xs font-black text-[#E8C97A]">
                        {monogram}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold leading-tight">{clubNameBn}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="inline-flex rounded-md bg-[#D4A843] px-2 py-0.5 text-[10px] font-bold text-[#042A20]">
                        সদস্য হতে আবেদন করুন
                      </span>
                      <span className="inline-flex rounded-md border border-white/25 bg-white/10 px-2 py-0.5 text-[9px] font-semibold">
                        কোড ও QR
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile Phone-Frame Live Preview */}
            <div className="mx-auto w-full max-w-[210px] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#47635A]">
                <Smartphone className="h-3.5 w-3.5 text-[#064E3B]" />
                <span>মোবাইল প্রিভিউ</span>
              </div>
              <div className="overflow-hidden rounded-[22px] border-[4px] border-[#10231C] bg-[#F6F8F7] shadow-md">
                <div className="flex h-4 items-center justify-center bg-[#10231C]">
                  <span className="h-1.5 w-10 rounded-full bg-white/25" />
                </div>
                <div className="relative aspect-[4/3] w-full overflow-hidden border-b-2 border-[#D4A843]/70 bg-[#064E3B]">
                  <img
                    src={mobilePreviewSrc}
                    alt="মোবাইল প্রিভিউ"
                    draggable={false}
                    className="absolute inset-0 h-full w-full object-cover"
                    style={previewTransformStyle(variant === 'mobile')}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#042A20]/92 via-[#064E3B]/62 to-[#064E3B]/28"
                  />
                  <div className="relative flex h-full flex-col justify-end p-2.5 text-white">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-[#D4A843]/80 bg-white">
                        {clubLogoUrl ? (
                          <img src={clubLogoUrl} alt={clubNameBn} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#053D2E] text-[9px] font-black text-[#E8C97A]">
                            {monogram}
                          </div>
                        )}
                      </div>
                      <p className="line-clamp-2 text-[11px] font-bold leading-tight">{clubNameBn}</p>
                    </div>
                    <div className="mt-2 space-y-1">
                      <div className="flex h-5 w-full items-center justify-center rounded-md bg-[#D4A843] text-[9px] font-bold text-[#042A20]">
                        সদস্য হতে আবেদন করুন
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="flex h-4 flex-1 items-center justify-center rounded border border-white/25 bg-white/10 text-[8px] font-semibold">
                          কোড ও QR
                        </span>
                        <span className="flex h-4 w-4 items-center justify-center rounded border border-white/25 bg-white/10 text-[8px]">
                          ↗
                        </span>
                        <span className="flex h-4 w-4 items-center justify-center rounded border border-white/25 bg-white/10 text-[8px]">
                          ✆
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-1 p-2">
                  <div className="h-2 w-1/2 rounded bg-[#10231C]/12" />
                  <div className="h-2 w-3/4 rounded bg-[#10231C]/8" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#10231C]/10 bg-[#F6F8F7] px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[40px] rounded-xl border border-[#10231C]/15 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5] disabled:opacity-60"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={busy}
            className="tap-scale min-h-[40px] rounded-xl bg-[#064E3B] px-5 text-xs font-bold text-white hover:bg-[#053D2E] disabled:opacity-60"
          >
            {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
          </button>
        </div>
      </div>
    </div>
  );
}
