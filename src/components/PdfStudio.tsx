import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  EyeOff,
  FilePlus2,
  FileText,
  GripVertical,
  ImagePlus,
  Layers,
  Minimize2,
  RotateCw,
  Scissors,
  Sparkles,
  Stamp,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type {
  PdfFileItem,
  PdfPageState,
  PdfResult,
  PdfTool,
  RedactionRect,
  WatermarkOptions,
} from '../types/studio';
import {
  calcSavingsPercent,
  formatBytes,
  isImageFile,
  isPdfFile,
  triggerDownload,
  uid,
} from '../utils/format';
import {
  compressPdf,
  imagesToPdf,
  inspectPdfFile,
  mergePdfs,
  organizePdf,
  redactPdfPages,
  renderPdfPageDataUrl,
  renderPdfThumbnails,
  splitPdf,
  watermarkPdf,
} from '../utils/pdfEngine';

interface PdfStudioProps {
  pdfFiles: PdfFileItem[];
  setPdfFiles: React.Dispatch<React.SetStateAction<PdfFileItem[]>>;
  imgToPdfFiles: File[];
  setImgToPdfFiles: React.Dispatch<React.SetStateAction<File[]>>;
  initialTool?: PdfTool;
}

const TOOLS: { id: PdfTool; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'merge', label: 'Merge', icon: Layers },
  { id: 'split', label: 'Split / Extract', icon: Scissors },
  { id: 'organize', label: 'Rotate & Delete', icon: RotateCw },
  { id: 'watermark', label: 'Watermark / Stamp', icon: Stamp },
  { id: 'compress', label: 'Compress', icon: Minimize2 },
  { id: 'redact', label: 'Redact', icon: EyeOff },
  { id: 'images-to-pdf', label: 'Images → PDF', icon: ImagePlus },
];

