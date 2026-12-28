export interface PdfJpegPage {
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Generates a valid PDF 1.4 Blob wrapping one or more high-DPI A4 JPEG pages.
 * Renders crisp Bangla Unicode glyphs without external TTF fonts or npm dependencies.
 */
export function buildPdfFromJpegPages(pages: PdfJpegPage[]): Blob {
  if (pages.length === 0) {
    throw new Error('কোনো পৃষ্ঠা পাওয়া যায়নি');
  }

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteLen = 0;
  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  // Header
  pushStr('%PDF-1.4\n');

  const offsets: number[] = [0]; // index 0 unused (object 0)
  const n = pages.length;
  // Object layout:
  // 1: Catalog
  // 2: Pages
  // For page i (0..n-1):
  //   3 + i*3     : Page
  //   3 + i*3 + 1 : Content stream
  //   3 + i*3 + 2 : Image XObject (/Im0)
  const pageObjIds = pages.map((_, i) => 3 + i * 3);

  // Obj 1: Catalog
  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(byteLen);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${n} >>\nendobj\n`,
  );

  // A4 portrait dimensions in PDF points (72 pt/in): 595.28 x 841.89
  const a4W = 595.28;
  const a4H = 841.89;

  pages.forEach((page, i) => {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;

    const contentStream = `q\n${a4W.toFixed(2)} 0 0 ${a4H.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = enc.encode(contentStream);

    // Page object
    offsets.push(byteLen);
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${a4W.toFixed(2)} ${a4H.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );

    // Content stream object
    offsets.push(byteLen);
    pushStr(`${contentId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');

    // Image XObject (DCTDecode = raw JPEG)
    offsets.push(byteLen);
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
    );
    pushBytes(page.bytes);
    pushStr('\nendstream\nendobj\n');
  });

  const totalObjs = 2 + n * 3;
  const xrefPos = byteLen;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjs; i += 1) {
    const off = String(offsets[i] ?? 0).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const merged = new Uint8Array(byteLen);
  let ptr = 0;
  for (const c of chunks) {
    merged.set(c, ptr);
    ptr += c.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
}
