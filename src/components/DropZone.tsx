import { useRef, useState } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  Puzzle,
  Sparkles,
  UploadCloud,
  Workflow,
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
    <section className="mx-auto flex w-full max-w-6xl flex-col items-center px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
      {/* Hero Copy */}
      <div className="mb-8 text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1 text-xs font-medium text-sky-200 backdrop-blur-xl">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span>Zero-Upload Browser Studio &middot; Phase 3 (v0.3.0)</span>
        </div>
        <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl">
          Private Files, Pipelines &amp; Local AI.
          <br />
          <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-purple-300 bg-clip-text text-transparent">
            Nothing Leaves Your Device.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Drop any PDF, image, spreadsheet, JSON/YAML/Markdown, Word doc, video,
          audio, or SVG below to auto-launch the matching studio &mdash; or jump
          into visual Pipelines, Local AI OCR, and Community Plugins.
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
          accept=".pdf,application/pdf,image/*,.svg,.csv,.xlsx,.xls,.json,.yaml,.yml,.md,.markdown,.docx,video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.ogg"
          onChange={handleChange}
          className="hidden"
        />

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-br from-sky-400/20 via-indigo-500/20 to-purple-500/20 shadow-lg transition-transform duration-300 group-hover:scale-110">
          <UploadCloud className="h-8 w-8 text-sky-300" />
        </div>

        <h2 className="mt-5 text-xl font-semibold text-white">
          {dragging
            ? 'Release to auto-launch studio'
            : 'Drop any supported file anywhere here'}
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Auto-routes <span className="text-sky-300">.pdf</span> &middot;{' '}
          <span className="text-purple-300">.png .jpg .webp</span> &middot;{' '}
          <span className="text-emerald-300">
            .csv .xlsx .json .yaml .md .docx
          </span>{' '}
          &middot;{' '}
          <span className="text-amber-300">.mp4 .webm .mov .mp3 .wav</span>{' '}
          &middot; <span className="text-indigo-300">.svg</span>
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1">
            <Lock className="h-3 w-3 text-emerald-400" />
            100% Client-Side
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1">
            <Zap className="h-3 w-3 text-amber-300" />
            Instant Local Engine
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1">
            <Sparkles className="h-3 w-3 text-sky-300" />
            Zero Account Needed
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-slate-400"
            title="Copy any screenshot, image, or text and press Ctrl+V (or Cmd+V on Mac) anywhere on this page"
          >
            Tip: Press <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">Ctrl+V</kbd> to paste
          </span>
        </div>
      </div>

      {/* Beginner-Friendly: How it works in 3 simple steps */}
      <div className="glass-panel mt-6 w-full rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.04] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white sm:text-base">
            New here? How LocalForge works in 3 simple steps
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-200">
            <Lock className="h-3 w-3 text-emerald-300" />
            Your files never leave your computer
          </span>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/20 p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/25 text-xs font-bold text-sky-200">
                1
              </span>
              <span className="text-xs font-semibold text-white">
                Drop any file
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Drag a file into the box above — or click the box to pick a file
              from your computer.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-500/25 text-xs font-bold text-purple-200">
                2
              </span>
              <span className="text-xs font-semibold text-white">
                Edit or convert
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Combine PDFs, shrink photos, edit spreadsheets, or pull text out
              of pictures — no sign-up needed.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 text-xs font-bold text-emerald-200">
                3
              </span>
              <span className="text-xs font-semibold text-white">
                Click Download
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Save your finished file straight to your Downloads folder. Nothing
              is ever uploaded to the internet.
            </p>
          </div>
        </div>
      </div>

      {/* Phase 3 Featured Workspaces */}
      <div className="mt-8 grid w-full grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelectMode('recipes')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-5 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-300">
                <Workflow className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                  NEW v0.3
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-cyan-300" />
              </div>
            </div>
            <h3 className="mt-3.5 text-base font-semibold text-white">
              Visual Pipelines (&ldquo;Recipes&rdquo;)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Chain image &amp; PDF steps, run 4 built-in presets, save custom
              recipes to localStorage, and export/import .json workflows.
            </p>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {['Visual Steps', '4 Presets', 'JSON Export', 'Batch ZIP'].map(
              (tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300"
                >
                  {tag}
                </span>
              )
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('ai')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-5 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-fuchsia-400/25 bg-fuchsia-500/15 text-fuchsia-300">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-200">
                  NEW v0.3
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-fuchsia-300" />
              </div>
            </div>
            <h3 className="mt-3.5 text-base font-semibold text-white">
              Browser Local AI Studio
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              <span
                className="underline decoration-dotted underline-offset-2"
                title="OCR (Optical Character Recognition) reads text inside photos or scanned PDFs so you can copy and edit it."
              >
                OCR (Read Text from Images &amp; PDFs)
              </span>{' '}
              plus an instant offline Background Remover for clean transparent
              cutouts.
            </p>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {(
              [
                ['WASM OCR', 'Reads text from photos & scanned PDFs right on your computer'],
                ['PDF → Text', 'Turn scanned PDF pages into editable text'],
                ['BG Remover', 'Erase photo backgrounds into transparent PNGs'],
                ['0 API Calls', 'Runs offline without sending images to any AI server'],
              ] as const
            ).map(([tag, tip]) => (
              <span
                key={tag}
                title={tip}
                className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('plugins')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-5 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
                <Puzzle className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
                  NEW v0.3
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-300" />
              </div>
            </div>
            <h3 className="mt-3.5 text-base font-semibold text-white">
              Open Plugin Studio
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Handy extra tools: shrink SVG graphics, check{' '}
              <span
                className="underline decoration-dotted underline-offset-2"
                title="SHA-256 is a unique digital fingerprint for a file — useful to verify a download wasn't altered."
              >
                SHA-256 file fingerprints
              </span>
              , and create scannable QR codes offline.
            </p>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {(
              [
                ['SVG Optimizer', 'Shrinks vector graphics by removing hidden editor bloat'],
                ['SHA-256 / Base64', 'Digital file fingerprint to verify integrity & encode data'],
                ['Offline QR', 'Create scannable QR codes without internet'],
                ['SDK', 'Developers can add custom local tools in 1 file'],
              ] as const
            ).map(([tag, tip]) => (
              <span
                key={tag}
                title={tip}
                className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </button>
      </div>

      {/* Core 4 Studios */}
      <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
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
              Merge, split, rotate &amp; delete pages, watermark, compress,
              convert images to PDF, and permanently black out sensitive info
              with{' '}
              <span
                className="underline decoration-dotted underline-offset-2"
                title="Pixel-Level Redaction converts the page to pixels and burns solid black boxes over private info so nobody can copy or uncover the hidden text."
              >
                Pixel-Level Redaction
              </span>
              .
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(
              [
                ['Merge', 'Combine multiple PDFs into one file'],
                ['Split', 'Pull out only the pages you need'],
                ['Rotate', 'Fix upside-down or sideways pages'],
                ['Watermark', 'Stamp text like CONFIDENTIAL across pages'],
                ['Compress', 'Make PDF file sizes smaller'],
                ['Pixel Redact', 'Permanently black out private text so it cannot be copied or recovered'],
              ] as const
            ).map(([tag, tip]) => (
              <span
                key={tag}
                title={tip}
                className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
              >
                {tag}
              </span>
            ))}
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
              lock, tune quality with live before/after savings, auto-strip{' '}
              <span
                className="underline decoration-dotted underline-offset-2"
                title="EXIF metadata is hidden info stored inside photos, like your GPS location, date taken, and camera model. LocalForge removes it automatically."
              >
                EXIF metadata
              </span>
              , and export batch ZIPs.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(
              [
                ['PNG / JPG / WebP', 'Convert photos to smaller or more compatible formats'],
                ['Resize', 'Change image width and height without stretching'],
                ['Quality %', 'Shrink file size while previewing savings'],
                ['Strip EXIF', 'Automatically removes hidden GPS location & camera info from photos'],
                ['Batch ZIP', 'Download all converted images in one ZIP folder'],
              ] as const
            ).map(([tag, tip]) => (
              <span
                key={tag}
                title={tip}
                className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('docs')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-6 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-300">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-emerald-300" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-white">
              Docs &amp; Data Studio
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Edit CSV &amp; Excel spreadsheets inline, format &amp; convert
              JSON ↔ YAML, preview Markdown live, and convert DOCX to HTML,
              Markdown, or text.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {[
              'CSV / XLSX Editor',
              'JSON ↔ YAML',
              'Markdown Preview',
              'DOCX Converter',
            ].map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('media')}
          className="glass-card group flex flex-col justify-between rounded-2xl p-6 text-left"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/15 text-amber-300">
                <Film className="h-5 w-5" />
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-amber-300" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-white">
              Video &amp; Audio Studio
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Trim clips, extract uncompressed 16-bit WAV audio via Web Audio,
              capture crisp PNG/JPG frame strips, and re-encode/compress video
              natively in-browser.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {[
              'Trim Player',
              'Extract .WAV',
              'Frame Strips',
              'Compress Video',
            ].map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </button>
      </div>
    </section>
  );
}
