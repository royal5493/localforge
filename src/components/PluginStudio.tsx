import { useEffect, useRef, useState } from 'react';
import {
  Code2,
  Download,
  FileCode,
  Loader2,
  Play,
  Puzzle,
  QrCode,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Wrench,
} from 'lucide-react';
import '../plugins/builtInPlugins';
import { pluginRegistry } from '../plugins/registry';
import type {
  LocalForgePlugin,
  PluginCategory,
  PluginIconName,
  PluginRunOutput,
} from '../plugins/types';
import { triggerDownload } from '../utils/format';

interface PluginStudioProps {
  pendingFiles?: File[];
  onConsumePendingFiles?: () => void;
}

function PluginIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: PluginIconName;
  className?: string;
}) {
  switch (name) {
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'qrcode':
      return <QrCode className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'file':
      return <FileCode className={className} />;
    case 'wrench':
    default:
      return <Wrench className={className} />;
  }
}

function HeadlessPluginRunner({ plugin }: { plugin: LocalForgePlugin }) {
  const [files, setFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<PluginRunOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleRun = async () => {
    if (!plugin.run) return;
    setRunning(true);
    setError(null);
    try {
      const res = await plugin.run(files);
      setOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plugin execution failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className="cursor-pointer rounded-xl border border-dashed border-white/20 bg-white/[0.02] p-6 text-center hover:border-white/35"
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={
            plugin.acceptedExtensions.includes('*')
              ? undefined
              : plugin.acceptedExtensions.join(',')
          }
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            setFiles(list);
            e.target.value = '';
          }}
        />
        <UploadCloud className="mx-auto h-7 w-7 text-indigo-300" />
        <p className="mt-2 text-sm font-medium text-white">
          {files.length > 0
            ? `${files.length} file(s) selected`
            : 'Select input files for this plugin'}
        </p>
      </div>

      <button
        type="button"
        disabled={running || (plugin.acceptedExtensions.length > 0 && files.length === 0)}
        onClick={() => void handleRun()}
        className="glass-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
      >
        {running ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Play className="h-4 w-4" />
        )}
        Run {plugin.name}
      </button>

      {error && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {output && (
        <div className="space-y-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4">
          <p className="text-xs font-semibold text-emerald-200">
            {output.summary}
          </p>
          {output.metrics && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.entries(output.metrics).map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border border-white/10 bg-black/30 p-2 text-xs"
                >
                  <div className="text-[10px] uppercase text-slate-400">{k}</div>
                  <div className="mt-0.5 break-all font-mono text-slate-200">
                    {String(v)}
                  </div>
                </div>
              ))}
            </div>
          )}
          {output.artifacts && output.artifacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {output.artifacts.map((art, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => triggerDownload(art.blob, art.name)}
                  className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-sky-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download {art.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PluginStudio({
  pendingFiles,
  onConsumePendingFiles,
}: PluginStudioProps) {
  const plugins = pluginRegistry.list();
  const [categoryFilter, setCategoryFilter] = useState<PluginCategory | 'all'>(
    'all'
  );
  const [activeId, setActiveId] = useState<string>(plugins[0]?.id ?? '');

  useEffect(() => {
    if (pendingFiles && pendingFiles.length > 0) {
      const matched = pluginRegistry.findForFile(pendingFiles[0].name);
      if (matched.length > 0) {
        setActiveId(matched[0].id);
      }
    }
  }, [pendingFiles]);

  const filtered =
    categoryFilter === 'all'
      ? plugins
      : plugins.filter((p) => p.category === categoryFilter);

  const activePlugin =
    plugins.find((p) => p.id === activeId) ?? filtered[0] ?? plugins[0];

  const ActiveComponent = activePlugin?.Component;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-200">
            <Puzzle className="h-3.5 w-3.5 text-indigo-300" />
            <span>Open Plugin SDK &middot; {plugins.length} Built-in Plugins</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
            LocalForge Plugin Studio
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Modular, zero-upload community tools registered via the typed{' '}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-sky-200">
              LocalForgePlugin
            </code>{' '}
            SDK.
          </p>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/12 bg-black/30 p-1">
          {(['all', 'graphics', 'security', 'utilities'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-all ${
                categoryFilter === cat
                  ? 'border border-white/20 bg-indigo-500/25 text-white'
                  : 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Plugin Directory */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="glass-panel rounded-2xl p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Installed Plugins ({filtered.length})
            </h2>
            <div className="space-y-2">
              {filtered.map((p) => {
                const selected = activePlugin?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiveId(p.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-indigo-400/50 bg-indigo-500/15 shadow-sm'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.07] text-indigo-300">
                          <PluginIcon name={p.icon} className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {p.name}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">
                            {p.category} &middot; v{p.version ?? '1.0.0'}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      {p.description}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.acceptedExtensions.length > 0 ? (
                        p.acceptedExtensions.map((ext) => (
                          <span
                            key={ext}
                            className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                          >
                            {ext === '*' ? 'any file' : ext}
                          </span>
                        ))
                      ) : (
                        <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-sky-300">
                          interactive generator
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Code2 className="h-3.5 w-3.5 text-sky-300" />
              Build Your Own Plugin
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Add a new local tool in 1 file by implementing{' '}
              <code className="text-sky-200">LocalForgePlugin</code> and calling{' '}
              <code className="text-sky-200">pluginRegistry.register()</code>.
              See <strong className="text-slate-200">PLUGIN_GUIDE.md</strong> in
              the repository root.
            </p>
          </div>
        </aside>

        {/* Right Main Plugin Host */}
        <div className="lg:col-span-8">
          {activePlugin && (
            <div className="glass-panel rounded-2xl p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
                    <PluginIcon name={activePlugin.icon} className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">
                        {activePlugin.name}
                      </h2>
                      <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-slate-300">
                        {activePlugin.id}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {activePlugin.description}
                    </p>
                  </div>
                </div>
              </div>

              {ActiveComponent ? (
                <ActiveComponent
                  initialFiles={pendingFiles}
                  onClearInitialFiles={onConsumePendingFiles}
                />
              ) : (
                <HeadlessPluginRunner plugin={activePlugin} />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
