import { useState } from 'react';
import { DocsStudio } from './components/DocsStudio';
import { DropZone } from './components/DropZone';
import { Header } from './components/Header';
import { ImageStudio } from './components/ImageStudio';
import { MediaStudio } from './components/MediaStudio';
import { PdfStudio } from './components/PdfStudio';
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
  isVideoFile,
  uid,
} from './utils/format';
import { loadImageMeta } from './utils/imageEngine';
import { inspectPdfFile } from './utils/pdfEngine';

export function App() {
  const [mode, setMode] = useState<StudioMode>('home');
  const [pdfFiles, setPdfFiles] = useState<PdfFileItem[]>([]);
  const [imgToPdfFiles, setImgToPdfFiles] = useState<File[]>([]);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [pendingDocFiles, setPendingDocFiles] = useState<File[]>([]);
  const [mediaItem, setMediaItem] = useState<MediaFileItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3500);
  };

  const handleUniversalDrop = async (files: File[]) => {
    const pdfs = files.filter(isPdfFile);
    const imgs = files.filter(isImageFile);
    const docs = files.filter(isDocsFile);
    const media = files.filter(isMediaFile);

    if (
      pdfs.length === 0 &&
      imgs.length === 0 &&
      docs.length === 0 &&
      media.length === 0
    ) {
      showToast(
        'Unsupported file type. Drop PDF, Image, CSV/XLSX/JSON/YAML/MD/DOCX, or Video/Audio files.'
      );
      return;
    }

    let nextMode: StudioMode | null = null;

    if (pdfs.length > 0) {
      try {
        const parsed = await Promise.all(pdfs.map(inspectPdfFile));
        setPdfFiles((prev) => [...prev, ...parsed]);
        nextMode = 'pdf';
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to parse PDF file.'
        );
      }
    }

    if (imgs.length > 0) {
      const loaded: ImageItem[] = [];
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
          // ignore undecodable image
        }
      }
      if (loaded.length > 0) {
        setImages((prev) => [...prev, ...loaded]);
        if (!nextMode) nextMode = 'image';
      }
    }

    if (docs.length > 0) {
      setPendingDocFiles(docs);
      if (!nextMode) nextMode = 'docs';
    }

    if (media.length > 0) {
      const first = media[0];
      if (mediaItem?.objectUrl) {
        URL.revokeObjectURL(mediaItem.objectUrl);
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

    if (nextMode) {
      setMode(nextMode);
    }
  };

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
        </main>

        {/* Subtle Footer */}
        <footer className="relative z-10 border-t border-white/[0.07] py-4 text-center text-xs text-slate-500">
          LocalForge v0.2.0 &middot; Open Source MIT &middot; Zero-Server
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
