import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import type { ImageOutputFormat, PdfFileItem, WatermarkOptions } from '../types/studio';
import {
  extensionForMime,
  formatBytes,
  isImageFile,
  isPdfFile,
  stripExtension,
  uid,
} from './format';
import {
  compressPdf,
  imagesToPdf,
  inspectPdfFile,
  mergePdfs,
  watermarkPdf,
} from './pdfEngine';

export type PipelineKind = 'image' | 'pdf';

export type ImageStepType =
  | 'img-resize'
  | 'img-convert'
  | 'img-compress'
  | 'img-strip-exif'
  | 'img-to-pdf';

export type PdfStepType =
  | 'pdf-merge'
  | 'pdf-rotate'
  | 'pdf-watermark'
  | 'pdf-compress';

export type PipelineStepType = ImageStepType | PdfStepType;

export interface PipelineStep {
  id: string;
  type: PipelineStepType;
  maxWidth?: number;
  format?: ImageOutputFormat;
  quality?: number;
  pageSize?: 'fit' | 'a4' | 'letter';
  marginPt?: number;
  angle?: 90 | 180 | 270;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkFontSize?: number;
  watermarkPosition?: WatermarkOptions['position'];
  watermarkColor?: WatermarkOptions['color'];
  stripMetadata?: boolean;
}

export interface PipelineRecipe {
  id: string;
  name: string;
  description: string;
  kind: PipelineKind;
  builtIn?: boolean;
  steps: PipelineStep[];
}

export interface StepCatalogItem {
  type: PipelineStepType;
  kind: PipelineKind;
  label: string;
  shortDesc: string;
  createDefault: () => PipelineStep;
}

export interface PipelineProgressEvent {
  stepIndex: number;
  totalSteps: number;
  stepId: string;
  status: 'running' | 'done' | 'error';
  message: string;
  percent: number;
}

export interface PipelineOutputFile {
  name: string;
  blob: Blob;
  mime: string;
  size: number;
}

export interface PipelineRunResult {
  outputs: PipelineOutputFile[];
  totalInputBytes: number;
  totalOutputBytes: number;
  logs: string[];
  durationMs: number;
}

export const STEP_CATALOG: StepCatalogItem[] = [
  {
    type: 'img-resize',
    kind: 'image',
    label: 'Resize Image',
    shortDesc: 'Constrain width to maxWidth while preserving aspect ratio',
    createDefault: () => ({ id: uid(), type: 'img-resize', maxWidth: 1600 }),
  },
  {
    type: 'img-convert',
    kind: 'image',
    label: 'Convert Format',
    shortDesc: 'Convert images to PNG, JPEG, or WebP',
    createDefault: () => ({
      id: uid(),
      type: 'img-convert',
      format: 'image/webp',
    }),
  },
  {
    type: 'img-compress',
    kind: 'image',
    label: 'Compress Quality',
    shortDesc: 'Re-encode images at target quality percentage',
    createDefault: () => ({ id: uid(), type: 'img-compress', quality: 0.8 }),
  },
  {
    type: 'img-strip-exif',
    kind: 'image',
    label: 'Strip EXIF Metadata',
    shortDesc: 'Remove GPS, camera, and embedded EXIF headers via Canvas',
    createDefault: () => ({ id: uid(), type: 'img-strip-exif' }),
  },
  {
    type: 'img-to-pdf',
    kind: 'image',
    label: 'Merge All Images → PDF',
    shortDesc: 'Combine all processed images into one multi-page PDF',
    createDefault: () => ({
      id: uid(),
      type: 'img-to-pdf',
      pageSize: 'a4',
      marginPt: 24,
    }),
  },
  {
    type: 'pdf-merge',
    kind: 'pdf',
    label: 'Merge All PDFs',
    shortDesc: 'Combine all dropped PDF files into a single document',
    createDefault: () => ({ id: uid(), type: 'pdf-merge' }),
  },
  {
    type: 'pdf-rotate',
    kind: 'pdf',
    label: 'Rotate Pages',
    shortDesc: 'Rotate every page clockwise by 90°, 180°, or 270°',
    createDefault: () => ({ id: uid(), type: 'pdf-rotate', angle: 90 }),
  },
  {
    type: 'pdf-watermark',
    kind: 'pdf',
    label: 'Add Watermark Text',
    shortDesc: 'Stamp diagonal, header, footer, or corner text on all pages',
    createDefault: () => ({
      id: uid(),
      type: 'pdf-watermark',
      watermarkText: 'CONFIDENTIAL',
      watermarkOpacity: 0.25,
      watermarkFontSize: 42,
      watermarkPosition: 'diagonal',
      watermarkColor: 'slate',
    }),
  },
  {
    type: 'pdf-compress',
    kind: 'pdf',
    label: 'Compress / Optimize PDF',
    shortDesc: 'Rebuild object streams and optionally strip author metadata',
    createDefault: () => ({
      id: uid(),
      type: 'pdf-compress',
      stripMetadata: true,
    }),
  },
];

