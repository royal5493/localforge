import { useEffect, useRef, useState } from 'react';
import {
  BrainCircuit,
  Check,
  Copy,
  Crosshair,
  Download,
  Eraser,
  FileText,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  ScanText,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  loadImageToImageData,
  removeBackgroundLocal,
  runLocalOcr,
  type BgRemoveResult,
  type OcrProgress,
  type OcrResult,
} from '../utils/aiEngine';
import {
  copyToClipboard,
  formatBytes,
  stripExtension,
  triggerDownload,
} from '../utils/format';

type AiTab = 'ocr' | 'bg-remove';

export function AiStudio() {
  const [activeTab, setActiveTab] = useState<AiTab>('ocr');

  // --- OCR State ---
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState<string | null>(null);
  const [ocrLang, setOcrLang] = useState<string>('eng');
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OcrProgress | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [copiedOcr, setCopiedOcr] = useState(false);
  const [ocrDragging, setOcrDragging] = useState(false);
  const ocrInputRef = useRef<HTMLInputElement>(null);

  // --- Background Remover State ---
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [bgSource, setBgSource] = useState<{
    imageData: ImageData;
    width: number;
    height: number;
    previewUrl: string;
  } | null>(null);
  const [bgMode, setBgMode] = useState<'flood-fill' | 'global-color'>(
    'flood-fill'
  );
  const [tolerance, setTolerance] = useState(42);
  const [feather, setFeather] = useState(14);
  const [seedPoint, setSeedPoint] = useState<{ x: number; y: number } | null>(
    null
  );
  const [showOriginal, setShowOriginal] = useState(false);
  const [bgProcessing, setBgProcessing] = useState(false);
  const [bgResult, setBgResult] = useState<BgRemoveResult | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);
  const [bgDragging, setBgDragging] = useState(false);
  const bgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (ocrPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(ocrPreviewUrl);
    };
  }, [ocrPreviewUrl]);

  useEffect(() => {
    return () => {
      if (bgSource?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(bgSource.previewUrl);
      }
    };
  }, [bgSource]);

  // Re-run background removal automatically when sliders or seed change
  useEffect(() => {
    if (!bgSource) return;
    let cancelled = false;
    setBgProcessing(true);
    setBgError(null);

    const timer = window.setTimeout(() => {
      void removeBackgroundLocal(bgSource.imageData, {
        mode: bgMode,
        tolerance,
        feather,
        seedPoint,
      })
        .then((res) => {
          if (!cancelled) {
            setBgResult(res);
            setBgProcessing(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setBgError(
              err instanceof Error ? err.message : 'Background removal failed.'
            );
            setBgProcessing(false);
          }
        });
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bgSource, bgMode, tolerance, feather, seedPoint]);

  const handleSelectOcrFile = (file: File) => {
    if (ocrPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(ocrPreviewUrl);
    setOcrFile(file);
    setOcrResult(null);
    setOcrText('');
    setOcrError(null);
    setOcrProgress(null);
    if (file.type.startsWith('image/')) {
      setOcrPreviewUrl(URL.createObjectURL(file));
    } else {
      setOcrPreviewUrl(null);
    }
  };

  const handleRunOcr = async () => {
    if (!ocrFile) return;
    setOcrRunning(true);
    setOcrError(null);
    setOcrResult(null);
    try {
      const res = await runLocalOcr(ocrFile, ocrLang, (p) => setOcrProgress(p));
      setOcrResult(res);
      setOcrText(res.text);
      if (res.previewUrl) {
        setOcrPreviewUrl(res.previewUrl);
      }
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Local OCR failed.');
    } finally {
      setOcrRunning(false);
    }
  };

  const handleCopyOcr = async () => {
    if (!ocrText) return;
    const ok = await copyToClipboard(ocrText);
    if (ok) {
      setCopiedOcr(true);
      window.setTimeout(() => setCopiedOcr(false), 1800);
    } else {
      setOcrError('Clipboard access was denied by the browser.');
    }
  };

  const handleDownloadOcr = (ext: 'txt' | 'md') => {
    if (!ocrText || !ocrFile) return;
    const base = stripExtension(ocrFile.name);
    const content =
      ext === 'md'
        ? `# OCR Extract: ${ocrFile.name}\n\n${ocrText}\n`
        : ocrText;
    triggerDownload(
      new Blob([content], {
        type: ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
      }),
      `${base}-ocr.${ext}`
    );
  };

  const handleSelectBgFile = async (file: File) => {
    setBgError(null);
    setBgFile(file);
    setSeedPoint(null);
    setShowOriginal(false);
    try {
      const loaded = await loadImageToImageData(file);
      setBgSource(loaded);
    } catch (err) {
      setBgError(
        err instanceof Error ? err.message : 'Unable to load image.'
      );
    }
  };

  const handleImageClickPickSeed = (
    e: React.MouseEvent<HTMLImageElement>
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    setSeedPoint({ x, y });
  };

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/25 bg-fuchsia-500/10 px-3 py-1 text-[11px] font-medium text-fuchsia-200">
            <BrainCircuit className="h-3.5 w-3.5 text-fuchsia-300" />
            <span>Browser Local AI Studio &middot; Zero Cloud APIs</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
            On-Device OCR &amp; Smart Background Remover
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            <span
              className="underline decoration-dotted underline-offset-2"
              title="OCR (Optical Character Recognition) reads text inside images and scanned PDFs so you can copy and edit it."
            >
              Read text from photos &amp; scanned PDFs (OCR)
            </span>{' '}
            or cut out image backgrounds instantly on your computer &mdash; zero
            bytes uploaded.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-black/30 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('ocr')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all ${
              activeTab === 'ocr'
                ? 'border border-white/20 bg-gradient-to-r from-fuchsia-500/30 to-purple-500/30 text-white'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <ScanText className="h-4 w-4 text-fuchsia-300" />
            Local OCR (Tesseract WASM)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bg-remove')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all ${
              activeTab === 'bg-remove'
                ? 'border border-white/20 bg-gradient-to-r from-sky-500/30 to-cyan-500/30 text-white'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Eraser className="h-4 w-4 text-cyan-300" />
            Smart Background Remover
          </button>
        </div>
      </div>

      {/* TAB 1: LOCAL OCR */}
      {activeTab === 'ocr' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Drop + Controls + Preview */}
          <div className="space-y-4 lg:col-span-5">
            <div className="glass-panel rounded-2xl p-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setOcrDragging(true);
                }}
                onDragLeave={() => setOcrDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOcrDragging(false);
                  const f = e.dataTransfer.files[0];
                  if (f) handleSelectOcrFile(f);
                }}
                onClick={() => ocrInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    ocrInputRef.current?.click();
                  }
                }}
                className={`cursor-pointer rounded-xl border border-dashed p-6 text-center transition-all ${
                  ocrDragging
                    ? 'border-fuchsia-400 bg-fuchsia-500/15'
                    : 'border-white/20 bg-white/[0.02] hover:border-white/35'
                }`}
              >
                <input
                  ref={ocrInputRef}
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp,.pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectOcrFile(f);
                    e.target.value = '';
                  }}
                />
                <UploadCloud className="mx-auto h-8 w-8 text-fuchsia-300" />
                <p className="mt-2 text-sm font-medium text-white">
                  {ocrFile
                    ? ocrFile.name
                    : 'Drop PNG, JPG, WebP, or PDF for OCR'}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {ocrFile
                    ? `${formatBytes(ocrFile.size)} · Click to replace`
                    : 'PDFs are automatically rendered to high-DPI pages locally'}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Language:</span>
                  <select
                    value={ocrLang}
                    onChange={(e) => setOcrLang(e.target.value)}
                    disabled={ocrRunning}
                    className="glass-input rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <option value="eng">English (eng)</option>
                    <option value="spa">Spanish (spa)</option>
                    <option value="fra">French (fra)</option>
                    <option value="deu">German (deu)</option>
                  </select>
                </label>

                <button
                  type="button"
                  disabled={!ocrFile || ocrRunning}
                  onClick={() => void handleRunOcr()}
                  className="glass-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {ocrRunning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Scanning...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Extract Text Locally
                    </>
                  )}
                </button>
              </div>

              {ocrProgress && (
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span className="capitalize">
                      {ocrProgress.status}
                      {ocrProgress.totalPages && ocrProgress.totalPages > 1
                        ? ` (Page ${ocrProgress.page}/${ocrProgress.totalPages})`
                        : ''}
                    </span>
                    <span>{ocrProgress.progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-sky-400 transition-all duration-200"
                      style={{ width: `${ocrProgress.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {ocrError && (
                <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {ocrError}
                </div>
              )}

              {ocrPreviewUrl && (
                <div className="mt-4 overflow-hidden rounded-xl border border-white/12 bg-black/40 p-2">
                  <img
                    src={ocrPreviewUrl}
                    alt="OCR source preview"
                    className="mx-auto max-h-64 rounded-lg object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right: Extracted Text Output */}
          <div className="lg:col-span-7">
            <div className="glass-panel flex h-full flex-col rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Extracted Text
                  </h2>
                  {ocrResult ? (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                        Confidence: {ocrResult.confidence}%
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5">
                        {ocrResult.wordCount} words
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5">
                        {ocrResult.pageCount} page
                        {ocrResult.pageCount === 1 ? '' : 's'}
                      </span>
                      <span className="text-slate-400">
                        {(ocrResult.durationMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-400">
                      Run OCR on an image or scanned PDF to extract editable
                      text.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={() => void handleCopyOcr()}
                    className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40"
                  >
                    {copiedOcr ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={() => handleDownloadOcr('txt')}
                    className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40"
                  >
                    <FileText className="h-3.5 w-3.5 text-sky-300" />
                    .txt
                  </button>
                  <button
                    type="button"
                    disabled={!ocrText}
                    onClick={() => handleDownloadOcr('md')}
                    className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5 text-fuchsia-300" />
                    .md
                  </button>
                </div>
              </div>

              <textarea
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder="Extracted text will appear here. You can also edit it before copying or downloading..."
                className="glass-input mt-4 min-h-[340px] flex-1 resize-y rounded-xl p-4 font-mono text-xs leading-relaxed text-slate-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SMART BACKGROUND REMOVER */}
      {activeTab === 'bg-remove' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Controls */}
          <div className="space-y-4 lg:col-span-4">
            <div className="glass-panel rounded-2xl p-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setBgDragging(true);
                }}
                onDragLeave={() => setBgDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setBgDragging(false);
                  const f = e.dataTransfer.files[0];
                  if (f) void handleSelectBgFile(f);
                }}
                onClick={() => bgInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    bgInputRef.current?.click();
                  }
                }}
                className={`cursor-pointer rounded-xl border border-dashed p-5 text-center transition-all ${
                  bgDragging
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-white/20 bg-white/[0.02] hover:border-white/35'
                }`}
              >
                <input
                  ref={bgInputRef}
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSelectBgFile(f);
                    e.target.value = '';
                  }}
                />
                <ImageIcon className="mx-auto h-7 w-7 text-cyan-300" />
                <p className="mt-2 text-sm font-medium text-white">
                  {bgFile ? bgFile.name : 'Drop PNG, JPG, or WebP'}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Instant offline Canvas flood-fill &amp; edge feathering
                </p>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Removal Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBgMode('flood-fill')}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        bgMode === 'flood-fill'
                          ? 'border-cyan-400/50 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/[0.04] text-slate-300'
                      }`}
                    >
                      Corner Flood-Fill
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgMode('global-color')}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        bgMode === 'global-color'
                          ? 'border-cyan-400/50 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-white/[0.04] text-slate-300'
                      }`}
                    >
                      Global Color Key
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Color Tolerance</span>
                    <span className="font-mono text-cyan-200">{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={150}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="glass-slider w-full"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-300">
                    <span>Edge Feathering</span>
                    <span className="font-mono text-cyan-200">{feather}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={feather}
                    onChange={(e) => setFeather(Number(e.target.value))}
                    className="glass-slider w-full"
                  />
                </div>

                {bgResult && (
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-300">
                      <span
                        className="h-4 w-4 rounded border border-white/30"
                        style={{
                          backgroundColor: `rgb(${bgResult.sampledColor.join(',')})`,
                        }}
                      />
                      <span>
                        {seedPoint ? 'Picked Seed Color' : 'Auto Corner Color'}
                      </span>
                    </div>
                    {seedPoint && (
                      <button
                        type="button"
                        onClick={() => setSeedPoint(null)}
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Auto
                      </button>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-[11px] text-slate-400">
                  <Crosshair className="mb-1 inline h-3.5 w-3.5 text-cyan-300" />{' '}
                  <strong>Tip:</strong> Click anywhere on the preview image to
                  pick a custom background seed point.
                </div>

                <button
                  type="button"
                  disabled={!bgResult || !bgFile}
                  onClick={() => {
                    if (bgResult && bgFile) {
                      triggerDownload(
                        bgResult.blob,
                        `${stripExtension(bgFile.name)}-nobg.png`
                      );
                    }
                  }}
                  className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-45"
                >
                  <Download className="h-4 w-4" />
                  Download Transparent PNG
                </button>
              </div>

              {bgError && (
                <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {bgError}
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Checkerboard Preview */}
          <div className="lg:col-span-8">
            <div className="glass-panel flex h-full flex-col rounded-2xl p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Live Transparency Preview
                  </h2>
                  {bgProcessing && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                  )}
                  {bgResult && !bgProcessing && (
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-200">
                      {bgResult.removedPercent}% background removed &middot;{' '}
                      {bgResult.width}&times;{bgResult.height}
                    </span>
                  )}
                </div>

                {bgSource && (
                  <button
                    type="button"
                    onClick={() => setShowOriginal((v) => !v)}
                    className="glass-btn-secondary rounded-lg px-3 py-1.5 text-xs text-slate-200"
                  >
                    {showOriginal ? 'Show Transparent Cutout' : 'Show Original'}
                  </button>
                )}
              </div>

              <div className="checkerboard-bg flex min-h-[380px] flex-1 items-center justify-center overflow-hidden rounded-xl border border-white/15 p-4">
                {bgResult || bgSource ? (
                  <img
                    src={
                      showOriginal
                        ? bgSource?.previewUrl
                        : (bgResult?.dataUrl ?? bgSource?.previewUrl)
                    }
                    alt="Background removal preview"
                    onClick={handleImageClickPickSeed}
                    title="Click to pick background color seed"
                    className="max-h-[460px] max-w-full cursor-crosshair rounded-lg object-contain shadow-2xl"
                  />
                ) : (
                  <div className="text-center text-xs text-slate-400">
                    Drop an image on the left to preview instant local
                    background removal.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
