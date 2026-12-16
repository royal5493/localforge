import JSZip from 'jszip';
import type {
  ImageItem,
  ImageOutputFormat,
  ImageTransformOptions,
} from '../types/studio';
import { extensionForMime, stripExtension } from './format';

export async function loadImageMeta(
  file: File
): Promise<{ width: number; height: number; url: string }> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes) and cannot be loaded.`);
  }
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        URL.revokeObjectURL(url);
        reject(new Error(`"${file.name}" has invalid image dimensions.`));
        return;
      }
      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight,
        url,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to decode image "${file.name}"`));
    };
    img.src = url;
  });
}

export async function processImageWithCanvas(
  sourceUrl: string,
  originalWidth: number,
  originalHeight: number,
  options: ImageTransformOptions
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for processing'));
    el.src = sourceUrl;
  });

  let targetW = originalWidth;
  let targetH = originalHeight;

  if (options.resizeEnabled) {
    if (options.lockAspectRatio) {
      const ratio = originalWidth / Math.max(1, originalHeight);
      if (options.width > 0) {
        targetW = Math.max(1, Math.round(options.width));
        targetH = Math.max(1, Math.round(targetW / ratio));
      } else if (options.height > 0) {
        targetH = Math.max(1, Math.round(options.height));
        targetW = Math.max(1, Math.round(targetH * ratio));
      }
    } else {
      targetW = Math.max(1, Math.round(options.width || originalWidth));
      targetH = Math.max(1, Math.round(options.height || originalHeight));
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  // Re-encoding via Canvas automatically strips all EXIF, GPS & camera metadata
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (options.format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);

  const quality = options.format === 'image/png' ? undefined : options.quality;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encoding failed'))),
      options.format,
      quality
    );
  });

  const url = URL.createObjectURL(blob);
  return { blob, url, width: targetW, height: targetH };
}

export async function buildBatchZip(
  items: ImageItem[],
  format: ImageOutputFormat
): Promise<Blob> {
  const zip = new JSZip();
  const ext = extensionForMime(format);
  const usedNames = new Set<string>();

  for (const item of items) {
    if (!item.processedBlob) continue;
    const base = stripExtension(item.name);
    let candidate = `${base}-localforge.${ext}`;
    let counter = 2;
    while (usedNames.has(candidate)) {
      candidate = `${base}-localforge-${counter}.${ext}`;
      counter++;
    }
    usedNames.add(candidate);
    zip.file(candidate, item.processedBlob);
  }

  return zip.generateAsync({ type: 'blob' });
}
