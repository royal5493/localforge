import { useState } from 'react';
import { DropZone } from './components/DropZone';
import { Header } from './components/Header';
import { ImageStudio } from './components/ImageStudio';
import { PdfStudio } from './components/PdfStudio';
import type { ImageItem, PdfFileItem, StudioMode } from './types/studio';
import { isImageFile, isPdfFile, uid } from './utils/format';
import { loadImageMeta } from './utils/imageEngine';
import { inspectPdfFile } from './utils/pdfEngine';

export function App() {
  const [mode, setMode] = useState<StudioMode>('home');
  const [pdfFiles, setPdfFiles] = useState<PdfFileItem[]>([]);
  const [imgToPdfFiles, setImgToPdfFiles] = useState<File[]>([]);
  const [images, setImages] = useState<ImageItem[]>([]);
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

    if (pdfs.length === 0 && imgs.length === 0) {
      showToast('Unsupported file type. Drop PDF, PNG, JPEG, or WebP files.');
      return;
    }

    if (pdfs.length > 0) {
      try {
        const parsed = await Promise.all(pdfs.map(inspectPdfFile));
        setPdfFiles((prev) => [...prev, ...parsed]);
        setMode('pdf');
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
        if (pdfs.length === 0) {
          setMode('image');
        }
      }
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
        </main>

        {/* Subtle Footer */}
        <footer className="relative z-10 border-t border-white/[0.07] py-4 text-center text-xs text-slate-500">
          LocalForge &middot; Open Source MIT &middot; Zero-Server Client-Side
          Processing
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
