import { isPdfFile } from './format';

export interface OcrProgress {
  status: string;
  progress: number; // 0..100
  page?: number;
  totalPages?: number;
}

export interface OcrResult {
  text: string;
  confidence: number;
  wordCount: number;
  pageCount: number;
  durationMs: number;
  previewUrl?: string;
}

export interface BgRemoveOptions {
  mode: 'flood-fill' | 'global-color';
  tolerance: number; // 0..180
  feather: number; // 0..60
  seedColor?: [number, number, number] | null;
  seedPoint?: { x: number; y: number } | null; // normalized 0..1
}

export interface BgRemoveResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  removedPercent: number;
  sampledColor: [number, number, number];
}

async function renderPdfPagesToDataUrls(
  file: File,
  maxPages = 8
): Promise<string[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  const total = Math.min(pdf.numPages, maxPages);
  const urls: string[] = [];

  try {
    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      urls.push(canvas.toDataURL('image/png'));
    }
  } finally {
    await pdf.destroy();
  }

  return urls;
}

export async function runLocalOcr(
  file: File,
  language: string,
  onProgress: (p: OcrProgress) => void
): Promise<OcrResult> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes) and cannot be scanned.`);
  }
  const startedAt = performance.now();
  let pageImages: string[] = [];
  let createdObjectUrl: string | null = null;

  if (isPdfFile(file)) {
    onProgress({ status: 'Rendering PDF pages locally...', progress: 8 });
    pageImages = await renderPdfPagesToDataUrls(file, 8);
    if (pageImages.length === 0) {
      throw new Error('Could not render any pages from the dropped PDF.');
    }
  } else {
    createdObjectUrl = URL.createObjectURL(file);
    pageImages = [createdObjectUrl];
  }

  onProgress({
    status: 'Initializing local Tesseract WASM engine...',
    progress: 15,
    page: 1,
    totalPages: pageImages.length,
  });

  const { createWorker } = await import('tesseract.js');
  let activePageIdx = 0;

  const worker = await createWorker(language, 1, {
    logger: (m) => {
      if (typeof m.progress === 'number') {
        const pageSlice = 80 / pageImages.length;
        const overall = Math.min(
          99,
          Math.round(15 + activePageIdx * pageSlice + m.progress * pageSlice)
        );
        onProgress({
          status: m.status || 'Recognizing text...',
          progress: overall,
          page: activePageIdx + 1,
          totalPages: pageImages.length,
        });
      }
    },
  });

  try {
    const chunks: string[] = [];
    let confidenceSum = 0;

    for (let i = 0; i < pageImages.length; i++) {
      activePageIdx = i;
      const res = await worker.recognize(pageImages[i]);
      const pageText = (res.data.text || '').trim();
      if (pageImages.length > 1) {
        chunks.push(`--- Page ${i + 1} ---\n${pageText}`);
      } else {
        chunks.push(pageText);
      }
      confidenceSum += res.data.confidence || 0;
    }

    const combinedText = chunks.join('\n\n').trim();
    const wordCount = combinedText
      ? combinedText.split(/\s+/).filter(Boolean).length
      : 0;
    const confidence =
      pageImages.length > 0 ? Math.round(confidenceSum / pageImages.length) : 0;

    onProgress({
      status: 'OCR Complete',
      progress: 100,
      page: pageImages.length,
      totalPages: pageImages.length,
    });

    return {
      text: combinedText,
      confidence,
      wordCount,
      pageCount: pageImages.length,
      durationMs: Math.round(performance.now() - startedAt),
      previewUrl: isPdfFile(file) ? pageImages[0] : undefined,
    };
  } finally {
    await worker.terminate();
    if (createdObjectUrl) {
      URL.revokeObjectURL(createdObjectUrl);
    }
  }
}

export async function loadImageToImageData(
  file: File
): Promise<{
  imageData: ImageData;
  width: number;
  height: number;
  previewUrl: string;
}> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes) and cannot be opened.`);
  }
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    el.src = url;
  });

  // Cap processing resolution for instant interactive slider updates while keeping crisp HD quality
  const maxDim = 1800;
  const scale =
    Math.max(img.naturalWidth, img.naturalHeight) > maxDim
      ? maxDim / Math.max(img.naturalWidth, img.naturalHeight)
      : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    URL.revokeObjectURL(url);
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);

  return { imageData, width, height, previewUrl: url };
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleAverageCorners(
  data: Uint8ClampedArray,
  width: number,
  height: number
): [number, number, number] {
  const coords = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const [x, y] of coords) {
    const idx = (y * width + x) * 4;
    r += data[idx];
    g += data[idx + 1];
    b += data[idx + 2];
  }
  return [Math.round(r / 4), Math.round(g / 4), Math.round(b / 4)];
}

