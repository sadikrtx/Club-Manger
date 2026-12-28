export interface ClubThemePreset {
  id: string;
  label: string;
  hex: string;
  gradientFrom: string;
  gradientTo: string;
  softBg: string;
}

export const CLUB_THEME_PRESETS: ClubThemePreset[] = [
  {
    id: 'emerald',
    label: 'সবুজ',
    hex: '#059669',
    gradientFrom: '#065F46',
    gradientTo: '#0D9488',
    softBg: '#ECFDF5',
  },
  {
    id: 'ocean',
    label: 'নীল',
    hex: '#2563EB',
    gradientFrom: '#1E40AF',
    gradientTo: '#0284C7',
    softBg: '#EFF6FF',
  },
  {
    id: 'indigo',
    label: 'বেগুনি',
    hex: '#4F46E5',
    gradientFrom: '#3730A3',
    gradientTo: '#7C3AED',
    softBg: '#EEF2FF',
  },
  {
    id: 'teal',
    label: 'টিল',
    hex: '#0D9488',
    gradientFrom: '#115E59',
    gradientTo: '#0891B2',
    softBg: '#F0FDFA',
  },
  {
    id: 'amber',
    label: 'সোনালি',
    hex: '#D97706',
    gradientFrom: '#92400E',
    gradientTo: '#EA580C',
    softBg: '#FFFBEB',
  },
  {
    id: 'rose',
    label: 'লাল',
    hex: '#E11D48',
    gradientFrom: '#9F1239',
    gradientTo: '#BE123C',
    softBg: '#FFF1F2',
  },
];

export const DEFAULT_CLUB_THEME_COLOR = CLUB_THEME_PRESETS[0].hex;

export function getClubThemePreset(color?: string | null): ClubThemePreset {
  const clean = (color || '').trim().toLowerCase();
  return (
    CLUB_THEME_PRESETS.find((p) => p.hex.toLowerCase() === clean) ||
    CLUB_THEME_PRESETS[0]
  );
}

/**
 * Resize and compress a user-selected image file into a Firestore-safe base64 JPEG/WebP dataUrl.
 * Enforces `maxBytes` strictly below the 220KB Firestore rule cap.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDim = 800,
  maxBytes = 125000,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('শুধু ছবির ফাইল (JPG, PNG, WebP) নির্বাচন করুন।');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ছবির সাইজ অনেক বড় (সর্বোচ্চ ১২ MB)।');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ছবি লোড করা যায়নি।'));
    el.src = dataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (!width || !height) {
    throw new Error('সঠিক ছবি নির্বাচন করুন।');
  }

  const scale = Math.min(1, maxDim / Math.max(width, height));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ছবি প্রসেস করা যায়নি।');

  let quality = 0.78;
  let currentWidth = width;
  let currentHeight = height;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    canvas.width = currentWidth;
    canvas.height = currentHeight;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, currentWidth, currentHeight);
    ctx.drawImage(img, 0, 0, currentWidth, currentHeight);

    const webp = canvas.toDataURL('image/webp', quality);
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    const out =
      webp.startsWith('data:image/webp') && webp.length < jpeg.length ? webp : jpeg;
    if (out.length <= maxBytes) {
      return out;
    }
    quality = Math.max(0.4, quality - 0.12);
    if (attempt >= 2) {
      currentWidth = Math.max(160, Math.round(currentWidth * 0.78));
      currentHeight = Math.max(160, Math.round(currentHeight * 0.78));
    }
  }

  throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে ছোট একটি ছবি বেছে নিন।');
}