export function PdfStudio({
  pdfFiles,
  setPdfFiles,
  imgToPdfFiles,
  setImgToPdfFiles,
  initialTool = 'merge',
}: PdfStudioProps) {
  const [activeTool, setActiveTool] = useState<PdfTool>(initialTool);
  const [selectedPdfId, setSelectedPdfId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PdfResult | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Split state
  const [splitRange, setSplitRange] = useState('1-2');

  // Organize (rotate/delete) state
  const [pages, setPages] = useState<PdfPageState[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);

  // Watermark state
  const [watermark, setWatermark] = useState<WatermarkOptions>({
    text: 'CONFIDENTIAL',
    opacity: 0.28,
    fontSize: 42,
    position: 'diagonal',
    color: 'slate',
  });

  // Compress state
  const [stripMetadata, setStripMetadata] = useState(true);

  // Redact state
  const [redactPageIdx, setRedactPageIdx] = useState<number>(0);
  const [redactRects, setRedactRects] = useState<RedactionRect[]>([]);
  const [flattenAllPages, setFlattenAllPages] = useState<boolean>(false);
  const [redactPageImg, setRedactPageImg] = useState<{
    img: HTMLImageElement;
    width: number;
    height: number;
  } | null>(null);
  const [loadingRedactPage, setLoadingRedactPage] = useState<boolean>(false);
  const [draftRect, setDraftRect] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const redactCanvasRef = useRef<HTMLCanvasElement>(null);

  // Images to PDF state
  const [imgPageSize, setImgPageSize] = useState<'fit' | 'a4' | 'letter'>('a4');
  const [imgMargin, setImgMargin] = useState<number>(24);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  // Keep selectedPdfId valid
  useEffect(() => {
    if (pdfFiles.length === 0) {
      setSelectedPdfId('');
      return;
    }
    if (!pdfFiles.some((f) => f.id === selectedPdfId)) {
      setSelectedPdfId(pdfFiles[0].id);
    }
  }, [pdfFiles, selectedPdfId]);

  const activePdf = pdfFiles.find((f) => f.id === selectedPdfId) ?? pdfFiles[0];

  // Auto-update split range & reset redactions when active PDF changes
  useEffect(() => {
    if (activePdf) {
      setSplitRange(activePdf.pageCount > 1 ? `1-${Math.min(3, activePdf.pageCount)}` : '1');
      setRedactPageIdx(0);
      setRedactRects([]);
      setDraftRect(null);
    }
  }, [activePdf?.id]);

  // Render active page image for interactive Redact canvas
  useEffect(() => {
    if (activeTool !== 'redact' || !activePdf) return;
    let cancelled = false;
    setLoadingRedactPage(true);
    setRedactPageImg(null);

    renderPdfPageDataUrl(activePdf.bytes, redactPageIdx, 1.5)
      .then(({ dataUrl, width, height }) => {
        if (cancelled) return;
        const img = new Image();
        img.onload = () => {
          if (!cancelled) {
            setRedactPageImg({ img, width, height });
            setLoadingRedactPage(false);
          }
        };
        img.src = dataUrl;
      })
      .catch(() => {
        if (!cancelled) setLoadingRedactPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTool, activePdf?.id, redactPageIdx]);

  // Paint PDF page + saved redaction rects + active draft rect onto <canvas>
  useEffect(() => {
    const canvas = redactCanvasRef.current;
    if (!canvas || !redactPageImg) return;
    canvas.width = redactPageImg.width;
    canvas.height = redactPageImg.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(redactPageImg.img, 0, 0, canvas.width, canvas.height);

    // Draw saved redaction rectangles for this page
    const pageRects = redactRects.filter((r) => r.pageIndex === redactPageIdx);
    ctx.fillStyle = '#000000';
    for (const r of pageRects) {
      ctx.fillRect(
        r.x * canvas.width,
        r.y * canvas.height,
        r.width * canvas.width,
        r.height * canvas.height
      );
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        r.x * canvas.width,
        r.y * canvas.height,
        r.width * canvas.width,
        r.height * canvas.height
      );
    }

    // Draw active drag preview
    if (draftRect) {
      const rx = Math.min(draftRect.startX, draftRect.currX) * canvas.width;
      const ry = Math.min(draftRect.startY, draftRect.currY) * canvas.height;
      const rw = Math.abs(draftRect.currX - draftRect.startX) * canvas.width;
      const rh = Math.abs(draftRect.currY - draftRect.startY) * canvas.height;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
    }
  }, [redactPageImg, redactRects, redactPageIdx, draftRect]);

  // Build page states & render thumbnails when in organize tool
  useEffect(() => {
    if (activeTool !== 'organize' || !activePdf) return;
    let cancelled = false;

    const basePages: PdfPageState[] = Array.from(
      { length: activePdf.pageCount },
      (_, i) => ({
        pageIndex: i,
        rotation: 0,
        deleted: false,
      })
    );
    setPages(basePages);
    setLoadingThumbs(true);

    renderPdfThumbnails(activePdf.bytes, 24).then((thumbs) => {
      if (cancelled) return;
      setPages((prev) =>
        prev.map((p, idx) => ({
          ...p,
          thumbnailUrl: thumbs[idx],
        }))
      );
      setLoadingThumbs(false);
    });

    return () => {
      cancelled = true;
    };
  }, [activeTool, activePdf?.id]);

  const handleAddFiles = async (incoming: File[]) => {
    setError(null);
    const pdfs = incoming.filter(isPdfFile);
    const imgs = incoming.filter(isImageFile);

    if (imgs.length > 0 && activeTool === 'images-to-pdf') {
      setImgToPdfFiles((prev) => [...prev, ...imgs]);
    } else if (imgs.length > 0 && pdfs.length === 0) {
      setImgToPdfFiles((prev) => [...prev, ...imgs]);
      setActiveTool('images-to-pdf');
    }

    if (pdfs.length > 0) {
      setBusy(true);
      try {
        const parsed = await Promise.all(pdfs.map(inspectPdfFile));
        setPdfFiles((prev) => [...prev, ...parsed]);
        if (parsed.length === 1 && pdfFiles.length === 0 && activeTool === 'merge') {
          setSelectedPdfId(parsed[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load PDF file.');
      } finally {
        setBusy(false);
      }
    }
  };

  const movePdf = (index: number, delta: -1 | 1) => {
    const next = index + delta;
    if (next < 0 || next >= pdfFiles.length) return;
    setPdfFiles((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const removePdf = (id: string) => {
    setPdfFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const moveImg = (index: number, delta: -1 | 1) => {
    const next = index + delta;
    if (next < 0 || next >= imgToPdfFiles.length) return;
    setImgToPdfFiles((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const removeImg = (index: number) => {
    setImgToPdfFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const rotatePage = (idx: number, step: 90 | 180 | 270 = 90) => {
    setPages((prev) =>
      prev.map((p, i) =>
        i === idx
          ? { ...p, rotation: (((p.rotation + step) % 360) as 0 | 90 | 180 | 270) }
          : p
      )
    );
  };

  const rotateAllPages = (step: 90 | 180 | 270) => {
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        rotation: (((p.rotation + step) % 360) as 0 | 90 | 180 | 270),
      }))
    );
  };

  const toggleDeletePage = (idx: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, deleted: !p.deleted } : p))
    );
  };

  const getCanvasNormalizedPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const canvas = redactCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handleRedactPointerDown = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const pt = getCanvasNormalizedPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraftRect({
      startX: pt.x,
      startY: pt.y,
      currX: pt.x,
      currY: pt.y,
    });
  };

  const handleRedactPointerMove = (
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!draftRect) return;
    const pt = getCanvasNormalizedPoint(e);
    if (!pt) return;
    setDraftRect((prev) =>
      prev ? { ...prev, currX: pt.x, currY: pt.y } : null
    );
  };

  const handleRedactPointerUp = () => {
    if (!draftRect) return;
    const x = Math.min(draftRect.startX, draftRect.currX);
    const y = Math.min(draftRect.startY, draftRect.currY);
    const width = Math.abs(draftRect.currX - draftRect.startX);
    const height = Math.abs(draftRect.currY - draftRect.startY);
    setDraftRect(null);

    if (width >= 0.008 && height >= 0.008) {
      setRedactRects((prev) => [
        ...prev,
        {
          id: uid(),
          pageIndex: redactPageIdx,
          x,
          y,
          width,
          height,
        },
      ]);
    }
  };

  const undoLastRedactionOnPage = () => {
    setRedactRects((prev) => {
      const idx = [...prev]
        .reverse()
        .findIndex((r) => r.pageIndex === redactPageIdx);
      if (idx === -1) return prev;
      const realIdx = prev.length - 1 - idx;
      return prev.filter((_, i) => i !== realIdx);
    });
  };

  const clearRedactionsOnPage = () => {
    setRedactRects((prev) => prev.filter((r) => r.pageIndex !== redactPageIdx));
  };

  const runAction = async () => {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      let res: PdfResult;
      if (activeTool === 'merge') {
        res = await mergePdfs(pdfFiles);
      } else if (activeTool === 'split') {
        if (!activePdf) throw new Error('Add a PDF file first.');
        res = await splitPdf(activePdf, splitRange);
      } else if (activeTool === 'organize') {
        if (!activePdf) throw new Error('Add a PDF file first.');
        res = await organizePdf(activePdf, pages);
      } else if (activeTool === 'watermark') {
        if (!activePdf) throw new Error('Add a PDF file first.');
        res = await watermarkPdf(activePdf, watermark);
      } else if (activeTool === 'compress') {
        if (!activePdf) throw new Error('Add a PDF file first.');
        res = await compressPdf(activePdf, stripMetadata);
      } else if (activeTool === 'redact') {
        if (!activePdf) throw new Error('Add a PDF file first.');
        res = await redactPdfPages(activePdf, redactRects, flattenAllPages);
      } else {
        res = await imagesToPdf(imgToPdfFiles, imgPageSize, imgMargin);
      }
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const downloadResult = () => {
    if (!result) return;
    const blob = new Blob([result.bytes.slice()], { type: 'application/pdf' });
    triggerDownload(blob, result.fileName);
  };

  const savings = result
    ? calcSavingsPercent(result.originalSize, result.outputSize)
    : 0;

  return (
    <section
      className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) void handleAddFiles(files);
      }}
    >
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) void handleAddFiles(files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={imgInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) setImgToPdfFiles((prev) => [...prev, ...files]);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Tool Tabs */}
      <div className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                title={
                  tool.id === 'redact'
                    ? 'Pixel-Level Redaction permanently blacks out sensitive info so nobody can copy or uncover hidden text'
                    : undefined
                }
                onClick={() => {
                  setActiveTool(tool.id);
                  setError(null);
                  setResult(null);
                }}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-sky-500/30 to-indigo-500/30 text-white border border-sky-400/35 shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-sky-300" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            activeTool === 'images-to-pdf'
              ? imgInputRef.current?.click()
              : fileInputRef.current?.click()
          }
          className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-sky-200"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>
            {activeTool === 'images-to-pdf' ? 'Add Images' : 'Add PDFs'}
          </span>
        </button>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left / Main Stage */}
        <div className="lg:col-span-8">
          <div className="glass-panel rounded-3xl p-5 sm:p-6">
            {/* IMAGES TO PDF STAGE */}
            {activeTool === 'images-to-pdf' ? (
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Images to PDF Queue ({imgToPdfFiles.length})
                    </h2>
                    <p className="text-xs text-slate-400">
                      Combine PNG, JPEG, or WebP images into a single PDF.
                    </p>
                  </div>
                  {imgToPdfFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setImgToPdfFiles([])}
                      className="text-xs text-slate-400 hover:text-rose-300"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {imgToPdfFiles.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => imgInputRef.current?.click()}
                    className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] py-14 text-center transition hover:border-sky-400/50 hover:bg-sky-500/[0.05]"
                  >
                    <ImagePlus className="h-9 w-9 text-sky-300/80" />
                    <p className="mt-3 text-sm font-medium text-white">
                      Drop images here or click to browse
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Supports PNG, JPG, WebP &mdash; ordered top to bottom
                    </p>
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    {imgToPdfFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="glass-card flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-xs font-semibold text-sky-300">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {file.name}
                            </p>
                            <p className="text-xs text-slate-400">
                              {formatBytes(file.size)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveImg(idx, -1)}
                            disabled={idx === 0}
                            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveImg(idx, 1)}
                            disabled={idx === imgToPdfFiles.length - 1}
                            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeImg(idx)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                            title="Remove"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : pdfFiles.length === 0 ? (
              /* EMPTY PDF STAGE */
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] py-16 text-center transition hover:border-sky-400/50 hover:bg-sky-500/[0.05]"
              >
                <FileText className="h-10 w-10 text-sky-300/80" />
                <p className="mt-3 text-sm font-medium text-white">
                  Drop PDF files here or click to select
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  100% processed locally in browser memory
                </p>
              </button>
            ) : activeTool === 'merge' ? (
              /* MERGE QUEUE */
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Merge Queue ({pdfFiles.length} PDF
                      {pdfFiles.length === 1 ? '' : 's'})
                    </h2>
                    <p className="text-xs text-slate-400">
                      Drag rows or use arrows to set the final page order.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdfFiles([])}
                    className="text-xs text-slate-400 hover:text-rose-300"
                  >
                    Clear all
                  </button>
                </div>

                <div className="space-y-2.5">
                  {pdfFiles.map((item, idx) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex === null || dragIndex === idx) return;
                        setPdfFiles((prev) => {
                          const copy = [...prev];
                          const [moved] = copy.splice(dragIndex, 1);
                          copy.splice(idx, 0, moved);
                          return copy;
                        });
                        setDragIndex(null);
                      }}
                      className="glass-card flex cursor-grab items-center justify-between gap-3 rounded-xl px-3.5 py-3 active:cursor-grabbing"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <GripVertical className="h-4 w-4 shrink-0 text-slate-500" />
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-xs font-semibold text-sky-300">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-white">
                            {item.name}
                          </p>
                          <p className="text-xs text-slate-400">
                            {item.pageCount} page
                            {item.pageCount === 1 ? '' : 's'} &middot;{' '}
                            {formatBytes(item.size)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => movePdf(idx, -1)}
                          disabled={idx === 0}
                          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                          title="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePdf(idx, 1)}
                          disabled={idx === pdfFiles.length - 1}
                          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-30"
                          title="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePdf(item.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                          title="Remove"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeTool === 'organize' && activePdf ? (
              /* ROTATE & DELETE VISUAL PAGE GRID */
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Page Organizer &mdash; {activePdf.name}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Rotate individual pages (90&deg;/180&deg;/270&deg;) or mark
                      pages for deletion.
                      {loadingThumbs ? ' Rendering previews…' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => rotateAllPages(90)}
                      className="glass-btn-secondary rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      Rotate All +90&deg;
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateAllPages(180)}
                      className="glass-btn-secondary rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      180&deg;
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.map((p) => ({ ...p, rotation: 0, deleted: false }))
                        )
                      }
                      className="glass-btn-secondary rounded-lg px-2.5 py-1.5 text-xs text-slate-300"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {pages.map((p, idx) => (
                    <div
                      key={p.pageIndex}
                      className={`glass-card flex flex-col items-center rounded-xl p-2.5 ${
                        p.deleted ? 'opacity-45 ring-1 ring-rose-400/50' : ''
                      }`}
                    >
                      <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg bg-slate-900/70 border border-white/10">
                        {p.thumbnailUrl ? (
                          <img
                            src={p.thumbnailUrl}
                            alt={`Page ${idx + 1}`}
                            style={{ transform: `rotate(${p.rotation}deg)` }}
                            className="max-h-full max-w-full object-contain transition-transform duration-200"
                          />
                        ) : (
                          <div
                            style={{ transform: `rotate(${p.rotation}deg)` }}
                            className="flex flex-col items-center text-slate-400 transition-transform duration-200"
                          >
                            <FileText className="h-7 w-7 text-sky-400/60" />
                            <span className="mt-1 text-[11px]">
                              Page {idx + 1}
                            </span>
                          </div>
                        )}
                        {p.rotation !== 0 && (
                          <span className="absolute right-1.5 top-1.5 rounded bg-sky-500/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {p.rotation}&deg;
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex w-full items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-300">
                          P.{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => rotatePage(idx, 90)}
                            className="rounded-md bg-white/[0.07] p-1 text-sky-300 hover:bg-sky-500/25"
                            title="Rotate +90°"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDeletePage(idx)}
                            className={`rounded-md p-1 ${
                              p.deleted
                                ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                                : 'bg-white/[0.07] text-rose-300 hover:bg-rose-500/25'
                            }`}
                            title={p.deleted ? 'Restore page' : 'Delete page'}
                          >
                            {p.deleted ? (
                              <Undo2 className="h-3.5 w-3.5" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeTool === 'redact' && activePdf ? (
              /* TRUE PIXEL-LEVEL REDACTION CANVAS STAGE */
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Pixel-Level Redaction &mdash; {activePdf.name}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Click and drag on the page to draw solid black redaction
                      boxes. Export rasterizes pages so underlying text is
                      permanently destroyed.
                    </p>
                  </div>

                  {/* Page Navigator */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={redactPageIdx <= 0}
                      onClick={() => setRedactPageIdx((p) => Math.max(0, p - 1))}
                      className="glass-btn-secondary rounded-lg p-1.5 text-slate-200 disabled:opacity-35"
                      title="Previous page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-xs font-medium text-slate-200">
                      Page {redactPageIdx + 1} / {activePdf.pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={redactPageIdx >= activePdf.pageCount - 1}
                      onClick={() =>
                        setRedactPageIdx((p) =>
                          Math.min(activePdf.pageCount - 1, p + 1)
                        )
                      }
                      className="glass-btn-secondary rounded-lg p-1.5 text-slate-200 disabled:opacity-35"
                      title="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Interactive Redaction Canvas */}
                <div className="relative flex min-h-[380px] items-center justify-center overflow-auto rounded-2xl border border-white/12 bg-slate-950/75 p-3">
                  {loadingRedactPage ? (
                    <p className="text-xs text-slate-400">
                      Rendering page {redactPageIdx + 1} locally…
                    </p>
                  ) : (
                    <canvas
                      ref={redactCanvasRef}
                      onPointerDown={handleRedactPointerDown}
                      onPointerMove={handleRedactPointerMove}
                      onPointerUp={handleRedactPointerUp}
                      onPointerCancel={handleRedactPointerUp}
                      className="max-h-[560px] max-w-full cursor-crosshair touch-none rounded-lg shadow-2xl"
                    />
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">
                    Boxes on Page {redactPageIdx + 1}:{' '}
                    <strong className="text-rose-300">
                      {
                        redactRects.filter((r) => r.pageIndex === redactPageIdx)
                          .length
                      }
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={undoLastRedactionOnPage}
                      disabled={
                        !redactRects.some((r) => r.pageIndex === redactPageIdx)
                      }
                      className="glass-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 disabled:opacity-35"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>Undo Box</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearRedactionsOnPage}
                      disabled={
                        !redactRects.some((r) => r.pageIndex === redactPageIdx)
                      }
                      className="glass-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-rose-200 disabled:opacity-35"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      <span>Clear Page</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* SINGLE-PDF ACTIVE FILE SELECTOR FOR SPLIT / WATERMARK / COMPRESS */
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Selected Document
                    </h2>
                    <p className="text-xs text-slate-400">
                      Choose which loaded PDF to process.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {pdfFiles.map((item) => {
                    const selected = item.id === activePdf?.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedPdfId(item.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                          selected
                            ? 'border-sky-400/50 bg-sky-500/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <FileText className="h-5 w-5 shrink-0 text-sky-300" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {item.name}
                            </p>
                            <p className="text-xs text-slate-400">
                              {item.pageCount} page
                              {item.pageCount === 1 ? '' : 's'} &middot;{' '}
                              {formatBytes(item.size)}
                            </p>
                          </div>
                        </div>
                        {selected && (
                          <span className="rounded-full bg-sky-400/20 px-2.5 py-0.5 text-[11px] font-medium text-sky-200">
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Control Panel */}
        <div className="lg:col-span-4">
          <div className="glass-panel sticky top-24 rounded-3xl p-5 sm:p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-sky-300">
              {TOOLS.find((t) => t.id === activeTool)?.label} Settings
            </h3>

            {/* Tool-specific controls */}
            <div className="mt-4 space-y-4">
              {activeTool === 'merge' && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-300">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Queued Files</span>
                    <span className="font-medium text-white">
                      {pdfFiles.length}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Total Pages</span>
                    <span className="font-medium text-white">
                      {pdfFiles.reduce((acc, f) => acc + f.pageCount, 0)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Combined Input</span>
                    <span className="font-medium text-white">
                      {formatBytes(pdfFiles.reduce((acc, f) => acc + f.size, 0))}
                    </span>
                  </div>
                </div>
              )}

              {activeTool === 'split' && (
                <div className="space-y-3">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-300">
                      Page Range (e.g. <code className="text-sky-300">1-3, 5</code>)
                    </span>
                    <input
                      type="text"
                      value={splitRange}
                      onChange={(e) => setSplitRange(e.target.value)}
                      placeholder="1-3, 5"
                      className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  {activePdf && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSplitRange(
                            `1-${Math.max(1, Math.ceil(activePdf.pageCount / 2))}`
                          )
                        }
                        className="glass-btn-secondary rounded-lg px-2.5 py-1 text-[11px] text-slate-300"
                      >
                        First Half
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const odds = Array.from(
                            { length: activePdf.pageCount },
                            (_, i) => i + 1
                          ).filter((n) => n % 2 === 1);
                          setSplitRange(odds.join(', '));
                        }}
                        className="glass-btn-secondary rounded-lg px-2.5 py-1 text-[11px] text-slate-300"
                      >
                        Odd Pages
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitRange(`${activePdf.pageCount}`)}
                        className="glass-btn-secondary rounded-lg px-2.5 py-1 text-[11px] text-slate-300"
                      >
                        Last Page
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTool === 'organize' && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-300">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Kept Pages</span>
                    <span className="font-medium text-emerald-300">
                      {pages.filter((p) => !p.deleted).length}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Marked Deleted</span>
                    <span className="font-medium text-rose-300">
                      {pages.filter((p) => p.deleted).length}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Rotated</span>
                    <span className="font-medium text-sky-300">
                      {pages.filter((p) => !p.deleted && p.rotation !== 0).length}
                    </span>
                  </div>
                </div>
              )}

              {activeTool === 'watermark' && (
                <div className="space-y-3.5">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-300">
                      Stamp / Signature Text
                    </span>
                    <input
                      type="text"
                      value={watermark.text}
                      onChange={(e) =>
                        setWatermark((w) => ({ ...w, text: e.target.value }))
                      }
                      placeholder="CONFIDENTIAL"
                      className="glass-input mt-1.5 w-full rounded-xl px-3.5 py-2 text-sm"
                    />
                  </label>

                  <div className="flex flex-wrap gap-1.5">
                    {['CONFIDENTIAL', 'DRAFT', 'APPROVED', 'Signed Locally'].map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setWatermark((w) => ({ ...w, text: preset }))
                          }
                          className="glass-btn-secondary rounded-lg px-2 py-1 text-[11px] text-slate-300"
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-300">
                      Position
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['diagonal', 'Diagonal'],
                          ['bottom-right', 'Signature (BR)'],
                          ['top-center', 'Header'],
                          ['bottom-center', 'Footer'],
                        ] as const
                      ).map(([pos, label]) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() =>
                            setWatermark((w) => ({
                              ...w,
                              position: pos,
                              fontSize: pos === 'diagonal' ? 42 : 14,
                              opacity: pos === 'diagonal' ? 0.28 : 0.75,
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
                            watermark.position === pos
                              ? 'border-sky-400/50 bg-sky-500/20 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>Font Size</span>
                      <span className="text-sky-300">{watermark.fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={72}
                      value={watermark.fontSize}
                      onChange={(e) =>
                        setWatermark((w) => ({
                          ...w,
                          fontSize: Number(e.target.value),
                        }))
                      }
                      className="glass-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>Opacity</span>
                      <span className="text-sky-300">
                        {Math.round(watermark.opacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(watermark.opacity * 100)}
                      onChange={(e) =>
                        setWatermark((w) => ({
                          ...w,
                          opacity: Number(e.target.value) / 100,
                        }))
                      }
                      className="glass-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-300">
                      Ink Color
                    </span>
                    <div className="mt-1.5 flex items-center gap-2">
                      {(
                        [
                          ['slate', 'bg-slate-400'],
                          ['cyan', 'bg-sky-400'],
                          ['rose', 'bg-rose-400'],
                          ['emerald', 'bg-emerald-400'],
                          ['dark', 'bg-slate-800'],
                        ] as const
                      ).map(([c, bg]) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setWatermark((w) => ({ ...w, color: c }))}
                          className={`h-6 w-6 rounded-full ${bg} border-2 transition ${
                            watermark.color === c
                              ? 'scale-110 border-white shadow-[0_0_10px_rgba(255,255,255,0.6)]'
                              : 'border-white/20'
                          }`}
                          title={c}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTool === 'compress' && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-slate-400">
                    Rebuilds the PDF structure using compressed object streams
                    and removes unreferenced objects for smaller, cleaner output.
                  </p>
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-200">
                    <span>Strip Author &amp; Creator Metadata</span>
                    <input
                      type="checkbox"
                      checked={stripMetadata}
                      onChange={(e) => setStripMetadata(e.target.checked)}
                      className="h-4 w-4 accent-sky-400"
                    />
                  </label>
                </div>
              )}

              {activeTool === 'redact' && (
                <div className="space-y-3.5">
                  <p className="text-xs leading-relaxed text-slate-400">
                    True pixel-level redaction: redacted pages are rasterized
                    into flat high-DPI bitmaps with solid black boxes burned in,
                    permanently destroying underlying text and vector data.
                  </p>

                  {pdfFiles.length > 1 && (
                    <label className="block">
                      <span className="text-xs font-medium text-slate-300">
                        Active PDF
                      </span>
                      <select
                        value={activePdf?.id ?? ''}
                        onChange={(e) => setSelectedPdfId(e.target.value)}
                        className="glass-input mt-1.5 w-full rounded-xl px-3 py-2 text-xs"
                      >
                        {pdfFiles.map((f) => (
                          <option key={f.id} value={f.id} className="bg-slate-900">
                            {f.name} ({f.pageCount}p)
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs text-slate-300">
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400">Total Redaction Boxes</span>
                      <span className="font-semibold text-rose-300">
                        {redactRects.length}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400">Pages Marked</span>
                      <span className="font-semibold text-white">
                        {new Set(redactRects.map((r) => r.pageIndex)).size}
                      </span>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-200">
                    <span>Flatten All Pages (Max Security)</span>
                    <input
                      type="checkbox"
                      checked={flattenAllPages}
                      onChange={(e) => setFlattenAllPages(e.target.checked)}
                      className="h-4 w-4 accent-rose-400"
                    />
                  </label>

                  {redactRects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRedactRects([])}
                      className="glass-btn-secondary w-full rounded-xl px-3 py-2 text-xs text-rose-300"
                    >
                      Clear All Redactions
                    </button>
                  )}
                </div>
              )}

              {activeTool === 'images-to-pdf' && (
                <div className="space-y-3.5">
                  <div>
                    <span className="text-xs font-medium text-slate-300">
                      Page Size
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['fit', 'Fit Image'],
                          ['a4', 'A4'],
                          ['letter', 'Letter'],
                        ] as const
                      ).map(([size, label]) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setImgPageSize(size)}
                          className={`rounded-lg border px-2 py-1.5 text-xs transition ${
                            imgPageSize === size
                              ? 'border-sky-400/50 bg-sky-500/20 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>Page Margin</span>
                      <span className="text-sky-300">{imgMargin} pt</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={64}
                      step={8}
                      value={imgMargin}
                      onChange={(e) => setImgMargin(Number(e.target.value))}
                      className="glass-slider mt-1.5 w-full"
                    />
                  </div>
                </div>
              )}

              {/* Primary Action Button */}
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction()}
                className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Processing Locally…'
                    : activeTool === 'merge'
                      ? 'Merge PDFs'
                      : activeTool === 'split'
                        ? 'Extract Pages'
                        : activeTool === 'organize'
                          ? 'Export Organized PDF'
                          : activeTool === 'watermark'
                            ? 'Apply Watermark'
                            : activeTool === 'compress'
                              ? 'Optimize PDF'
                              : activeTool === 'redact'
                                ? 'Export Permanently Redacted PDF'
                                : 'Build PDF from Images'}
                </span>
              </button>

              {error && (
                <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                  {error}
                </div>
              )}

              {/* Result Card with Size Comparison */}
              {result && (
                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.09] p-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-emerald-200">
                        Ready to Download
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        {result.summary}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-black/25 p-2.5 text-[11px]">
                    <div>
                      <span className="text-slate-400">Original</span>
                      <p className="font-semibold text-slate-200">
                        {formatBytes(result.originalSize)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Output</span>
                      <p className="font-semibold text-white">
                        {formatBytes(result.outputSize)}{' '}
                        <span
                          className={
                            savings >= 0 ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          ({savings >= 0 ? `-${savings}%` : `+${Math.abs(savings)}%`})
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={downloadResult}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/85 px-3.5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="truncate">Download {result.fileName}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
