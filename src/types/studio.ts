export type StudioMode = 'home' | 'pdf' | 'image';

export type PdfTool =
  | 'merge'
  | 'split'
  | 'organize'
  | 'watermark'
  | 'compress'
  | 'images-to-pdf';

export interface PdfFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
  bytes: Uint8Array;
}

export interface PdfPageState {
  pageIndex: number; // 0-based original page index
  rotation: 0 | 90 | 180 | 270;
  deleted: boolean;
  thumbnailUrl?: string;
}

export interface PdfResult {
  bytes: Uint8Array;
  fileName: string;
  originalSize: number;
  outputSize: number;
  pageCount: number;
  summary: string;
}

export interface WatermarkOptions {
  text: string;
  opacity: number; // 0.05 to 1
  fontSize: number;
  position: 'diagonal' | 'bottom-right' | 'top-center' | 'bottom-center';
  color: 'slate' | 'cyan' | 'rose' | 'emerald' | 'dark';
}

export type ImageOutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export interface ImageItem {
  id: string;
  file: File;
  name: string;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  originalUrl: string;
  processedBlob?: Blob;
  processedUrl?: string;
  processedSize?: number;
  outputWidth?: number;
  outputHeight?: number;
  processing: boolean;
  error?: string;
}

export interface ImageTransformOptions {
  format: ImageOutputFormat;
  quality: number; // 0.1 to 1.0
  resizeEnabled: boolean;
  width: number;
  height: number;
  lockAspectRatio: boolean;
}
