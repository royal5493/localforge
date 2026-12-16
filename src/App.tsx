import { useCallback, useEffect, useRef, useState } from 'react';
import { AiStudio } from './components/AiStudio';
import { DocsStudio } from './components/DocsStudio';
import { DropZone } from './components/DropZone';
import { Header } from './components/Header';
import { ImageStudio } from './components/ImageStudio';
import { MediaStudio } from './components/MediaStudio';
import { PdfStudio } from './components/PdfStudio';
import { PipelineStudio } from './components/PipelineStudio';
import { PluginStudio } from './components/PluginStudio';
import type {
  ImageItem,
  MediaFileItem,
  PdfFileItem,
  StudioMode,
} from './types/studio';
import {
  isAudioFile,
  isDocsFile,
  isImageFile,
  isMediaFile,
  isPdfFile,
  isSvgFile,
  isVideoFile,
  uid,
} from './utils/format';
import { loadImageMeta } from './utils/imageEngine';
import { inspectPdfFile } from './utils/pdfEngine';

const STUDIO_SHORTCUTS: Record<string, StudioMode> = {
  '0': 'home',
  '1': 'pdf',
  '2': 'image',
  '3': 'docs',
  '4': 'media',
  '5': 'recipes',
  '6': 'ai',
  '7': 'plugins',
};