export const BUILT_IN_RECIPES: PipelineRecipe[] = [
  {
    id: 'builtin-web-ready-pack',
    name: 'Web-Ready Image Pack',
    description:
      'Resize images to 1600px max width, convert to WebP, compress at 82%, and strip EXIF metadata.',
    kind: 'image',
    builtIn: true,
    steps: [
      { id: 's-web-1', type: 'img-resize', maxWidth: 1600 },
      { id: 's-web-2', type: 'img-convert', format: 'image/webp' },
      { id: 's-web-3', type: 'img-compress', quality: 0.82 },
      { id: 's-web-4', type: 'img-strip-exif' },
    ],
  },
  {
    id: 'builtin-photos-to-pdf',
    name: 'Photos → Compressed PDF',
    description:
      'Resize photos, strip GPS/EXIF, compress to JPEG, and merge everything into a single A4 PDF.',
    kind: 'image',
    builtIn: true,
    steps: [
      { id: 's-p2p-1', type: 'img-resize', maxWidth: 1600 },
      { id: 's-p2p-2', type: 'img-convert', format: 'image/jpeg' },
      { id: 's-p2p-3', type: 'img-compress', quality: 0.78 },
      { id: 's-p2p-4', type: 'img-strip-exif' },
      { id: 's-p2p-5', type: 'img-to-pdf', pageSize: 'a4', marginPt: 24 },
    ],
  },
  {
    id: 'builtin-merge-watermark-pdf',
    name: 'Merge + Watermark + Optimize PDF',
    description:
      'Combine dropped PDFs into one file, stamp a diagonal watermark, and optimize object streams.',
    kind: 'pdf',
    builtIn: true,
    steps: [
      { id: 's-pdf-1', type: 'pdf-merge' },
      {
        id: 's-pdf-2',
        type: 'pdf-watermark',
        watermarkText: 'CONFIDENTIAL',
        watermarkOpacity: 0.22,
        watermarkFontSize: 42,
        watermarkPosition: 'diagonal',
        watermarkColor: 'slate',
      },
      { id: 's-pdf-3', type: 'pdf-compress', stripMetadata: true },
    ],
  },
  {
    id: 'builtin-privacy-clean',
    name: 'Privacy Clean & Shrink',
    description:
      'Wipe camera/GPS EXIF tags, cap resolution to 1920px, and save lightweight JPEGs.',
    kind: 'image',
    builtIn: true,
    steps: [
      { id: 's-priv-1', type: 'img-strip-exif' },
      { id: 's-priv-2', type: 'img-resize', maxWidth: 1920 },
      { id: 's-priv-3', type: 'img-convert', format: 'image/jpeg' },
      { id: 's-priv-4', type: 'img-compress', quality: 0.8 },
    ],
  },
];

const STORAGE_KEY = 'localforge.custom_recipes.v3';

export function loadCustomRecipes(): PipelineRecipe[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is PipelineRecipe =>
        r &&
        typeof r.id === 'string' &&
        typeof r.name === 'string' &&
        (r.kind === 'image' || r.kind === 'pdf') &&
        Array.isArray(r.steps)
    );
  } catch {
    return [];
  }
}

