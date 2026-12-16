import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Film,
  Images,
  Music,
  Play,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  UploadCloud,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import type { CapturedFrame, MediaFileItem } from '../types/studio';
import {
  calcSavingsPercent,
  formatBytes,
  formatDuration,
  isAudioFile,
  isMediaFile,
  isVideoFile,
  stripExtension,
  triggerDownload,
  uid,
} from '../utils/format';
import {
  captureThumbnailStrip,
  captureVideoElementFrame,
  extractAudioToWav,
  reencodeVideoClip,
  zipCapturedFrames,
} from '../utils/mediaEngine';

interface MediaStudioProps {
  mediaItem: MediaFileItem | null;
  setMediaItem: React.Dispatch<React.SetStateAction<MediaFileItem | null>>;
}

type MediaTool = 'audio' | 'frames' | 'compress';

export function MediaStudio({ mediaItem, setMediaItem }: MediaStudioProps) {
  const [activeTool, setActiveTool] = useState<MediaTool>('audio');
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(
    null
  );

  // Trim state
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(0);

  // Audio WAV state
  const [audioBusy, setAudioBusy] = useState(false);
  const [wavResult, setWavResult] = useState<{
    blob: Blob;
    fileName: string;
    sampleRate: number;
    channels: number;
    duration: number;
  } | null>(null);

  // Frame Capture state
  const [frameFormat, setFrameFormat] = useState<'png' | 'jpg'>('png');
  const [stripCount, setStripCount] = useState<number>(6);
  const [frames, setFrames] = useState<CapturedFrame[]>([]);
  const [frameBusy, setFrameBusy] = useState(false);
  const [frameProgress, setFrameProgress] = useState(0);

  // Video Re-encode / Compress state
  const [scale, setScale] = useState<number>(0.75);
  const [bitrateMbps, setBitrateMbps] = useState<number>(1.5);
  const [preferredFormat, setPreferredFormat] = useState<'webm' | 'mp4'>(
    'webm'
  );
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);
  const [encodeBusy, setEncodeBusy] = useState(false);
  const [encodeProgress, setEncodeProgress] = useState(0);
  const [encodedResult, setEncodedResult] = useState<{
    blob: Blob;
    fileName: string;
    originalSize: number;
    width: number;
    height: number;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Reset derived results when media file changes
  useEffect(() => {
    setDuration(0);
    setCurrentTime(0);
    setVideoDims(null);
    setTrimStart(0);
    setTrimEnd(0);
    setWavResult(null);
    setFrames([]);
    setEncodedResult(null);
    setError(null);
    if (mediaItem?.kind === 'audio') {
      setActiveTool('audio');
    }
  }, [mediaItem?.id]);

  const loadMediaFile = (file: File) => {
    setError(null);
    if (!isMediaFile(file)) {
      setError(
        'Unsupported media file. Drop .mp4, .webm, .mov, .mp3, .wav, or .ogg.'
      );
      return;
    }
    if (mediaItem?.objectUrl) {
      URL.revokeObjectURL(mediaItem.objectUrl);
    }
    const kind = isVideoFile(file) && !isAudioFile(file) ? 'video' : 'audio';
    const objectUrl = URL.createObjectURL(file);
    setMediaItem({
      id: uid(),
      file,
      name: file.name,
      size: file.size,
      mimeType: file.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'),
      kind,
      objectUrl,
    });
  };

  const handleLoadedMetadata = (el: HTMLMediaElement) => {
    const dur = Number.isFinite(el.duration) ? el.duration : 0;
    setDuration(dur);
    setTrimStart(0);
    setTrimEnd(dur);
    if (el instanceof HTMLVideoElement) {
      setVideoDims({ w: el.videoWidth, h: el.videoHeight });
    }
  };

  const handleTimeUpdate = (el: HTMLMediaElement) => {
    setCurrentTime(el.currentTime);
    if (trimEnd > 0 && el.currentTime >= trimEnd && !el.paused) {
      el.pause();
    }
  };

  const previewTrimmedRegion = () => {
    const el = mediaItem?.kind === 'video' ? videoRef.current : audioRef.current;
    if (!el) return;
    el.currentTime = trimStart;
    void el.play();
  };

  const handleExtractWav = async () => {
    if (!mediaItem) return;
    setError(null);
    setAudioBusy(true);
    setWavResult(null);
    try {
      const res = await extractAudioToWav(
        mediaItem.file,
        trimStart,
        trimEnd > trimStart ? trimEnd : undefined
      );
      setWavResult({
        blob: res.blob,
        fileName: `${stripExtension(mediaItem.name)}-audio.wav`,
        sampleRate: res.sampleRate,
        channels: res.channels,
        duration: res.duration,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to extract audio to WAV.'
      );
    } finally {
      setAudioBusy(false);
    }
  };

  const handleCaptureSingleFrame = async () => {
    if (!videoRef.current) return;
    setError(null);
    try {
      const frame = await captureVideoElementFrame(
        videoRef.current,
        frameFormat,
        0.92
      );
      setFrames((prev) => [frame, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to capture frame.');
    }
  };

  const handleCaptureStrip = async () => {
    if (!mediaItem || mediaItem.kind !== 'video') return;
    setError(null);
    setFrameBusy(true);
    setFrameProgress(0);
    try {
      const strip = await captureThumbnailStrip(
        mediaItem.objectUrl,
        trimStart,
        trimEnd > trimStart ? trimEnd : duration,
        stripCount,
        frameFormat,
        0.9,
        setFrameProgress
      );
      setFrames(strip);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to capture thumbnail strip.'
      );
    } finally {
      setFrameBusy(false);
    }
  };

  const handleReencodeVideo = async () => {
    if (!mediaItem || mediaItem.kind !== 'video') return;
    setError(null);
    setEncodeBusy(true);
    setEncodeProgress(0);
    setEncodedResult(null);
    try {
      const res = await reencodeVideoClip({
        objectUrl: mediaItem.objectUrl,
        startSec: trimStart,
        endSec: trimEnd > trimStart ? trimEnd : duration,
        scale,
        videoBitsPerSecond: Math.round(bitrateMbps * 1_000_000),
        preferredFormat,
        includeAudio,
        onProgress: setEncodeProgress,
      });
      setEncodedResult({
        blob: res.blob,
        fileName: `${stripExtension(mediaItem.name)}-compressed.${res.extension}`,
        originalSize: mediaItem.size,
        width: res.width,
        height: res.height,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Video re-encoding failed.'
      );
    } finally {
      setEncodeBusy(false);
    }
  };

  const encodeSavings = encodedResult
    ? calcSavingsPercent(encodedResult.originalSize, encodedResult.blob.size)
    : 0;

  return (
    <section
      className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) loadMediaFile(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.ogg"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) loadMediaFile(file);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top Tool Bar */}
      <div className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['audio', 'Extract Audio (.WAV)', Volume2, false],
              ['frames', 'Frame & Strip Capture', Camera, true],
              ['compress', 'Re-encode / Compress', Sliders, true],
            ] as const
          ).map(([id, label, Icon, videoOnly]) => {
            const disabled = videoOnly && mediaItem?.kind === 'audio';
            const active = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setActiveTool(id);
                  setError(null);
                }}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'bg-gradient-to-r from-amber-500/30 to-rose-500/30 text-white border border-amber-400/35 shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-amber-300" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-amber-200"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          <span>{mediaItem ? 'Load Another Media' : 'Open Video / Audio'}</span>
        </button>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{error}</span>
        </div>
      )}

      {!mediaItem ? (
        <div className="glass-panel rounded-3xl p-6 sm:p-8">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] py-16 text-center transition hover:border-amber-400/50 hover:bg-amber-500/[0.05]"
          >
            <Film className="h-11 w-11 text-amber-300/80" />
            <p className="mt-3 text-sm font-medium text-white">
              Drop a video or audio file here, or click to select
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Supports <span className="text-amber-300">.mp4</span>,{' '}
              <span className="text-amber-300">.webm</span>,{' '}
              <span className="text-amber-300">.mov</span>,{' '}
              <span className="text-rose-300">.mp3</span>,{' '}
              <span className="text-rose-300">.wav</span>,{' '}
              <span className="text-rose-300">.ogg</span> &mdash; 100% native
              Web Audio + Canvas + MediaRecorder
            </p>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Player + Trim Controls + Frame Gallery */}
          <div className="space-y-6 lg:col-span-8">
            <div className="glass-panel rounded-3xl p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-white">
                    {mediaItem.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {formatBytes(mediaItem.size)}
                    {duration > 0 ? ` · ${formatDuration(duration)}` : ''}
                    {videoDims ? ` · ${videoDims.w}×${videoDims.h}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(mediaItem.objectUrl);
                    setMediaItem(null);
                  }}
                  className="text-xs text-slate-400 hover:text-rose-300"
                >
                  Unload file
                </button>
              </div>

              {/* Native Player */}
              {mediaItem.kind === 'video' ? (
                <div className="overflow-hidden rounded-2xl border border-white/12 bg-black/80">
                  <video
                    ref={videoRef}
                    src={mediaItem.objectUrl}
                    controls
                    playsInline
                    onLoadedMetadata={(e) =>
                      handleLoadedMetadata(e.currentTarget)
                    }
                    onTimeUpdate={(e) => handleTimeUpdate(e.currentTarget)}
                    className="max-h-[420px] w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-white/12 bg-slate-950/60 p-8">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/30 bg-rose-500/15 text-rose-300">
                    <Music className="h-8 w-8" />
                  </div>
                  <audio
                    ref={audioRef}
                    src={mediaItem.objectUrl}
                    controls
                    onLoadedMetadata={(e) =>
                      handleLoadedMetadata(e.currentTarget)
                    }
                    onTimeUpdate={(e) => handleTimeUpdate(e.currentTarget)}
                    className="w-full max-w-lg"
                  />
                </div>
              )}

              {/* Trim Sliders */}
              {duration > 0 && (
                <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Scissors className="h-3.5 w-3.5 text-amber-300" />
                      <span>Trim Range</span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                        {formatDuration(Math.max(0, trimEnd - trimStart))} clip
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400">
                        Playhead: {formatDuration(currentTime)}
                      </span>
                      <button
                        type="button"
                        onClick={previewTrimmedRegion}
                        className="glass-btn-secondary flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] text-amber-200"
                      >
                        <Play className="h-3 w-3" />
                        <span>Preview Trim</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="flex justify-between text-xs text-slate-300">
                        <span>Start</span>
                        <span className="font-mono text-amber-300">
                          {formatDuration(trimStart)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={duration}
                        step={0.1}
                        value={trimStart}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setTrimStart(Math.min(next, Math.max(0, trimEnd - 0.1)));
                        }}
                        className="glass-slider mt-1.5 w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs text-slate-300">
                        <span>End</span>
                        <span className="font-mono text-amber-300">
                          {formatDuration(trimEnd)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={duration}
                        step={0.1}
                        value={trimEnd}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setTrimEnd(Math.max(next, Math.min(duration, trimStart + 0.1)));
                        }}
                        className="glass-slider mt-1.5 w-full"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Captured Frames Gallery */}
            {frames.length > 0 && (
              <div className="glass-panel rounded-3xl p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Images className="h-4 w-4 text-amber-300" />
                    <h3 className="text-sm font-semibold text-white">
                      Captured Frames ({frames.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFrames([])}
                      className="text-xs text-slate-400 hover:text-rose-300"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const zip = await zipCapturedFrames(
                          frames,
                          stripExtension(mediaItem.name)
                        );
                        triggerDownload(
                          zip,
                          `${stripExtension(mediaItem.name)}-frames.zip`
                        );
                      }}
                      className="glass-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download All (.ZIP)</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {frames.map((frame, idx) => (
                    <div
                      key={frame.id}
                      className="glass-card overflow-hidden rounded-xl p-2"
                    >
                      <img
                        src={frame.dataUrl}
                        alt={`Frame ${idx + 1}`}
                        className="aspect-video w-full rounded-lg bg-black/50 object-cover"
                      />
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
                        <span className="font-mono">
                          {formatDuration(frame.timestamp)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              triggerDownload(
                                frame.blob,
                                `${stripExtension(mediaItem.name)}-frame-${idx + 1}.${frame.format}`
                              )
                            }
                            className="rounded-md bg-white/[0.08] p-1 text-sky-300 hover:bg-sky-500/25"
                            title="Download frame"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFrames((prev) =>
                                prev.filter((f) => f.id !== frame.id)
                              )
                            }
                            className="rounded-md bg-white/[0.08] p-1 text-rose-300 hover:bg-rose-500/25"
                            title="Remove frame"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Active Tool Settings */}
          <div className="lg:col-span-4">
            <div className="glass-panel sticky top-24 rounded-3xl p-5 sm:p-6">
              {activeTool === 'audio' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
                    Extract Audio to .WAV
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-400">
                    Decodes the audio track using the native Web Audio API and
                    encodes the selected trim range as uncompressed 16-bit PCM{' '}
                    <code className="text-amber-300">.wav</code>.
                  </p>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs text-slate-300">
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400">Trim Window</span>
                      <span className="font-mono text-white">
                        {formatDuration(trimStart)} → {formatDuration(trimEnd)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-400">Output Format</span>
                      <span className="font-medium text-amber-200">
                        16-bit PCM WAV
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={audioBusy}
                    onClick={() => void handleExtractWav()}
                    className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>
                      {audioBusy ? 'Decoding & Encoding…' : 'Extract Audio (.WAV)'}
                    </span>
                  </button>

                  {wavResult && (
                    <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.09] p-4">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <div className="text-xs">
                          <p className="font-semibold text-emerald-200">
                            WAV Ready ({formatBytes(wavResult.blob.size)})
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-300">
                            {wavResult.sampleRate} Hz &middot;{' '}
                            {wavResult.channels} ch &middot;{' '}
                            {formatDuration(wavResult.duration)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(wavResult.blob, wavResult.fileName)
                        }
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/85 px-3.5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="truncate">
                          Download {wavResult.fileName}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTool === 'frames' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
                    Frame &amp; Strip Capture
                  </h3>

                  <div>
                    <span className="text-xs font-medium text-slate-300">
                      Image Format
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {(['png', 'jpg'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setFrameFormat(fmt)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium uppercase transition ${
                            frameFormat === fmt
                              ? 'border-amber-400/50 bg-amber-500/20 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300'
                          }`}
                        >
                          .{fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCaptureSingleFrame()}
                    className="glass-btn-secondary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    <Camera className="h-4 w-4 text-amber-300" />
                    <span>
                      Capture Current Frame ({formatDuration(currentTime)})
                    </span>
                  </button>

                  <div className="border-t border-white/10 pt-4">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>Batch Thumbnail Strip</span>
                      <span className="font-semibold text-amber-300">
                        {stripCount} frames
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={16}
                      value={stripCount}
                      onChange={(e) => setStripCount(Number(e.target.value))}
                      className="glass-slider mt-1.5 w-full"
                    />
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Evenly samples {stripCount} frames across your trim range.
                    </p>

                    <button
                      type="button"
                      disabled={frameBusy}
                      onClick={() => void handleCaptureStrip()}
                      className="glass-btn-primary mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {frameBusy
                          ? `Capturing… ${frameProgress}%`
                          : `Generate ${stripCount}-Frame Strip`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {activeTool === 'compress' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
                    Re-encode / Compress Video
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-400">
                    Re-encodes your trimmed clip locally via Canvas +
                    MediaRecorder at your chosen resolution scale and bitrate.
                  </p>

                  <div>
                    <span className="text-xs font-medium text-slate-300">
                      Resolution Scale
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {(
                        [
                          [1, '100%'],
                          [0.75, '75%'],
                          [0.5, '50%'],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setScale(val)}
                          className={`rounded-lg border px-2 py-1.5 text-xs transition ${
                            scale === val
                              ? 'border-amber-400/50 bg-amber-500/20 text-white'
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
                      <span>Target Video Bitrate</span>
                      <span className="text-amber-300">
                        {bitrateMbps.toFixed(1)} Mbps
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={6}
                      step={0.5}
                      value={bitrateMbps}
                      onChange={(e) => setBitrateMbps(Number(e.target.value))}
                      className="glass-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-300">
                      Container Preference
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {(['webm', 'mp4'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setPreferredFormat(fmt)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs uppercase transition ${
                            preferredFormat === fmt
                              ? 'border-amber-400/50 bg-amber-500/20 text-white'
                              : 'border-white/10 bg-white/[0.03] text-slate-300'
                          }`}
                        >
                          .{fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-200">
                    <span>Include Audio Track</span>
                    <input
                      type="checkbox"
                      checked={includeAudio}
                      onChange={(e) => setIncludeAudio(e.target.checked)}
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={encodeBusy}
                    onClick={() => void handleReencodeVideo()}
                    className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {encodeBusy
                        ? `Re-encoding… ${encodeProgress}%`
                        : 'Re-encode Trimmed Clip'}
                    </span>
                  </button>

                  {encodeBusy && (
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all duration-200"
                        style={{ width: `${encodeProgress}%` }}
                      />
                    </div>
                  )}

                  {encodedResult && (
                    <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.09] p-4">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <div className="text-xs">
                          <p className="font-semibold text-emerald-200">
                            Compressed Clip Ready
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-300">
                            {encodedResult.width}&times;{encodedResult.height}{' '}
                            &middot; {formatBytes(encodedResult.blob.size)} (
                            {encodeSavings >= 0
                              ? `-${encodeSavings}%`
                              : `+${Math.abs(encodeSavings)}%`}
                            )
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            encodedResult.blob,
                            encodedResult.fileName
                          )
                        }
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/85 px-3.5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="truncate">
                          Download {encodedResult.fileName}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