export async function removeBackgroundLocal(
  source: ImageData,
  options: BgRemoveOptions
): Promise<BgRemoveResult> {
  const { width, height } = source;
  const out = new ImageData(
    new Uint8ClampedArray(source.data),
    width,
    height
  );
  const data = out.data;
  const totalPixels = width * height;

  let targetColor: [number, number, number];
  if (options.seedColor) {
    targetColor = options.seedColor;
  } else if (options.seedPoint) {
    const sx = Math.min(
      width - 1,
      Math.max(0, Math.round(options.seedPoint.x * (width - 1)))
    );
    const sy = Math.min(
      height - 1,
      Math.max(0, Math.round(options.seedPoint.y * (height - 1)))
    );
    const idx = (sy * width + sx) * 4;
    targetColor = [data[idx], data[idx + 1], data[idx + 2]];
  } else {
    targetColor = sampleAverageCorners(data, width, height);
  }

  const [tr, tg, tb] = targetColor;
  const tol = Math.max(0, options.tolerance);
  const feather = Math.max(0, options.feather);
  const outerTol = tol + feather;

  let removedCount = 0;

  if (options.mode === 'global-color') {
    for (let p = 0; p < totalPixels; p++) {
      const idx = p * 4;
      const dist = colorDist(data[idx], data[idx + 1], data[idx + 2], tr, tg, tb);
      if (dist <= tol) {
        data[idx + 3] = 0;
        removedCount++;
      } else if (feather > 0 && dist < outerTol) {
        const factor = (dist - tol) / feather;
        data[idx + 3] = Math.round(data[idx + 3] * factor);
      }
    }
  } else {
    // Corner/seed-based BFS flood fill
    const visited = new Uint8Array(totalPixels);
    const mask = new Uint8Array(totalPixels); // 1 = fully removed
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const p = y * width + x;
      if (visited[p]) return;
      visited[p] = 1;
      const idx = p * 4;
      const dist = colorDist(data[idx], data[idx + 1], data[idx + 2], tr, tg, tb);
      if (dist <= tol) {
        queue[tail++] = p;
      }
    };

    if (options.seedPoint) {
      const sx = Math.min(
        width - 1,
        Math.max(0, Math.round(options.seedPoint.x * (width - 1)))
      );
      const sy = Math.min(
        height - 1,
        Math.max(0, Math.round(options.seedPoint.y * (height - 1)))
      );
      enqueue(sx, sy);
    } else {
      // Seed from all 4 corners and perimeter edges matching tolerance
      enqueue(0, 0);
      enqueue(width - 1, 0);
      enqueue(0, height - 1);
      enqueue(width - 1, height - 1);
      const stepX = Math.max(1, Math.floor(width / 16));
      for (let x = 0; x < width; x += stepX) {
        enqueue(x, 0);
        enqueue(x, height - 1);
      }
      const stepY = Math.max(1, Math.floor(height / 16));
      for (let y = 0; y < height; y += stepY) {
        enqueue(0, y);
        enqueue(width - 1, y);
      }
    }

    while (head < tail) {
      const p = queue[head++];
      mask[p] = 1;
      data[p * 4 + 3] = 0;
      removedCount++;

      const x = p % width;
      const y = (p - x) / width;

      if (x > 0) enqueue(x - 1, y);
      if (x + 1 < width) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y + 1 < height) enqueue(x, y + 1);
    }

    // Soft feathering pass on pixels adjacent to removed background
    if (feather > 0) {
      const radius = Math.min(4, Math.max(1, Math.round(feather / 15)));
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const p = y * width + x;
          if (mask[p] === 1) continue;
          let touchesBg = false;
          for (let dy = -radius; dy <= radius && !touchesBg; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= height) continue;
            for (let dx = -radius; dx <= radius; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= width) continue;
              if (mask[ny * width + nx] === 1) {
                touchesBg = true;
                break;
              }
            }
          }
          if (touchesBg) {
            const idx = p * 4;
            const dist = colorDist(
              data[idx],
              data[idx + 1],
              data[idx + 2],
              tr,
              tg,
              tb
            );
            if (dist < outerTol) {
              const factor = Math.max(0, Math.min(1, (dist - tol) / feather));
              data[idx + 3] = Math.round(data[idx + 3] * factor);
            }
          }
        }
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.putImageData(out, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export PNG.'))),
      'image/png'
    );
  });

  return {
    blob,
    dataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    removedPercent: Math.round((removedCount / Math.max(1, totalPixels)) * 100),
    sampledColor: targetColor,
  };
}
