import { useRef, useState } from 'react';
import {
  ArrowRight,
  FileText,
  Image as ImageIcon,
  Lock,
  Sparkles,
  UploadCloud,
  Zap,
} from 'lucide-react';
import type { StudioMode } from '../types/studio';

interface DropZoneProps {
  onFilesDropped: (files: File[]) => void;
  onSelectMode: (mode: StudioMode) => void;
}

export function DropZone({ onFilesDropped, onSelectMode }: DropZoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onFilesDropped(files);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      onFilesDropped(files);
    }
    e.target.value = '';
  };

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col items-center px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      {/* Hero Copy */}
      <div className="mb-8 text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1 text-xs font-medium text-sky-200 backdrop-blur-xl">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span>Zero-Upload Browser Studio &middot; Phase 1 MVP</span>
        </div>
        <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
          Private File &amp; PDF Studio.
          <br />
          <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-purple-300 bg-clip-text text-transparent">
            Nothing Leaves Your Device.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Drop any PDF or image below to auto-launch the matching studio. Merge,
          split, rotate, watermark, compress PDFs, or batch-optimize images with
          automatic EXIF removal &mdash; all locally in RAM.
        </p>
      </div>

      {/* Universal Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`glass-panel group relative w-full cursor-pointer rounded-3xl p-8 text-center transition-all duration-300 sm:p-12 ${
          dragging
            ? 'scale-[1.01] border-sky-400/70 bg-sky-500/10 shadow-[0_0_50px_rgba(56,189,248,0.28)]'
            : 'hover:border-white/25'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf,image/*"
          onChange={handleChange}
          className="hidden"
        />

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-br from-sky-400/20 via-indigo-500/20 to-purple-500/20 shadow-lg transition-transform duration-300 group-hover:scale-110">
          <UploadCloud className="h-8 w-8 text-sky-300" />
        </div>

        <h2 className="mt-5 text-xl font-semibold text-white">
          {dragging
            ? 'Release to launch studio'
            : 'Drop PDFs or Images anywhere here'}
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Auto-detects <span className="text-sky-300">.pdf</span>,{' '}
          <span className="text-purple-300">.png</span>,{' '}
          <span className="text-purple-300">.jpg</span>,{' '}
          <span className="text-purple-300">.webp</span> &mdash; or click to
          browse local files
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1">
            <Lock className="h-3 w-3 text-emerald-400" />
            100% Client-Side
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1">
            <Zap className="h-3 w-3 text-amber-300" />
            Instant Processing
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1">
            <Sparkles className="h-3 w-3 text-sky-300" />
            Zero Account Needed
          </span>
        </div>
      </div>

      {/* Quick Studio Cards */}
      <div className="mt-8 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelectMode('pdf')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-6 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                <FileText className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-sky-300" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-white">
              PDF Studio
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Merge &amp; reorder PDFs, extract page ranges, rotate &amp; delete
              pages, apply watermarks/stamps, compress streams, and convert
              images to PDF.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {['Merge', 'Split', 'Rotate', 'Watermark', 'Compress', 'Img → PDF'].map(
              (tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
                >
                  {tag}
                </span>
              )
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('image')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-6 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-purple-400/25 bg-purple-500/15 text-purple-300">
                <ImageIcon className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-purple-300" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-white">
              Image Studio
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Convert between PNG, JPEG &amp; WebP, resize with aspect-ratio
              lock, tune quality with live before/after savings, auto-strip
              EXIF, and export batch ZIPs.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {['PNG / JPG / WebP', 'Resize', 'Quality %', 'Strip EXIF', 'Batch ZIP'].map(
              (tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
                >
                  {tag}
                </span>
              )
            )}
          </div>
        </button>
      </div>
    </section>
  );
}