export function saveCustomRecipes(recipes: PipelineRecipe[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportRecipeJson(recipe: PipelineRecipe): string {
  const payload = {
    schema: 'localforge-recipe/v1',
    name: recipe.name,
    description: recipe.description,
    kind: recipe.kind,
    steps: recipe.steps,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseRecipeJson(rawText: string): PipelineRecipe {
  if (!rawText.trim()) {
    throw new Error('Recipe JSON is empty.');
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid JSON syntax in recipe file.');
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.name !== 'string' ||
    (parsed.kind !== 'image' && parsed.kind !== 'pdf') ||
    !Array.isArray(parsed.steps)
  ) {
    throw new Error(
      'Invalid recipe JSON. Expected { name, kind: "image" | "pdf", steps: [...] }.'
    );
  }

  const validTypesForKind = new Set(
    STEP_CATALOG.filter((s) => s.kind === parsed.kind).map((s) => s.type)
  );
  const steps: PipelineStep[] = [];
  for (const rawStep of parsed.steps) {
    if (
      !rawStep ||
      typeof rawStep !== 'object' ||
      !validTypesForKind.has((rawStep as PipelineStep).type)
    ) {
      throw new Error(
        `Recipe contains an unsupported or mismatched step type for a "${parsed.kind}" pipeline.`
      );
    }
    steps.push({
      ...(rawStep as PipelineStep),
      id: uid(),
    });
  }

  if (steps.length === 0) {
    throw new Error('Recipe must contain at least one step.');
  }

  return {
    id: `custom-${uid()}`,
    name: parsed.name.trim() || 'Imported Recipe',
    description:
      typeof parsed.description === 'string'
        ? parsed.description
        : 'Imported LocalForge pipeline recipe.',
    kind: parsed.kind,
    builtIn: false,
    steps,
  };
}

async function decodeImageBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image in pipeline.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderCanvasBlob(
  img: HTMLImageElement,
  width: number,
  height: number,
  mime: ImageOutputFormat,
  quality: number
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encoding failed.'))),
      mime,
      mime === 'image/png' ? undefined : quality
    );
  });
}

function normalizeImageMime(mime: string): ImageOutputFormat {
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'image/jpeg';
  if (mime === 'image/webp') return 'image/webp';
  return 'image/png';
}

async function rotatePdfItem(
  item: PdfFileItem,
  angle: 90 | 180 | 270
): Promise<PdfFileItem> {
  const doc = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
  for (const page of doc.getPages()) {
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + angle) % 360));
  }
  const outBytes = await doc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  const outName = `${stripExtension(item.name)}-rot${angle}.pdf`;
  return {
    id: uid(),
    file: new File([blob], outName, { type: 'application/pdf' }),
    name: outName,
    size: outBytes.byteLength,
    pageCount: doc.getPageCount(),
    bytes: outBytes,
  };
}