export function App() {
  const [mode, setMode] = useState<StudioMode>('home');
  const [pdfFiles, setPdfFiles] = useState<PdfFileItem[]>([]);
  const [imgToPdfFiles, setImgToPdfFiles] = useState<File[]>([]);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [pendingDocFiles, setPendingDocFiles] = useState<File[]>([]);
  const [pendingPluginFiles, setPendingPluginFiles] = useState<File[]>([]);
  const [mediaItem, setMediaItem] = useState<MediaFileItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const imagesRef = useRef<ImageItem[]>(images);
  imagesRef.current = images;
  const mediaItemRef = useRef<MediaFileItem | null>(mediaItem);
  mediaItemRef.current = mediaItem;

  // Revoke any remaining blob URLs when App unmounts
  useEffect(() => {
    return () => {
      imagesRef.current.forEach((img) => {
        URL.revokeObjectURL(img.originalUrl);
        if (img.processedUrl) URL.revokeObjectURL(img.processedUrl);
      });
      if (mediaItemRef.current?.objectUrl) {
        URL.revokeObjectURL(mediaItemRef.current.objectUrl);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3500);
  }, []);

  const handleUniversalDrop = useCallback(async (files: File[]) => {
    const svgs = files.filter(isSvgFile);
    const pdfs = files.filter(isPdfFile);
    const imgs = files.filter(
      (f) => isImageFile(f) && !svgs.includes(f)
    );
    const docs = files.filter(isDocsFile);
    const media = files.filter(isMediaFile);

    if (
      pdfs.length === 0 &&
      imgs.length === 0 &&
      docs.length === 0 &&
      media.length === 0 &&
      svgs.length === 0
    ) {
      // Route unknown files to Plugin Studio (File Hash & Base64 Inspector accepts any file)
      setPendingPluginFiles(files);
      setMode('plugins');
      showToast('Opened dropped file in Plugin Studio (File Hash & Base64 Inspector).');
      return;
    }

    let nextMode: StudioMode | null = null;

    if (svgs.length > 0) {
      setPendingPluginFiles(svgs);
      nextMode = 'plugins';
    }

    if (pdfs.length > 0) {
      try {
        const parsed = await Promise.all(pdfs.map(inspectPdfFile));
        setPdfFiles((prev) => [...prev, ...parsed]);
        if (!nextMode) nextMode = 'pdf';
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to parse PDF file.'
        );
      }
    }

    if (imgs.length > 0) {
      const loaded: ImageItem[] = [];
      let failedCount = 0;
      for (const file of imgs) {
        try {
          const meta = await loadImageMeta(file);
          loaded.push({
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
          failedCount++;
        }
      }
      if (loaded.length > 0) {
        setImages((prev) => [...prev, ...loaded]);
        if (!nextMode) nextMode = 'image';
      }
      if (failedCount > 0) {
        showToast(
          `${failedCount} image file${failedCount === 1 ? '' : 's'} could not be decoded (empty or corrupted).`
        );
      }
    }

    if (docs.length > 0) {
      setPendingDocFiles(docs);
      if (!nextMode) nextMode = 'docs';
    }

    if (media.length > 0) {
      const first = media[0];
      if (first.size === 0) {
        showToast(`"${first.name}" is empty (0 bytes) and cannot be loaded.`);
      } else {
        if (mediaItemRef.current?.objectUrl) {
          URL.revokeObjectURL(mediaItemRef.current.objectUrl);
        }
        const kind =
          isVideoFile(first) && !isAudioFile(first) ? 'video' : 'audio';
        setMediaItem({
          id: uid(),
          file: first,
          name: first.name,
          size: first.size,
          mimeType:
            first.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'),
          kind,
          objectUrl: URL.createObjectURL(first),
        });
        if (!nextMode) nextMode = 'media';
      }
    }

    if (nextMode) {
      setMode(nextMode);
    }
  }, [showToast]);

  // Power-user keyboard shortcuts: Alt+0..7 to switch studios, global Ctrl+V / Cmd+V to paste files/screenshots/text
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = STUDIO_SHORTCUTS[e.key];
      if (target) {
        e.preventDefault();
        setMode(target);
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable)
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            const ext = f.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const named =
              f.name && f.name !== 'image.png'
                ? f
                : new File([f], `pasted-${Date.now()}.${ext}`, {
                    type: f.type || 'image/png',
                  });
            pastedFiles.push(named);
          }
        }
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        void handleUniversalDrop(pastedFiles);
        showToast(
          `Pasted ${pastedFiles.length} file${pastedFiles.length === 1 ? '' : 's'} from clipboard.`
        );
        return;
      }

      // If on Home screen and user pastes plain text (JSON / SVG / Markdown), route it!
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text && mode === 'home') {
        if (text.startsWith('<svg') || text.includes('<svg ')) {
          e.preventDefault();
          const svgFile = new File([text], 'pasted.svg', {
            type: 'image/svg+xml',
          });
          void handleUniversalDrop([svgFile]);
          showToast('Pasted SVG markup into Plugin Studio.');
        } else if (
          (text.startsWith('{') && text.endsWith('}')) ||
          (text.startsWith('[') && text.endsWith(']'))
        ) {
          e.preventDefault();
          const jsonFile = new File([text], 'pasted.json', {
            type: 'application/json',
          });
          void handleUniversalDrop([jsonFile]);
          showToast('Pasted JSON into Docs & Data Studio.');
        } else if (text.length > 0) {
          e.preventDefault();
          const mdFile = new File([text], 'pasted-note.md', {
            type: 'text/markdown',
          });
          void handleUniversalDrop([mdFile]);
          showToast('Pasted text into Docs & Data Studio (Markdown).');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handlePaste);
    };
  }, [handleUniversalDrop, mode, showToast]);

  return (
    <div className="relative min-h-screen w-full text-slate-100">
      {/* Atmospheric Liquid Glass Dark Mesh Background */}
      <div className="mesh-bg" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>

      {/* Foreground App Shell */}
      <div className="relative z-10 flex min-h-screen flex-col">
        <Header
          mode={mode}
          onModeChange={setMode}
          pdfCount={pdfFiles.length}
          imageCount={images.length}
          hasMedia={mediaItem !== null}
        />

        <main className="flex-1">
          {mode === 'home' && (
            <DropZone
              onFilesDropped={(files) => void handleUniversalDrop(files)}
              onSelectMode={setMode}
            />
          )}

          {mode === 'pdf' && (
            <PdfStudio
              pdfFiles={pdfFiles}
              setPdfFiles={setPdfFiles}
              imgToPdfFiles={imgToPdfFiles}
              setImgToPdfFiles={setImgToPdfFiles}
            />
          )}

          {mode === 'image' && (
            <ImageStudio images={images} setImages={setImages} />
          )}

          {mode === 'docs' && (
            <DocsStudio
              pendingFiles={pendingDocFiles}
              onConsumePendingFiles={() => setPendingDocFiles([])}
            />
          )}

          {mode === 'media' && (
            <MediaStudio mediaItem={mediaItem} setMediaItem={setMediaItem} />
          )}

          {mode === 'recipes' && <PipelineStudio />}

          {mode === 'ai' && <AiStudio />}

          {mode === 'plugins' && (
            <PluginStudio
              pendingFiles={pendingPluginFiles}
              onConsumePendingFiles={() => setPendingPluginFiles([])}
            />
          )}
        </main>

        {/* Subtle Footer */}
        <footer className="relative z-10 border-t border-white/[0.07] py-4 text-center text-xs text-slate-500">
          LocalForge v0.3.0 &middot; Open Source MIT &middot; Zero-Server
          Client-Side Processing
        </footer>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-2xl border border-amber-400/35 bg-slate-950/90 px-4 py-3 text-xs font-medium text-amber-200 shadow-2xl backdrop-blur-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
