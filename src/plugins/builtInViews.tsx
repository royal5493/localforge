import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  QrCode,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  calcSavingsPercent,
  copyToClipboard,
  formatBytes,
  stripExtension,
  triggerDownload,
} from '../utils/format';
import { generateQrMatrix, qrMatrixToSvg, type QrMatrix } from './qrEncoder';
import type { PluginComponentProps } from './types';

export function optimizeSvgMarkup(
  raw: string,
  options?: { removeComments?: boolean; removeMetadata?: boolean; minifyWhitespace?: boolean }
): string {
  const removeComments = options?.removeComments ?? true;
  const removeMetadata = options?.removeMetadata ?? true;
  const minifyWhitespace = options?.minifyWhitespace ?? true;

  let out = raw.trim();
  out = out.replace(/<\?xml[\s\S]*?\?>/gi, '');
  out = out.replace(/<!DOCTYPE[\s\S]*?>/gi, '');

  if (removeComments) {
    out = out.replace(/<!--[\s\S]*?-->/g, '');
  }
  if (removeMetadata) {
    out = out.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
    out = out.replace(/<sodipodi:namedview[\s\S]*?\/>/gi, '');
    out = out.replace(/<sodipodi:namedview[\s\S]*?<\/sodipodi:namedview>/gi, '');
    out = out.replace(/\s+(inkscape|sodipodi|sketch|xmlns:inkscape|xmlns:sodipodi|xmlns:dc|xmlns:cc|xmlns:rdf):?[a-zA-Z0-9_-]*="[^"]*"/g, '');
    out = out.replace(/<g\s*>\s*<\/g>/gi, '');
  }
  if (minifyWhitespace) {
    out = out.replace(/>\s+</g, '><');
    out = out.replace(/\s{2,}/g, ' ');
    out = out.replace(/\s+\/>/g, '/>');
  }
  return out.trim();
}

const SAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->
<svg xmlns="http://www.w3.org/2000/svg"
     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     viewBox="0 0 240 160" width="240" height="160">
  <metadata>
    <rdf:RDF>Editor bloat metadata that adds unnecessary bytes</rdf:RDF>
  </metadata>
  <defs>
    <linearGradient id="lg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#a855f7" />
    </linearGradient>
  </defs>
  <!-- Background badge -->
  <rect x="16" y="16" width="208" height="128" rx="24" fill="url(#lg)" opacity="0.2" stroke="#38bdf8" stroke-width="3" />
  <g></g>
  <circle cx="120" cy="80" r="36" fill="url(#lg)" />
  <path d="M 106 80 L 116 90 L 136 70" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export function SvgOptimizerView({
  initialFiles,
  onClearInitialFiles,
}: PluginComponentProps) {
  const [fileName, setFileName] = useState('sample-badge.svg');
  const [rawSvg, setRawSvg] = useState(SAMPLE_SVG);
  const [removeComments, setRemoveComments] = useState(true);
  const [removeMetadata, setRemoveMetadata] = useState(true);
  const [minifyWhitespace, setMinifyWhitespace] = useState(true);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const svgFile = initialFiles?.find((f) =>
      f.name.toLowerCase().endsWith('.svg')
    );
    if (svgFile) {
      setFileName(svgFile.name);
      void svgFile.text().then((txt) => {
        setRawSvg(txt);
        onClearInitialFiles?.();
      });
    }
  }, [initialFiles, onClearInitialFiles]);

  const optimized = optimizeSvgMarkup(rawSvg, {
    removeComments,
    removeMetadata,
    minifyWhitespace,
  });

  const rawBytes = new TextEncoder().encode(rawSvg).byteLength;
  const optBytes = new TextEncoder().encode(optimized).byteLength;
  const savedPct = calcSavingsPercent(rawBytes, optBytes);
  const previewSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(optimized)}`;

  const handleLoadFile = async (file: File) => {
    setFileName(file.name);
    setRawSvg(await file.text());
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200"
          >
            <UploadCloud className="h-3.5 w-3.5 text-sky-300" />
            Load .svg File
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".svg,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleLoadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              setFileName('sample-badge.svg');
              setRawSvg(SAMPLE_SVG);
            }}
            className="glass-btn-secondary rounded-xl px-3 py-2 text-xs text-slate-300"
          >
            Load Sample
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-slate-300">
            {formatBytes(rawBytes)} &rarr; {formatBytes(optBytes)}
          </span>
          <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-200">
            {savedPct >= 0 ? `-${savedPct}% smaller` : `+${Math.abs(savedPct)}%`}
          </span>
        </div>
      </div>

      {/* Options */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-xs text-slate-300">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={removeComments}
            onChange={(e) => setRemoveComments(e.target.checked)}
            className="accent-sky-400"
          />
          Strip XML &amp; Comments
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={removeMetadata}
            onChange={(e) => setRemoveMetadata(e.target.checked)}
            className="accent-sky-400"
          />
          Strip Editor Metadata
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={minifyWhitespace}
            onChange={(e) => setMinifyWhitespace(e.target.checked)}
            className="accent-sky-400"
          />
          Minify Whitespace
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Live Preview */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">
            Live SVG Preview ({fileName})
          </div>
          <div className="checkerboard-bg flex h-64 items-center justify-center rounded-xl border border-white/12 p-4">
            {optimized.includes('<svg') ? (
              <img
                src={previewSrc}
                alt="Optimized SVG preview"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-xs text-slate-500">
                Paste or drop valid SVG markup
              </span>
            )}
          </div>
        </div>

        {/* Raw Input */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">
            Source SVG Markup
          </div>
          <textarea
            value={rawSvg}
            onChange={(e) => setRawSvg(e.target.value)}
            className="glass-input h-64 w-full resize-none rounded-xl p-3 font-mono text-[11px] leading-relaxed"
          />
        </div>
      </div>

      {/* Optimized Output */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <FileCode2 className="h-3.5 w-3.5 text-emerald-300" />
            Optimized SVG Output
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const ok = await copyToClipboard(optimized);
                if (ok) {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1600);
                }
              }}
              className="glass-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-200"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy SVG
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  new Blob([optimized], { type: 'image/svg+xml' }),
                  `${stripExtension(fileName)}-min.svg`
                )
              }
              className="glass-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Download .svg
            </button>
          </div>
        </div>
        <textarea
          readOnly
          value={optimized}
          className="glass-input h-28 w-full resize-none rounded-xl p-3 font-mono text-[11px] text-emerald-200"
        />
      </div>
    </div>
  );
}

async function computeDigestHex(
  algo: 'SHA-1' | 'SHA-256' | 'SHA-512',
  buffer: ArrayBuffer
): Promise<string> {
  const hash = await crypto.subtle.digest(algo, buffer);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function FileHashBase64View({
  initialFiles,
  onClearInitialFiles,
}: PluginComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [hashes, setHashes] = useState<{
    sha256: string;
    sha1: string;
    sha512: string;
  } | null>(null);
  const [dataUri, setDataUri] = useState<string>('');
  const [verifyInput, setVerifyInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const inspectFile = async (f: File) => {
    setFile(f);
    const buffer = await f.arrayBuffer();
    const [sha256, sha1, sha512] = await Promise.all([
      computeDigestHex('SHA-256', buffer),
      computeDigestHex('SHA-1', buffer),
      computeDigestHex('SHA-512', buffer),
    ]);
    setHashes({ sha256, sha1, sha512 });

    // Encode Base64 Data URI (cap inline preview at 8MB to keep UI snappy)
    if (f.size <= 8 * 1024 * 1024) {
      const b64 = arrayBufferToBase64(buffer);
      setDataUri(`data:${f.type || 'application/octet-stream'};base64,${b64}`);
    } else {
      setDataUri(
        '[File exceeds 8 MB — Base64 Data URI omitted to keep browser responsive. Cryptographic hashes above were computed on the full file.]'
      );
    }
  };

  useEffect(() => {
    if (initialFiles && initialFiles.length > 0) {
      void inspectFile(initialFiles[0]).then(() => onClearInitialFiles?.());
    }
  }, [initialFiles, onClearInitialFiles]);

  const copyText = async (key: string, val: string) => {
    const ok = await copyToClipboard(val);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const normalizedVerify = verifyInput.trim().toLowerCase();
  const verifyMatch =
    hashes && normalizedVerify.length > 0
      ? normalizedVerify === hashes.sha256 ||
        normalizedVerify === hashes.sha1 ||
        normalizedVerify === hashes.sha512
      : null;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files[0];
          if (f) void inspectFile(f);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`cursor-pointer rounded-xl border border-dashed p-6 text-center transition-all ${
          dragging
            ? 'border-emerald-400 bg-emerald-500/15'
            : 'border-white/20 bg-white/[0.02] hover:border-white/35'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void inspectFile(f);
            e.target.value = '';
          }}
        />
        <ShieldCheck className="mx-auto h-8 w-8 text-emerald-300" />
        <p className="mt-2 text-sm font-medium text-white">
          {file
            ? `${file.name} (${formatBytes(file.size)})`
            : 'Drop any file to compute Web Crypto checksums & Base64 Data URI'}
        </p>
        <p className="mt-0.5 text-xs text-slate-400">
          <span
            className="underline decoration-dotted underline-offset-2"
            title="SHA-256 is a unique digital fingerprint for a file. If even one character changes, the fingerprint changes completely."
          >
            SHA-256 &amp; SHA-512 digital fingerprints
          </span>{' '}
          computed locally via <code>crypto.subtle.digest</code> &middot; Zero
          bytes leave your device
        </p>
      </div>

      {hashes && (
        <div className="space-y-3">
          {(
            [
              ['SHA-256', hashes.sha256],
              ['SHA-1', hashes.sha1],
              ['SHA-512', hashes.sha512],
            ] as const
          ).map(([label, val]) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-black/30 p-3"
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  {label}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(label, val)}
                  className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[11px] text-slate-200 hover:bg-white/10"
                >
                  {copiedKey === label ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <div className="break-all font-mono text-xs text-slate-200">
                {val}
              </div>
            </div>
          ))}

          {/* Checksum Verifier */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Verify Expected Checksum (paste SHA-256 / SHA-1 / SHA-512)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={verifyInput}
                onChange={(e) => setVerifyInput(e.target.value)}
                placeholder="Paste expected hex hash to compare..."
                className="glass-input flex-1 rounded-lg px-3 py-1.5 font-mono text-xs"
              />
              {verifyMatch === true && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Match
                </span>
              )}
              {verifyMatch === false && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-200">
                  <XCircle className="h-3.5 w-3.5" />
                  Mismatch
                </span>
              )}
            </div>
          </div>

          {/* Base64 Data URI */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Base64 Data URI ({dataUri.length.toLocaleString()} chars)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText('b64', dataUri)}
                  className="glass-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-200"
                >
                  {copiedKey === 'b64' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Base64
                    </>
                  )}
                </button>
                {file && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        new Blob([dataUri], { type: 'text/plain;charset=utf-8' }),
                        `${stripExtension(file.name)}-base64.txt`
                      )
                    }
                    className="glass-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .txt
                  </button>
                )}
              </div>
            </div>
            <textarea
              readOnly
              value={dataUri}
              className="glass-input h-28 w-full resize-none rounded-xl p-3 font-mono text-[11px] text-sky-200"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function OfflineQrGeneratorView() {
  const [text, setText] = useState('https://localforge.dev');
  const [fgColor, setFgColor] = useState('#0f172a');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [pngSize, setPngSize] = useState(512);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  let qr: QrMatrix | null = null;
  let qrError: string | null = null;
  try {
    qr = generateQrMatrix(text || ' ');
  } catch (err) {
    qrError = err instanceof Error ? err.message : 'Unable to generate QR.';
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !qr) return;
    const quiet = 4;
    const total = qr.size + quiet * 2;
    canvas.width = pngSize;
    canvas.height = pngSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, pngSize, pngSize);

    const cell = pngSize / total;
    ctx.fillStyle = fgColor;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect(
            Math.floor((c + quiet) * cell),
            Math.floor((r + quiet) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  }, [qr, fgColor, bgColor, pngSize]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) triggerDownload(blob, 'localforge-qr.png');
    }, 'image/png');
  };

  const handleDownloadSvg = () => {
    if (!qr) return;
    const svg = qrMatrixToSvg(qr, fgColor, bgColor);
    triggerDownload(
      new Blob([svg], { type: 'image/svg+xml' }),
      'localforge-qr.svg'
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-300">
            Text, URL, or Wi-Fi Payload
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="Enter URL or text (up to ~210 UTF-8 bytes)..."
            className="glass-input w-full rounded-xl p-3 font-mono text-xs"
          />
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              {new TextEncoder().encode(text).byteLength} bytes &middot; ISO/IEC
              18004 EC-M
            </span>
            {qr && (
              <span className="text-sky-300">
                QR Version {qr.version} ({qr.size}&times;{qr.size} modules)
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-xs text-slate-300">
            <span className="block text-[11px] text-slate-400">Foreground</span>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="color"
                value={fgColor}
                onChange={(e) => setFgColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
              />
              <span className="font-mono text-[11px]">{fgColor}</span>
            </div>
          </label>

          <label className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-xs text-slate-300">
            <span className="block text-[11px] text-slate-400">Background</span>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
              />
              <span className="font-mono text-[11px]">{bgColor}</span>
            </div>
          </label>

          <label className="col-span-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-xs text-slate-300 sm:col-span-1">
            <span className="block text-[11px] text-slate-400">PNG Size</span>
            <select
              value={pngSize}
              onChange={(e) => setPngSize(Number(e.target.value))}
              className="glass-input mt-1.5 w-full rounded-lg px-2 py-1 text-xs"
            >
              <option value={256}>256 &times; 256</option>
              <option value={512}>512 &times; 512</option>
              <option value={1024}>1024 &times; 1024</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!qr}
            onClick={handleDownloadPng}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            disabled={!qr}
            onClick={handleDownloadSvg}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-slate-200 disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            Download SVG
          </button>
        </div>

        {qrError && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {qrError}
          </div>
        )}
      </div>

      <div className="flex flex-col items-center justify-center rounded-2xl border border-white/12 bg-black/30 p-6 lg:col-span-5">
        {qr ? (
          <canvas
            ref={canvasRef}
            className="h-56 w-56 rounded-xl shadow-2xl"
          />
        ) : (
          <div className="flex h-56 w-56 items-center justify-center rounded-xl border border-dashed border-white/15 text-xs text-slate-500">
            <QrCode className="h-8 w-8 opacity-40" />
          </div>
        )}
        <p className="mt-3 text-center text-[11px] text-slate-400">
          100% Pure TypeScript Reed-Solomon QR Encoder &middot; Scannable on any
          camera
        </p>
      </div>
    </div>
  );
}
