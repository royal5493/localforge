export type StudioMode =
  | 'home'
  | 'pdf'
  | 'image'
  | 'docs'
  | 'media'
  | 'recipes'
  | 'ai'
  | 'plugins';

export type PdfTool =
  | 'merge'
  | 'split'
  | 'organize'
  | 'watermark'
  | 'compress'
  | 'redact'
  | 'images-to-pdf';

export interface RedactionRect {
  id: string;
  pageIndex: number; // 0-based page index
  x: number; // normalized 0..1 relative to page width
  y: number; // normalized 0..1 relative to page height (top-down canvas coordinates)
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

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

export type DocsTab = 'spreadsheet' | 'code' | 'docx';

export type CodeDocFormat = 'json' | 'yaml' | 'markdown';

export interface SpreadsheetSheet {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface DocFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  kind: 'spreadsheet' | 'json' | 'yaml' | 'markdown' | 'docx';
}

export interface MediaFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  mimeType: string;
  kind: 'video' | 'audio';
  objectUrl: string;
}

export interface CapturedFrame {
  id: string;
  timestamp: number;
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  format: 'png' | 'jpg';
}
