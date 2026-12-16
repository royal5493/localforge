import { useEffect, useState } from 'react';
import {
  BrainCircuit,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Puzzle,
  ShieldCheck,
  Wifi,
  WifiOff,
  Workflow,
} from 'lucide-react';
import type { StudioMode } from '../types/studio';

interface HeaderProps {
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  pdfCount: number;
  imageCount: number;
  hasMedia: boolean;
}

export function Header({
  mode,
  onModeChange,
  pdfCount,
  imageCount,
  hasMedia,
}: HeaderProps) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 w-full px-4 pt-4 sm:px-6">
      <div className="glass-panel mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onModeChange('home')}
          className="group flex items-center gap-3 text-left focus:outline-none"
        >
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-gradient-to-br from-sky-400/30 via-indigo-500/30 to-purple-500/30 shadow-inner transition-transform duration-200 group-hover:scale-105">
            <Layers className="h-5 w-5 text-sky-300" />
            <span className="pointer-events-none absolute -inset-0.5 rounded-xl bg-sky-400/20 opacity-0 blur-md transition-opacity group-hover:opacity-100" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-white">
                LocalForge
              </span>
              <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-sky-300">
                v0.3
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Client-Side Files, Pipelines, Local AI &amp; Plugins
            </p>
          </div>
        </button>

        {/* Live Privacy Pill */}
        <div
          className="order-3 flex w-full items-center justify-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-1.5 text-xs font-medium text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] 2xl:order-2 2xl:w-auto"
          title="All file processing happens strictly in your browser memory. Zero bytes ever leave your device."
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="truncate">
            0 Bytes Uploaded &middot; 100% Local &middot; Works Offline
          </span>
          <span className="mx-0.5 h-3 w-px bg-white/15" />
          <span
            className={`inline-flex items-center gap-1 text-[11px] ${
              isOnline ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isOnline
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
              }`}
            />
            {isOnline ? (
              <>
                <Wifi className="h-3 w-3" />
                <span className="hidden md:inline">Online</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                <span>Offline Mode</span>
              </>
            )}
          </span>
        </div>

        {/* Workspace Switcher */}
        <nav
          aria-label="Studio Mode Switcher"
          className="order-2 flex flex-wrap items-center gap-1 rounded-xl border border-white/12 bg-black/25 p-1 2xl:order-3"
        >
          <button
            type="button"
            onClick={() => onModeChange('pdf')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'pdf'
                ? 'border border-white/20 bg-gradient-to-r from-sky-500/30 to-indigo-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5 text-sky-300" />
            <span>PDF</span>
            {pdfCount > 0 && (
              <span className="rounded-full bg-sky-400/20 px-1.5 text-[10px] text-sky-200">
                {pdfCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onModeChange('image')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'image'
                ? 'border border-white/20 bg-gradient-to-r from-purple-500/30 to-fuchsia-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5 text-purple-300" />
            <span>Image</span>
            {imageCount > 0 && (
              <span className="rounded-full bg-purple-400/20 px-1.5 text-[10px] text-purple-200">
                {imageCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onModeChange('docs')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'docs'
                ? 'border border-white/20 bg-gradient-to-r from-emerald-500/30 to-teal-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
            <span>Docs</span>
          </button>

          <button
            type="button"
            onClick={() => onModeChange('media')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'media'
                ? 'border border-white/20 bg-gradient-to-r from-amber-500/30 to-rose-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Film className="h-3.5 w-3.5 text-amber-300" />
            <span>Media</span>
            {hasMedia && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onModeChange('recipes')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'recipes'
                ? 'border border-white/20 bg-gradient-to-r from-cyan-500/30 to-sky-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Workflow className="h-3.5 w-3.5 text-cyan-300" />
            <span>Recipes</span>
          </button>

          <button
            type="button"
            onClick={() => onModeChange('ai')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'ai'
                ? 'border border-white/20 bg-gradient-to-r from-fuchsia-500/30 to-pink-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5 text-fuchsia-300" />
            <span>Local AI</span>
          </button>

          <button
            type="button"
            onClick={() => onModeChange('plugins')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
              mode === 'plugins'
                ? 'border border-white/20 bg-gradient-to-r from-indigo-500/30 to-violet-500/30 text-white shadow-sm'
                : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Puzzle className="h-3.5 w-3.5 text-indigo-300" />
            <span>Plugins</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
