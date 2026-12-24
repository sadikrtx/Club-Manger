const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('invalid_image'));
    img.src = src;
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('read_failed'));
      }
    };
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  });
}

export async function compressImageToDataUrl(
  file: File,
  maxLengthChars: number,
  initialMaxDim = 320,
): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('শুধু JPG, PNG অথবা WebP ছবি নির্বাচন করুন।');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('ছবির আকার ১০ এমবি-এর কম হতে হবে।');
  }

  let rawUrl: string;
  try {
    rawUrl = await readAsDataUrl(file);
  } catch {
    throw new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।');
  }

  let img: HTMLImageElement;
  try {
    img = await loadImage(rawUrl);
  } catch {
    throw new Error('ছবিটি লোড করা যায়নি। অন্য একটি ছবি নির্বাচন করুন।');
  }

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: initialMaxDim, quality: 0.84 },
    { maxDim: 256, quality: 0.78 },
    { maxDim: 224, quality: 0.68 },
    { maxDim: 192, quality: 0.58 },
  ];

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ছবি প্রক্রিয়া করা যায়নি।');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (
      dataUrl.length <= maxLengthChars &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)
    ) {
      return dataUrl;
    }
  }

  throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে ছোট আকারের ছবি দিন।');
}

export async function compressGalleryImagePair(
  file: File,
  thumbMaxChars = 42000,
  fullMaxChars = 220000,
): Promise<{ thumbDataUrl: string; fullDataUrl: string }> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('শুধু JPG, PNG অথবা WebP ছবি নির্বাচন করুন।');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ছবির আকার ১২ এমবি-এর কম হতে হবে।');
  }

  let rawUrl: string;
  try {
    rawUrl = await readAsDataUrl(file);
  } catch {
    throw new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।');
  }

  let img: HTMLImageElement;
  try {
    img = await loadImage(rawUrl);
  } catch {
    throw new Error('ছবিটি লোড করা যায়নি। অন্য একটি ছবি নির্বাচন করুন।');
  }

  const encode = (maxDim: number, quality: number): string => {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ছবি প্রক্রিয়া করা যায়নি।');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let thumbDataUrl = '';
  for (const cfg of [
    { maxDim: 240, quality: 0.68 },
    { maxDim: 200, quality: 0.6 },
    { maxDim: 160, quality: 0.52 },
  ]) {
    const url = encode(cfg.maxDim, cfg.quality);
    if (url.length <= thumbMaxChars) {
      thumbDataUrl = url;
      break;
    }
  }
  if (!thumbDataUrl) {
    throw new Error('ছবির থাম্বনেইল তৈরি করা যায়নি।');
  }

  let fullDataUrl = '';
  for (const cfg of [
    { maxDim: 1024, quality: 0.8 },
    { maxDim: 840, quality: 0.72 },
    { maxDim: 680, quality: 0.65 },
    { maxDim: 520, quality: 0.58 },
  ]) {
    const url = encode(cfg.maxDim, cfg.quality);
    if (url.length <= fullMaxChars) {
      fullDataUrl = url;
      break;
    }
  }
  if (!fullDataUrl) {
    throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে ছোট আকারের ছবি দিন।');
  }

  return { thumbDataUrl, fullDataUrl };
}

export async function compressOgImageToDataUrl(
  file: File,
  maxLengthChars = 320000,
): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('শুধু JPG, PNG অথবা WebP ছবি নির্বাচন করুন।');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('ছবির আকার ১০ এমবি-এর কম হতে হবে।');
  }
  const rawUrl = await readAsDataUrl(file);
  const img = await loadImage(rawUrl);

  for (const cfg of [
    { w: 1200, h: 630, q: 0.78 },
    { w: 960, h: 504, q: 0.72 },
    { w: 800, h: 420, q: 0.66 },
    { w: 640, h: 336, q: 0.6 },
  ]) {
    const canvas = document.createElement('canvas');
    canvas.width = cfg.w;
    canvas.height = cfg.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ছবি প্রক্রিয়া করা যায়নি।');
    ctx.fillStyle = '#064E3B';
    ctx.fillRect(0, 0, cfg.w, cfg.h);
    const scale = Math.max(cfg.w / img.width, cfg.h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (cfg.w - dw) / 2, (cfg.h - dh) / 2, dw, dh);
    const url = canvas.toDataURL('image/jpeg', cfg.q);
    if (url.length <= maxLengthChars) return url;
  }
  throw new Error('OG ছবিটি অনেক বড়। ছোট ছবি ব্যবহার করুন।');
}

export async function generateFaviconFromLogo(logoDataUrl: string): Promise<string> {
  const img = await loadImage(logoDataUrl);
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Favicon তৈরি করা যায়নি।');

  // Simplified legible rounded-square emerald badge for browser tabs
  const r = 14;
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(size, 0, size, size, r);
  ctx.arcTo(size, size, 0, size, r);
  ctx.arcTo(0, size, 0, 0, r);
  ctx.arcTo(0, 0, size, 0, r);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#059669';
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 24, 0, Math.PI * 2);
  ctx.clip();
  const scale = Math.max(48 / img.width, 48 / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
  ctx.restore();

  return canvas.toDataURL('image/png');
}


