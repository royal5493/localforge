import JSZip from 'jszip';
import type { CapturedFrame } from '../types/studio';
import { uid } from './format';

/* ==========================================================================
   1. AUDIO EXTRACTION & WAV ENCODER (Web Audio API)
   ========================================================================== */

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodeAudioBufferToWav(
  audioBuffer: AudioBuffer,
  startSec = 0,
  endSec?: number
): Blob {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = audioBuffer.numberOfChannels;
  const safeStart = Math.max(0, Math.min(startSec, audioBuffer.duration));
  const safeEnd =
    endSec !== undefined
      ? Math.max(safeStart, Math.min(endSec, audioBuffer.duration))
      : audioBuffer.duration;

  const startSample = Math.floor(safeStart * sampleRate);
  const endSample = Math.max(startSample + 1, Math.floor(safeEnd * sampleRate));
  const frameCount = Math.min(
    audioBuffer.length - startSample,
    endSample - startSample
  );

  if (frameCount <= 0) {
    throw new Error('Selected trim range contains no audio samples.');
  }

  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample

  // data sub-chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    const sampleIdx = startSample + i;
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][sampleIdx] ?? 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function extractAudioToWav(
  file: File,
  startSec = 0,
  endSec?: number
): Promise<{ blob: Blob; duration: number; sampleRate: number; channels: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx();

  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const blob = encodeAudioBufferToWav(decoded, startSec, endSec);
    const clipDuration =
      Math.max(
        0,
        (endSec !== undefined ? Math.min(endSec, decoded.duration) : decoded.duration) -
          Math.max(0, startSec)
      );
    return {
      blob,
      duration: clipDuration,
      sampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
    };
  } catch {
    throw new Error(
      'Unable to decode audio track from this file. Ensure the file contains a browser-supported audio codec.'
    );
  } finally {
    await ctx.close();
  }
}

/* ==========================================================================
   2. VIDEO FRAME & THUMBNAIL STRIP CAPTURE (HTML5 Canvas)
   ========================================================================== */

export async function captureVideoElementFrame(
  video: HTMLVideoElement,
  format: 'png' | 'jpg' = 'png',
  quality = 0.92
): Promise<CapturedFrame> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    throw new Error('Video dimensions are not ready yet.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(video, 0, 0, width, height);

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode frame.'))),
      mime,
      format === 'jpg' ? quality : undefined
    );
  });

  const dataUrl = canvas.toDataURL(mime, format === 'jpg' ? quality : undefined);
  return {
    id: uid(),
    timestamp: video.currentTime,
    dataUrl,
    blob,
    width,
    height,
    format,
  };
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed while seeking video for frame capture.'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = Math.max(0, timeSec);
  });
}

export async function captureThumbnailStrip(
  objectUrl: string,
  startSec: number,
  endSec: number,
  count: number,
  format: 'png' | 'jpg' = 'jpg',
  quality = 0.9,
  onProgress?: (pct: number) => void
): Promise<CapturedFrame[]> {
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Failed to load video metadata.'));
  });

  const safeStart = Math.max(0, Math.min(startSec, video.duration));
  const safeEnd = Math.max(safeStart, Math.min(endSec || video.duration, video.duration));
  const span = Math.max(0, safeEnd - safeStart);
  const frameCount = Math.max(1, Math.min(count, 24));

  const frames: CapturedFrame[] = [];
  for (let i = 0; i < frameCount; i++) {
    const t =
      frameCount === 1
        ? safeStart
        : safeStart + (span * i) / (frameCount - 1);
    await seekVideo(video, Math.min(t, Math.max(0, video.duration - 0.05)));
    const frame = await captureVideoElementFrame(video, format, quality);
    frames.push(frame);
    onProgress?.(Math.round(((i + 1) / frameCount) * 100));
  }

  video.src = '';
  return frames;
}

