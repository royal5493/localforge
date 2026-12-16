import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type {
  PdfFileItem,
  PdfPageState,
  PdfResult,
  RedactionRect,
  WatermarkOptions,
} from '../types/studio';
import { stripExtension, uid } from './format';

export async function inspectPdfFile(file: File): Promise<PdfFileItem> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes) and cannot be opened as a PDF.`);
  }
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  } catch {
    throw new Error(
      `"${file.name}" appears to be corrupted or is not a valid PDF document.`
    );
  }
  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new Error(`"${file.name}" contains 0 pages.`);
  }
  return {
    id: uid(),
    file,
    name: file.name,
    size: file.size,
    pageCount,
    bytes,
  };
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  maxPages = 24
): Promise<(string | undefined)[]> {
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
    const pdf = await loadingTask.promise;
    const count = Math.min(pdf.numPages, maxPages);
    const urls: (string | undefined)[] = [];

    for (let i = 1; i <= count; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 0.35 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        urls.push(undefined);
        continue;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      urls.push(canvas.toDataURL('image/jpeg', 0.72));
    }

    await pdf.destroy();
    return urls;
  } catch {
    return [];
  }
}

export function parsePageRanges(rangeStr: string, totalPages: number): number[] {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new Error('PDF has no pages to extract.');
  }
  const trimmed = rangeStr.trim();
  if (!trimmed) {
    throw new Error('Enter at least one page number or range (e.g. 1-3, 5).');
  }

  const indices: number[] = [];
  const seen = new Set<number>();
  const parts = trimmed.split(',');
  const digitsOnly = /^\d+$/;

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;

    if (part.includes('-')) {
      const segments = part.split('-').map((s) => s.trim());
      if (
        segments.length !== 2 ||
        !digitsOnly.test(segments[0]) ||
        !digitsOnly.test(segments[1])
      ) {
        throw new Error(
          `Invalid range "${part}". Use "start-end" with pages from 1 to ${totalPages}.`
        );
      }
      const start = Number(segments[0]);
      const end = Number(segments[1]);
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end < 1 ||
        start > totalPages ||
        end > totalPages
      ) {
        throw new Error(
          `Invalid range "${part}". Valid pages are 1 to ${totalPages}.`
        );
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        const idx = p - 1;
        if (!seen.has(idx)) {
          seen.add(idx);
          indices.push(idx);
        }
      }
    } else {
      if (!digitsOnly.test(part)) {
        throw new Error(
          `Invalid page "${part}". Valid pages are 1 to ${totalPages}.`
        );
      }
      const page = Number(part);
      if (!Number.isInteger(page) || page < 1 || page > totalPages) {
        throw new Error(
          `Invalid page "${part}". Valid pages are 1 to ${totalPages}.`
        );
      }
      const idx = page - 1;
      if (!seen.has(idx)) {
        seen.add(idx);
        indices.push(idx);
      }
    }
  }

  if (indices.length === 0) {
    throw new Error('No valid pages selected.');
  }

  return indices;
}

export async function mergePdfs(items: PdfFileItem[]): Promise<PdfResult> {
  if (items.length < 2) {
    throw new Error('Add at least 2 PDF files to merge.');
  }

  const merged = await PDFDocument.create();
  let originalSize = 0;

  for (const item of items) {
    originalSize += item.size;
    const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((page) => merged.addPage(page));
  }

  const outBytes = await merged.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    fileName: `localforge-merged-${items.length}-files.pdf`,
    originalSize,
    outputSize: outBytes.byteLength,
    pageCount: merged.getPageCount(),
    summary: `Merged ${items.length} PDFs (${merged.getPageCount()} pages total)`,
  };
}

export async function splitPdf(
  item: PdfFileItem,
  rangeStr: string
): Promise<PdfResult> {
  const indices = parsePageRanges(rangeStr, item.pageCount);
  const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, indices);
  copied.forEach((page) => outDoc.addPage(page));

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    fileName: `${stripExtension(item.name)}-extracted.pdf`,
    originalSize: item.size,
    outputSize: outBytes.byteLength,
    pageCount: outDoc.getPageCount(),
    summary: `Extracted ${indices.length} of ${item.pageCount} pages`,
  };
}

export async function organizePdf(
  item: PdfFileItem,
  pages: PdfPageState[]
): Promise<PdfResult> {
  const kept = pages.filter((p) => !p.deleted);
  if (kept.length === 0) {
    throw new Error('Cannot export an empty PDF. Keep at least 1 page.');
  }

  const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(
    src,
    kept.map((p) => p.pageIndex)
  );

  copied.forEach((page, i) => {
    const addedRot = kept[i].rotation;
    if (addedRot !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + addedRot) % 360));
    }
    outDoc.addPage(page);
  });

  const deletedCount = pages.length - kept.length;
  const rotatedCount = kept.filter((p) => p.rotation !== 0).length;
  const outBytes = await outDoc.save({ useObjectStreams: true });

  return {
    bytes: outBytes,
    fileName: `${stripExtension(item.name)}-organized.pdf`,
    originalSize: item.size,
    outputSize: outBytes.byteLength,
    pageCount: outDoc.getPageCount(),
    summary: `Kept ${kept.length} pages · ${rotatedCount} rotated · ${deletedCount} deleted`,
  };
}

function watermarkRgb(color: WatermarkOptions['color']) {
  switch (color) {
    case 'cyan':
      return rgb(0.05, 0.58, 0.85);
    case 'rose':
      return rgb(0.88, 0.22, 0.36);
    case 'emerald':
      return rgb(0.06, 0.65, 0.45);
    case 'dark':
      return rgb(0.1, 0.12, 0.18);
    case 'slate':
    default:
      return rgb(0.45, 0.5, 0.58);
  }
}

export async function watermarkPdf(
  item: PdfFileItem,
  options: WatermarkOptions
): Promise<PdfResult> {
  const text = options.text.trim();
  if (!text) {
    throw new Error('Enter watermark or signature stamp text.');
  }

  const doc = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = watermarkRgb(options.color);
  const pages = doc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, options.fontSize);

    if (options.position === 'diagonal') {
      page.drawText(text, {
        x: width / 2 - textWidth * 0.35,
        y: height / 2 - options.fontSize / 2,
        size: options.fontSize,
        font,
        color,
        opacity: options.opacity,
        rotate: degrees(35),
      });
    } else if (options.position === 'bottom-right') {
      const margin = 28;
      page.drawText(text, {
        x: Math.max(margin, width - textWidth - margin),
        y: margin,
        size: options.fontSize,
        font,
        color,
        opacity: options.opacity,
      });
    } else if (options.position === 'top-center') {
      page.drawText(text, {
        x: Math.max(20, (width - textWidth) / 2),
        y: height - options.fontSize - 24,
        size: options.fontSize,
        font,
        color,
        opacity: options.opacity,
      });
    } else {
      page.drawText(text, {
        x: Math.max(20, (width - textWidth) / 2),
        y: 24,
        size: options.fontSize,
        font,
        color,
        opacity: options.opacity,
      });
    }
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    fileName: `${stripExtension(item.name)}-stamped.pdf`,
    originalSize: item.size,
    outputSize: outBytes.byteLength,
    pageCount: doc.getPageCount(),
    summary: `Applied "${text}" stamp to ${pages.length} page${pages.length === 1 ? '' : 's'}`,
  };
}

export async function compressPdf(
  item: PdfFileItem,
  stripMetadata: boolean
): Promise<PdfResult> {
  const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
  const rebuilt = await PDFDocument.create();
  const copied = await rebuilt.copyPages(src, src.getPageIndices());
  copied.forEach((page) => rebuilt.addPage(page));

  if (stripMetadata) {
    rebuilt.setTitle('');
    rebuilt.setAuthor('');
    rebuilt.setSubject('');
    rebuilt.setKeywords([]);
    rebuilt.setProducer('LocalForge');
    rebuilt.setCreator('');
  }

  const outBytes = await rebuilt.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 100,
  });

  return {
    bytes: outBytes,
    fileName: `${stripExtension(item.name)}-optimized.pdf`,
    originalSize: item.size,
    outputSize: outBytes.byteLength,
    pageCount: rebuilt.getPageCount(),
    summary: stripMetadata
      ? 'Rebuilt with object streams & stripped metadata'
      : 'Rebuilt with compressed object streams',
  };
}

async function imageFileToEmbeddable(
  file: File
): Promise<{ bytes: Uint8Array; kind: 'png' | 'jpg' }> {
  const mime = file.type.toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return { bytes: new Uint8Array(await file.arrayBuffer()), kind: 'jpg' };
  }
  if (mime === 'image/png') {
    return { bytes: new Uint8Array(await file.arrayBuffer()), kind: 'png' };
  }

  // Convert WebP / GIF / BMP / AVIF to PNG via Canvas for pdf-lib compatibility
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Failed to decode image ${file.name}`));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode image.'))),
        'image/png'
      );
    });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'png' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imagesToPdf(
  files: File[],
  pageSize: 'fit' | 'a4' | 'letter',
  marginPt: number
): Promise<PdfResult> {
  if (files.length === 0) {
    throw new Error('Drop at least one image to build a PDF.');
  }

  const doc = await PDFDocument.create();
  let originalSize = 0;

  for (const file of files) {
    originalSize += file.size;
    const { bytes, kind } = await imageFileToEmbeddable(file);
    const embedded =
      kind === 'jpg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);

    const imgW = embedded.width;
    const imgH = embedded.height;

    if (pageSize === 'fit') {
      const page = doc.addPage([imgW + marginPt * 2, imgH + marginPt * 2]);
      page.drawImage(embedded, {
        x: marginPt,
        y: marginPt,
        width: imgW,
        height: imgH,
      });
    } else {
      const [pageW, pageH] =
        pageSize === 'a4' ? [595.28, 841.89] : [612, 792];
      const page = doc.addPage([pageW, pageH]);
      const maxW = Math.max(10, pageW - marginPt * 2);
      const maxH = Math.max(10, pageH - marginPt * 2);
      const scale = Math.min(maxW / imgW, maxH / imgH, 1);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    fileName: `localforge-images-${files.length}.pdf`,
    originalSize,
    outputSize: outBytes.byteLength,
    pageCount: doc.getPageCount(),
    summary: `Combined ${files.length} image${files.length === 1 ? '' : 's'} into PDF`,
  };
}

export async function renderPdfPageDataUrl(
  bytes: Uint8Array,
  pageIndex: number,
  scale = 1.5
): Promise<{ dataUrl: string; width: number; height: number }> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    await pdf.destroy();
  }
}

