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

