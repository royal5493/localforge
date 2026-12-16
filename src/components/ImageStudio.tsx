import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Link2Off,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import type {
  ImageItem,
  ImageOutputFormat,
  ImageTransformOptions,
} from '../types/studio';
import {
  calcSavingsPercent,
  extensionForMime,
  formatBytes,
  isImageFile,
  stripExtension,
  triggerDownload,
  uid,
} from '../utils/format';
import {
  buildBatchZip,
  loadImageMeta,
  processImageWithCanvas,
} from '../utils/imageEngine';

interface ImageStudioProps {
  images: ImageItem[];
  setImages: React.Dispatch<React.SetStateAction<ImageItem[]>>;
}

export function ImageStudio({ images, setImages }: ImageStudioProps) {
  const [options, setOptions] = useState<ImageTransformOptions>({
    format: 'image/webp',
    quality: 0.82,
    resizeEnabled: false,
    width: 1920,
    height: 1080,
    lockAspectRatio: true,
  });
  const [zipping, setZipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: File[]) => {
    setError(null);
    const valid = files.filter(isImageFile);
    if (valid.length === 0) {
      setError('No supported image files found. Drop PNG, JPEG, WebP, or GIF images.');
      return;
    }

    const newItems: ImageItem[] = [];
    const failedNames: string[] = [];
    for (const file of valid) {
      try {
        const meta = await loadImageMeta(file);
        newItems.push({
          id: uid(),
          file,
          name: file.name,
          originalSize: file.size,
          originalWidth: meta.width,
          originalHeight: meta.height,
          originalUrl: meta.url,
          processing: true,
        });
      } catch {
        failedNames.push(file.name);
      }
    }

    if (failedNames.length > 0) {
      setError(
        `Could not decode ${failedNames.length} file${failedNames.length === 1 ? '' : 's'} (empty or corrupted): ${failedNames.join(', ')}`
      );
    }

    if (newItems.length > 0) {
      setImages((prev) => [...prev, ...newItems]);
      // Seed resize dimensions from first added image if none were set yet
      if (images.length === 0) {
        setOptions((o) => ({
          ...o,
          width: newItems[0].originalWidth,
          height: newItems[0].originalHeight,
        }));
      }
    }
  };

  // Re-encode all images whenever options or image list changes
  const imageIdsKey = images.map((i) => i.id).join(',');

  useEffect(() => {
    if (images.length === 0) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        for (const item of images) {
          if (cancelled) return;
          try {
            const res = await processImageWithCanvas(
              item.originalUrl,
              item.originalWidth,
              item.originalHeight,
              options
            );
            if (cancelled) {
              URL.revokeObjectURL(res.url);
              return;
            }
            setImages((prev) => {
              if (!prev.some((img) => img.id === item.id)) {
                URL.revokeObjectURL(res.url);
                return prev;
              }
              return prev.map((img) => {
                if (img.id !== item.id) return img;
                if (img.processedUrl) URL.revokeObjectURL(img.processedUrl);
                return {
                  ...img,
                  processedBlob: res.blob,
                  processedUrl: res.url,
                  processedSize: res.blob.size,
                  outputWidth: res.width,
                  outputHeight: res.height,
                  processing: false,
                  error: undefined,
                };
              });
            });
          } catch (err) {
            if (cancelled) return;
            setImages((prev) =>
              prev.map((img) =>
                img.id === item.id
                  ? {
                      ...img,
                      processing: false,
                      error:
                        err instanceof Error ? err.message : 'Encode failed',
                    }
                  : img
              )
            );
          }
        }
      })();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    imageIdsKey,
    options.format,
    options.quality,
    options.resizeEnabled,
    options.width,
    options.height,
    options.lockAspectRatio,
  ]);

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.processedUrl) URL.revokeObjectURL(target.processedUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    images.forEach((img) => {
      URL.revokeObjectURL(img.originalUrl);
      if (img.processedUrl) URL.revokeObjectURL(img.processedUrl);
    });
    setImages([]);
  };

  const downloadSingle = (item: ImageItem) => {
    if (!item.processedBlob) return;
    const ext = extensionForMime(options.format);
    triggerDownload(
      item.processedBlob,
      `${stripExtension(item.name)}-localforge.${ext}`
    );
  };

  const downloadZip = async () => {
    if (images.length === 0) return;
    setZipping(true);
    try {
      const zipBlob = await buildBatchZip(images, options.format);
      triggerDownload(zipBlob, `localforge-images-${images.length}.zip`);
    } finally {
      setZipping(false);
    }
  };

  const totalOriginal = images.reduce((acc, i) => acc + i.originalSize, 0);
  const totalProcessed = images.reduce(
    (acc, i) => acc + (i.processedSize ?? i.originalSize),
    0
  );
  const totalSavings = calcSavingsPercent(totalOriginal, totalProcessed);

  const firstImage = images[0];
  const handleWidthChange = (nextW: number) => {
    setOptions((o) => {
      if (o.lockAspectRatio && firstImage && firstImage.originalWidth > 0) {
        const ratio = firstImage.originalWidth / firstImage.originalHeight;
        return { ...o, width: nextW, height: Math.max(1, Math.round(nextW / ratio)) };
      }
      return { ...o, width: nextW };
    });
  };

  const handleHeightChange = (nextH: number) => {
    setOptions((o) => {
      if (o.lockAspectRatio && firstImage && firstImage.originalHeight > 0) {
        const ratio = firstImage.originalWidth / firstImage.originalHeight;
        return { ...o, height: nextH, width: Math.max(1, Math.round(nextH * ratio)) };
      }
      return { ...o, height: nextH };
    });
  };

  return (
    <section
      className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) void addFiles(files);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) void addFiles(files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top Action Bar */}
      <div className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ImageIcon className="h-4 w-4 text-purple-300" />
            <span>Image Studio</span>
            <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-xs text-purple-200">
              {images.length} file{images.length === 1 ? '' : 's'}
            </span>
          </div>

          <span
            title="EXIF metadata is hidden info inside photos (GPS location, camera model, date taken). LocalForge automatically strips it for your privacy."
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            EXIF Metadata Auto-Stripped (GPS &amp; Camera Info Removed)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-purple-200"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Add Images</span>
          </button>

          {images.length > 0 && (
            <>
              <button
                type="button"
                disabled={zipping || images.some((i) => !i.processedBlob)}
                onClick={() => void downloadZip()}
                className="glass-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>{zipping ? 'Packing ZIP…' : 'Download All (.zip)'}</span>
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-400 hover:text-rose-300"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Image Gallery */}
        <div className="lg:col-span-8">
          <div className="glass-panel rounded-3xl p-5 sm:p-6">
            {images.length === 0 ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] py-16 text-center transition hover:border-purple-400/50 hover:bg-purple-500/[0.05]"
              >
                <ImagePlus className="h-10 w-10 text-purple-300/80" />
                <p className="mt-3 text-sm font-medium text-white">
                  Drop PNG, JPEG, or WebP images here
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Batch convert, resize, compress &amp; strip EXIF locally
                </p>
              </button>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {images.map((item) => {
                  const savings =
                    item.processedSize !== undefined
                      ? calcSavingsPercent(item.originalSize, item.processedSize)
                      : 0;
                  return (
                    <div
                      key={item.id}
                      className="glass-card flex flex-col overflow-hidden rounded-2xl"
                    >
                      <div className="relative flex h-44 w-full items-center justify-center overflow-hidden bg-black/40">
                        <img
                          src={item.processedUrl ?? item.originalUrl}
                          alt={item.name}
                          className="max-h-full max-w-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => removeImage(item.id)}
                          className="absolute right-2 top-2 rounded-lg bg-black/60 p-1.5 text-slate-300 backdrop-blur-md hover:bg-rose-500/80 hover:text-white"
                          title="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        {item.processedSize !== undefined && (
                          <span
                            className={`absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${
                              savings >= 0
                                ? 'bg-emerald-500/85 text-slate-950'
                                : 'bg-amber-500/85 text-slate-950'
                            }`}
                          >
                            {savings >= 0
                              ? `-${savings}% smaller`
                              : `+${Math.abs(savings)}%`}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-3.5">
                        <div>
                          <p className="truncate text-sm font-medium text-white">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {item.originalWidth}&times;{item.originalHeight}
                            {item.outputWidth &&
                            (item.outputWidth !== item.originalWidth ||
                              item.outputHeight !== item.originalHeight)
                              ? ` → ${item.outputWidth}×${item.outputHeight}`
                              : ''}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
                          <div className="text-slate-300">
                            <span className="text-slate-400">
                              {formatBytes(item.originalSize)}
                            </span>
                            <span className="mx-1.5 text-slate-500">&rarr;</span>
                            <span className="font-semibold text-white">
                              {item.processedSize !== undefined
                                ? formatBytes(item.processedSize)
                                : '…'}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={!item.processedBlob}
                            onClick={() => downloadSingle(item)}
                            className="glass-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-sky-200 disabled:opacity-40"
                          >
                            <Download className="h-3 w-3" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="lg:col-span-4">
          <div className="glass-panel sticky top-24 space-y-5 rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-purple-300">
              <Sliders className="h-4 w-4" />
              <span>Export Controls</span>
            </div>

            {/* Live Batch Savings Summary */}
            {images.length > 0 && (
              <div className="rounded-2xl border border-white/12 bg-black/25 p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Before &rarr; After</span>
                  <span
                    className={`font-semibold ${
                      totalSavings >= 0 ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {totalSavings >= 0
                      ? `${totalSavings}% saved`
                      : `+${Math.abs(totalSavings)}%`}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-xs text-slate-400">
                    {formatBytes(totalOriginal)}
                  </span>
                  <div className="text-right">
                    <span className="text-base font-bold text-white">
                      {formatBytes(totalProcessed)}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-400">
                      (
                      {totalOriginal - totalProcessed >= 0
                        ? `-${formatBytes(totalOriginal - totalProcessed)}`
                        : `+${formatBytes(totalProcessed - totalOriginal)}`}
                      )
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Format */}
            <div>
              <span className="text-xs font-medium text-slate-300">
                Output Format
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['image/webp', 'WebP'],
                    ['image/jpeg', 'JPEG'],
                    ['image/png', 'PNG'],
                  ] as [ImageOutputFormat, string][]
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setOptions((o) => ({ ...o, format: fmt }))}
                    className={`rounded-xl border py-2 text-xs font-medium transition ${
                      options.format === fmt
                        ? 'border-purple-400/50 bg-purple-500/25 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Slider */}
            <div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>Compression Quality</span>
                <span className="font-semibold text-purple-300">
                  {options.format === 'image/png'
                    ? 'Lossless'
                    : `${Math.round(options.quality * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                disabled={options.format === 'image/png'}
                value={Math.round(options.quality * 100)}
                onChange={(e) =>
                  setOptions((o) => ({
                    ...o,
                    quality: Number(e.target.value) / 100,
                  }))
                }
                className="glass-slider mt-2 w-full disabled:opacity-40"
              />
              {options.format === 'image/png' && (
                <p className="mt-1 text-[11px] text-slate-400">
                  PNG is lossless. Switch to WebP or JPEG for quality-based
                  compression.
                </p>
              )}
            </div>

            {/* Resize Controls */}
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
              <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-200">
                <span>Resize Dimensions</span>
                <input
                  type="checkbox"
                  checked={options.resizeEnabled}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, resizeEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-purple-400"
                />
              </label>

              {options.resizeEnabled && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] text-slate-400">Width (px)</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={options.width}
                        onChange={(e) =>
                          handleWidthChange(Math.max(1, Number(e.target.value)))
                        }
                        className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-400">Height (px)</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={options.height}
                        onChange={(e) =>
                          handleHeightChange(Math.max(1, Number(e.target.value)))
                        }
                        className="glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOptions((o) => ({
                          ...o,
                          lockAspectRatio: !o.lockAspectRatio,
                        }))
                      }
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                        options.lockAspectRatio
                          ? 'border-purple-400/40 bg-purple-500/20 text-purple-200'
                          : 'border-white/10 bg-white/[0.03] text-slate-400'
                      }`}
                    >
                      {options.lockAspectRatio ? (
                        <Link2 className="h-3 w-3" />
                      ) : (
                        <Link2Off className="h-3 w-3" />
                      )}
                      <span>
                        {options.lockAspectRatio
                          ? 'Aspect Ratio Locked'
                          : 'Free Resize'}
                      </span>
                    </button>

                    <div className="flex gap-1">
                      {[1920, 1280, 800].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleWidthChange(w)}
                          className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
                        >
                          {w}w
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