export async function zipCapturedFrames(
  frames: CapturedFrame[],
  baseName: string
): Promise<Blob> {
  const zip = new JSZip();
  frames.forEach((frame, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const sec = frame.timestamp.toFixed(1).replace('.', 's');
    zip.file(`${baseName}-frame-${num}-${sec}.${frame.format}`, frame.blob);
  });
  return zip.generateAsync({ type: 'blob' });
}

/* ==========================================================================
   3. VIDEO RE-ENCODE / COMPRESS (Canvas + MediaRecorder)
   ========================================================================== */

export interface VideoReencodeOptions {
  objectUrl: string;
  startSec: number;
  endSec: number;
  scale: number; // e.g. 1, 0.75, 0.5
  videoBitsPerSecond: number; // e.g. 1_500_000
  preferredFormat: 'webm' | 'mp4';
  includeAudio: boolean;
  onProgress?: (pct: number) => void;
}

export function pickSupportedVideoMime(preferred: 'webm' | 'mp4'): {
  mimeType: string;
  extension: string;
} {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];

  const ordered =
    preferred === 'mp4'
      ? [...mp4Candidates, ...webmCandidates]
      : [...webmCandidates, ...mp4Candidates];

  if (typeof MediaRecorder !== 'undefined') {
    for (const mime of ordered) {
      if (MediaRecorder.isTypeSupported(mime)) {
        return {
          mimeType: mime,
          extension: mime.startsWith('video/mp4') ? 'mp4' : 'webm',
        };
      }
    }
  }

  return { mimeType: 'video/webm', extension: 'webm' };
}

export async function reencodeVideoClip(
  options: VideoReencodeOptions
): Promise<{ blob: Blob; mimeType: string; extension: string; width: number; height: number }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder API is not supported in this browser.');
  }

  const video = document.createElement('video');
  video.src = options.objectUrl;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.muted = !options.includeAudio;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Failed to load video for re-encoding.'));
  });

  const outWidth = Math.max(
    16,
    Math.round((video.videoWidth * options.scale) / 2) * 2
  );
  const outHeight = Math.max(
    16,
    Math.round((video.videoHeight * options.scale) / 2) * 2
  );

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const safeStart = Math.max(0, Math.min(options.startSec, video.duration));
  const safeEnd = Math.max(
    safeStart + 0.1,
    Math.min(options.endSec || video.duration, video.duration)
  );
  const clipDuration = Math.max(0.1, safeEnd - safeStart);

  await seekVideo(video, safeStart);

  const canvasStream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  if (options.includeAudio) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      // Keep audible output muted during export so it doesn't blast speakers
      const gain = audioCtx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(audioCtx.destination);
      dest.stream.getAudioTracks().forEach((t) => combinedTracks.push(t));
    } catch {
      // Fallback to video-only if audio graph cannot attach
    }
  }

  const combinedStream = new MediaStream(combinedTracks);
  const { mimeType, extension } = pickSupportedVideoMime(options.preferredFormat);
  const chunks: Blob[] = [];

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: options.videoBitsPerSecond,
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const recordingFinished = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error('Video recording failed during re-encoding.'));
    };
  });

  recorder.start(250);
  await video.play();

  let rafId = 0;
  const stopAll = () => {
    cancelAnimationFrame(rafId);
    video.pause();
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const drawFrame = () => {
    if (video.paused || video.ended || video.currentTime >= safeEnd) {
      options.onProgress?.(100);
      stopAll();
      return;
    }
    ctx.drawImage(video, 0, 0, outWidth, outHeight);
    const pct = Math.min(
      99,
      Math.round(((video.currentTime - safeStart) / clipDuration) * 100)
    );
    options.onProgress?.(Math.max(0, pct));
    rafId = requestAnimationFrame(drawFrame);
  };

  rafId = requestAnimationFrame(drawFrame);
  video.onended = () => {
    options.onProgress?.(100);
    stopAll();
  };

  try {
    const blob = await recordingFinished;
    return { blob, mimeType, extension, width: outWidth, height: outHeight };
  } finally {
    combinedStream.getTracks().forEach((t) => t.stop());
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
    video.src = '';
  }
}