export async function runPipeline(
  recipe: PipelineRecipe,
  files: File[],
  onProgress: (event: PipelineProgressEvent) => void
): Promise<PipelineRunResult> {
  const startedAt = performance.now();
  if (recipe.steps.length === 0) {
    throw new Error('Add at least one step to the pipeline before running.');
  }
  if (files.length === 0) {
    throw new Error('Drop at least one input file to execute this recipe.');
  }

  const totalInputBytes = files.reduce((acc, f) => acc + f.size, 0);
  const logs: string[] = [];

  if (recipe.kind === 'image') {
    const imgFiles = files.filter(isImageFile);
    if (imgFiles.length === 0) {
      throw new Error(
        'This is an Image recipe. Drop PNG, JPEG, or WebP files to run it.'
      );
    }

    let workingImages: { name: string; blob: Blob; mime: ImageOutputFormat }[] =
      imgFiles.map((f) => ({
        name: f.name,
        blob: f,
        mime: normalizeImageMime(f.type),
      }));
    let pdfOutput: PipelineOutputFile | null = null;
    let currentQuality = 0.9;

    for (let i = 0; i < recipe.steps.length; i++) {
      const step = recipe.steps[i];
      const basePercent = Math.round((i / recipe.steps.length) * 100);
      onProgress({
        stepIndex: i,
        totalSteps: recipe.steps.length,
        stepId: step.id,
        status: 'running',
        message: `Running step ${i + 1}/${recipe.steps.length}...`,
        percent: basePercent,
      });

      if (pdfOutput) {
        logs.push(
          `Step ${i + 1}: Skipped (${step.type}) — images were already merged into PDF.`
        );
        onProgress({
          stepIndex: i,
          totalSteps: recipe.steps.length,
          stepId: step.id,
          status: 'done',
          message: 'Already merged into PDF',
          percent: Math.round(((i + 1) / recipe.steps.length) * 100),
        });
        continue;
      }

      if (step.type === 'img-resize') {
        const maxW = Math.max(64, Number(step.maxWidth) || 1600);
        const next: typeof workingImages = [];
        for (const item of workingImages) {
          const img = await decodeImageBlob(item.blob);
          const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
          const outW = Math.max(1, Math.round(img.naturalWidth * scale));
          const outH = Math.max(1, Math.round(img.naturalHeight * scale));
          const blob = await renderCanvasBlob(
            img,
            outW,
            outH,
            item.mime,
            currentQuality
          );
          next.push({ ...item, blob });
        }
        workingImages = next;
        logs.push(
          `Step ${i + 1}: Resized ${workingImages.length} image(s) to max width ${maxW}px.`
        );
      } else if (step.type === 'img-convert') {
        const targetFormat: ImageOutputFormat = step.format ?? 'image/webp';
        const ext = extensionForMime(targetFormat);
        const next: typeof workingImages = [];
        for (const item of workingImages) {
          const img = await decodeImageBlob(item.blob);
          const blob = await renderCanvasBlob(
            img,
            img.naturalWidth,
            img.naturalHeight,
            targetFormat,
            currentQuality
          );
          next.push({
            name: `${stripExtension(item.name)}.${ext}`,
            blob,
            mime: targetFormat,
          });
        }
        workingImages = next;
        logs.push(
          `Step ${i + 1}: Converted ${workingImages.length} image(s) to ${ext.toUpperCase()}.`
        );
      } else if (step.type === 'img-compress') {
        currentQuality = Math.min(1, Math.max(0.1, Number(step.quality) || 0.8));
        const next: typeof workingImages = [];
        for (const item of workingImages) {
          const img = await decodeImageBlob(item.blob);
          const targetMime: ImageOutputFormat =
            item.mime === 'image/png' ? 'image/webp' : item.mime;
          const ext = extensionForMime(targetMime);
          const blob = await renderCanvasBlob(
            img,
            img.naturalWidth,
            img.naturalHeight,
            targetMime,
            currentQuality
          );
          next.push({
            name: `${stripExtension(item.name)}.${ext}`,
            blob,
            mime: targetMime,
          });
        }
        workingImages = next;
        logs.push(
          `Step ${i + 1}: Compressed ${workingImages.length} image(s) at ${Math.round(currentQuality * 100)}% quality.`
        );
      } else if (step.type === 'img-strip-exif') {
        const next: typeof workingImages = [];
        for (const item of workingImages) {
          const img = await decodeImageBlob(item.blob);
          const blob = await renderCanvasBlob(
            img,
            img.naturalWidth,
            img.naturalHeight,
            item.mime,
            currentQuality
          );
          next.push({ ...item, blob });
        }
        workingImages = next;
        logs.push(
          `Step ${i + 1}: Stripped EXIF/GPS metadata from ${workingImages.length} image(s).`
        );
      } else if (step.type === 'img-to-pdf') {
        const asFiles = workingImages.map(
          (w) => new File([w.blob], w.name, { type: w.mime })
        );
        const res = await imagesToPdf(
          asFiles,
          step.pageSize ?? 'a4',
          step.marginPt ?? 24
        );
        const pdfBlob = new Blob([new Uint8Array(res.bytes)], {
          type: 'application/pdf',
        });
        pdfOutput = {
          name: `${stripExtension(recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}.pdf`,
          blob: pdfBlob,
          mime: 'application/pdf',
          size: pdfBlob.size,
        };
        logs.push(
          `Step ${i + 1}: Merged ${asFiles.length} image(s) into ${pdfOutput.name} (${formatBytes(pdfOutput.size)}).`
        );
      }

      onProgress({
        stepIndex: i,
        totalSteps: recipe.steps.length,
        stepId: step.id,
        status: 'done',
        message: logs[logs.length - 1] ?? 'Completed',
        percent: Math.round(((i + 1) / recipe.steps.length) * 100),
      });
    }

    const outputs: PipelineOutputFile[] = pdfOutput
      ? [pdfOutput]
      : workingImages.map((w) => ({
          name: w.name,
          blob: w.blob,
          mime: w.mime,
          size: w.blob.size,
        }));

    return {
      outputs,
      totalInputBytes,
      totalOutputBytes: outputs.reduce((acc, o) => acc + o.size, 0),
      logs,
      durationMs: Math.round(performance.now() - startedAt),
    };
  }

  // PDF Pipeline
  const pdfFiles = files.filter(isPdfFile);
  if (pdfFiles.length === 0) {
    throw new Error('This is a PDF recipe. Drop one or more .pdf files to run it.');
  }

  let workingPdfs: PdfFileItem[] = await Promise.all(
    pdfFiles.map(inspectPdfFile)
  );

  for (let i = 0; i < recipe.steps.length; i++) {
    const step = recipe.steps[i];
    onProgress({
      stepIndex: i,
      totalSteps: recipe.steps.length,
      stepId: step.id,
      status: 'running',
      message: `Running step ${i + 1}/${recipe.steps.length}...`,
      percent: Math.round((i / recipe.steps.length) * 100),
    });

    if (step.type === 'pdf-merge') {
      if (workingPdfs.length >= 2) {
        const res = await mergePdfs(workingPdfs);
        const blob = new Blob([new Uint8Array(res.bytes)], {
          type: 'application/pdf',
        });
        workingPdfs = [
          {
            id: uid(),
            file: new File([blob], res.fileName, { type: 'application/pdf' }),
            name: res.fileName,
            size: res.outputSize,
            pageCount: res.pageCount,
            bytes: res.bytes,
          },
        ];
        logs.push(`Step ${i + 1}: ${res.summary}.`);
      } else {
        logs.push(
          `Step ${i + 1}: Single PDF provided — passed through without merging.`
        );
      }
    } else if (step.type === 'pdf-rotate') {
      const angle = step.angle ?? 90;
      const next: PdfFileItem[] = [];
      for (const item of workingPdfs) {
        next.push(await rotatePdfItem(item, angle));
      }
      workingPdfs = next;
      logs.push(
        `Step ${i + 1}: Rotated all pages by ${angle}° across ${workingPdfs.length} PDF(s).`
      );
    } else if (step.type === 'pdf-watermark') {
      const opts: WatermarkOptions = {
        text: step.watermarkText?.trim() || 'CONFIDENTIAL',
        opacity: step.watermarkOpacity ?? 0.25,
        fontSize: step.watermarkFontSize ?? 42,
        position: step.watermarkPosition ?? 'diagonal',
        color: step.watermarkColor ?? 'slate',
      };
      const next: PdfFileItem[] = [];
      for (const item of workingPdfs) {
        const res = await watermarkPdf(item, opts);
        const blob = new Blob([new Uint8Array(res.bytes)], {
          type: 'application/pdf',
        });
        next.push({
          id: uid(),
          file: new File([blob], res.fileName, { type: 'application/pdf' }),
          name: res.fileName,
          size: res.outputSize,
          pageCount: res.pageCount,
          bytes: res.bytes,
        });
      }
      workingPdfs = next;
      logs.push(
        `Step ${i + 1}: Stamped "${opts.text}" watermark on ${workingPdfs.length} PDF(s).`
      );
    } else if (step.type === 'pdf-compress') {
      const stripMeta = step.stripMetadata ?? true;
      const next: PdfFileItem[] = [];
      for (const item of workingPdfs) {
        const res = await compressPdf(item, stripMeta);
        const blob = new Blob([new Uint8Array(res.bytes)], {
          type: 'application/pdf',
        });
        next.push({
          id: uid(),
          file: new File([blob], res.fileName, { type: 'application/pdf' }),
          name: res.fileName,
          size: res.outputSize,
          pageCount: res.pageCount,
          bytes: res.bytes,
        });
      }
      workingPdfs = next;
      logs.push(
        `Step ${i + 1}: Optimized ${workingPdfs.length} PDF(s) with object streams${stripMeta ? ' & stripped metadata' : ''}.`
      );
    }

    onProgress({
      stepIndex: i,
      totalSteps: recipe.steps.length,
      stepId: step.id,
      status: 'done',
      message: logs[logs.length - 1] ?? 'Completed',
      percent: Math.round(((i + 1) / recipe.steps.length) * 100),
    });
  }

  const outputs: PipelineOutputFile[] = workingPdfs.map((p) => {
    const blob = new Blob([new Uint8Array(p.bytes)], {
      type: 'application/pdf',
    });
    return {
      name: p.name,
      blob,
      mime: 'application/pdf',
      size: blob.size,
    };
  });

  return {
    outputs,
    totalInputBytes,
    totalOutputBytes: outputs.reduce((acc, o) => acc + o.size, 0),
    logs,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

export async function bundleOutputsZip(
  outputs: PipelineOutputFile[]
): Promise<Blob> {
  const zip = new JSZip();
  const used = new Set<string>();
  for (const out of outputs) {
    let candidate = out.name;
    let n = 2;
    while (used.has(candidate)) {
      const dot = out.name.lastIndexOf('.');
      candidate =
        dot > 0
          ? `${out.name.slice(0, dot)}-${n}${out.name.slice(dot)}`
          : `${out.name}-${n}`;
      n++;
    }
    used.add(candidate);
    zip.file(candidate, out.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}