export async function redactPdfPages(
  item: PdfFileItem,
  rects: RedactionRect[],
  flattenAllPages = false
): Promise<PdfResult> {
  if (rects.length === 0) {
    throw new Error('Draw at least one redaction rectangle on a page first.');
  }

  const rectsByPage = new Map<number, RedactionRect[]>();
  for (const r of rects) {
    const list = rectsByPage.get(r.pageIndex) ?? [];
    list.push(r);
    rectsByPage.set(r.pageIndex, list);
  }

  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const srcDoc = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const pdfJsDoc = await pdfjs.getDocument({ data: item.bytes.slice() }).promise;

  let flattenedCount = 0;

  try {
    const totalPages = srcDoc.getPageCount();
    for (let i = 0; i < totalPages; i++) {
      const pageRects = rectsByPage.get(i) ?? [];
      if (pageRects.length > 0 || flattenAllPages) {
        flattenedCount++;
        const srcPage = srcDoc.getPage(i);
        const { width: ptW, height: ptH } = srcPage.getSize();

        // Render page at 2x resolution so redacted page stays crisp while destroying underlying text
        const pdfPage = await pdfJsDoc.getPage(i + 1);
        const viewport = pdfPage.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pdfPage.render({ canvas, canvasContext: ctx, viewport }).promise;

        // Burn solid black redaction boxes directly into the rasterized pixels
        ctx.fillStyle = '#000000';
        for (const rect of pageRects) {
          const rx = Math.round(rect.x * canvas.width);
          const ry = Math.round(rect.y * canvas.height);
          const rw = Math.round(rect.width * canvas.width);
          const rh = Math.round(rect.height * canvas.height);
          ctx.fillRect(rx, ry, rw, rh);
        }

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) =>
              b
                ? resolve(b)
                : reject(new Error('Failed to rasterize redacted PDF page.')),
            'image/png'
          );
        });
        const pngBytes = new Uint8Array(await blob.arrayBuffer());
        const embedded = await outDoc.embedPng(pngBytes);
        const outPage = outDoc.addPage([ptW, ptH]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: ptW,
          height: ptH,
        });
      } else {
        const [copied] = await outDoc.copyPages(srcDoc, [i]);
        outDoc.addPage(copied);
      }
    }
  } finally {
    await pdfJsDoc.destroy();
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    fileName: `${stripExtension(item.name)}-redacted.pdf`,
    originalSize: item.size,
    outputSize: outBytes.byteLength,
    pageCount: outDoc.getPageCount(),
    summary: `Permanently redacted ${rects.length} area${rects.length === 1 ? '' : 's'} across ${flattenedCount} flattened page${flattenedCount === 1 ? '' : 's'}`,
  };
}
