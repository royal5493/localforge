import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FileDown,
  FileText,
  FileUp,
  FolderArchive,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
  Workflow,
  X,
} from 'lucide-react';
import {
  BUILT_IN_RECIPES,
  STEP_CATALOG,
  bundleOutputsZip,
  exportRecipeJson,
  loadCustomRecipes,
  parseRecipeJson,
  runPipeline,
  saveCustomRecipes,
  type PipelineKind,
  type PipelineProgressEvent,
  type PipelineRecipe,
  type PipelineRunResult,
  type PipelineStep,
} from '../utils/pipelineEngine';
import {
  calcSavingsPercent,
  formatBytes,
  triggerDownload,
  uid,
} from '../utils/format';

export function PipelineStudio() {
  const [customRecipes, setCustomRecipes] = useState<PipelineRecipe[]>(() =>
    loadCustomRecipes()
  );
  const [activeRecipe, setActiveRecipe] = useState<PipelineRecipe>(() => ({
    ...BUILT_IN_RECIPES[0],
    steps: BUILT_IN_RECIPES[0].steps.map((s) => ({ ...s })),
  }));
  const [inputFiles, setInputFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<PipelineProgressEvent | null>(null);
  const [stepStatuses, setStepStatuses] = useState<
    Record<string, 'running' | 'done' | 'error'>
  >({});
  const [result, setResult] = useState<PipelineRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const selectRecipe = (recipe: PipelineRecipe) => {
    setActiveRecipe({
      ...recipe,
      steps: recipe.steps.map((s) => ({ ...s })),
    });
    setResult(null);
    setError(null);
    setStepStatuses({});
    setProgress(null);
  };

  const createNewRecipe = (kind: PipelineKind) => {
    const firstStep = STEP_CATALOG.find((c) => c.kind === kind)?.createDefault();
    setActiveRecipe({
      id: `custom-${uid()}`,
      name: kind === 'image' ? 'Custom Image Recipe' : 'Custom PDF Recipe',
      description: 'Custom local transformation pipeline.',
      kind,
      builtIn: false,
      steps: firstStep ? [firstStep] : [],
    });
    setInputFiles([]);
    setResult(null);
    setError(null);
    setStepStatuses({});
  };

  const handleSaveRecipe = () => {
    const cleanName = activeRecipe.name.trim() || 'Untitled Recipe';
    const isBuiltIn = activeRecipe.builtIn;
    const saved: PipelineRecipe = {
      ...activeRecipe,
      id: isBuiltIn ? `custom-${uid()}` : activeRecipe.id,
      name: isBuiltIn ? `${cleanName} (Custom)` : cleanName,
      builtIn: false,
      steps: activeRecipe.steps.map((s) => ({ ...s })),
    };
    setCustomRecipes((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
    setActiveRecipe(saved);
    showNotice(`Saved "${saved.name}" to browser storage.`);
  };

  const handleDeleteCustomRecipe = (id: string) => {
    setCustomRecipes((prev) => prev.filter((r) => r.id !== id));
    if (activeRecipe.id === id) {
      selectRecipe(BUILT_IN_RECIPES[0]);
    }
    showNotice('Deleted custom recipe.');
  };

  const handleExportJson = () => {
    const json = exportRecipeJson(activeRecipe);
    const slug = activeRecipe.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    triggerDownload(
      new Blob([json], { type: 'application/json' }),
      `${slug || 'localforge-recipe'}.json`
    );
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseRecipeJson(text);
      setCustomRecipes((prev) => [imported, ...prev]);
      selectRecipe(imported);
      showNotice(`Imported recipe "${imported.name}".`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to import recipe JSON.'
      );
    }
  };

  const addStep = (type: PipelineStep['type']) => {
    const def = STEP_CATALOG.find((c) => c.type === type);
    if (!def) return;
    setActiveRecipe((prev) => ({
      ...prev,
      steps: [...prev.steps, def.createDefault()],
    }));
    setResult(null);
  };

  const updateStep = (stepId: string, patch: Partial<PipelineStep>) => {
    setActiveRecipe((prev) => ({
      ...prev,
      steps: prev.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    }));
  };

  const removeStep = (stepId: string) => {
    setActiveRecipe((prev) => ({
      ...prev,
      steps: prev.steps.filter((s) => s.id !== stepId),
    }));
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    setActiveRecipe((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.steps.length) return prev;
      const next = [...prev.steps];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, steps: next };
    });
  };

  const handleFilesAdded = (files: File[]) => {
    if (files.length === 0) return;
    setInputFiles((prev) => [...prev, ...files]);
    setError(null);
    setResult(null);
  };

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    setResult(null);
    setStepStatuses({});
    setProgress(null);

    try {
      const runRes = await runPipeline(activeRecipe, inputFiles, (evt) => {
        setProgress(evt);
        setStepStatuses((prev) => ({
          ...prev,
          [evt.stepId]: evt.status,
        }));
      });
      setResult(runRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Pipeline execution failed.'
      );
    } finally {
      setRunning(false);
    }
  };

  const handleDownloadAllZip = async () => {
    if (!result || result.outputs.length === 0) return;
    const zipBlob = await bundleOutputsZip(result.outputs);
    const slug = activeRecipe.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    triggerDownload(zipBlob, `${slug || 'localforge-pipeline'}-outputs.zip`);
  };

  const availableSteps = STEP_CATALOG.filter(
    (s) => s.kind === activeRecipe.kind
  );

  const acceptAttr =
    activeRecipe.kind === 'image'
      ? 'image/*,.png,.jpg,.jpeg,.webp'
      : '.pdf,application/pdf';

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      {/* Top Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-[11px] font-medium text-cyan-200">
            <Workflow className="h-3.5 w-3.5 text-cyan-300" />
            <span>Visual Local Pipelines (&ldquo;Recipes&rdquo;)</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">
            Chain Local File Transformations
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Build reusable multi-step image &amp; PDF workflows that execute
            100% locally in browser memory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => createNewRecipe('image')}
            className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200"
          >
            <Plus className="h-3.5 w-3.5 text-purple-300" />
            New Image Recipe
          </button>
          <button
            type="button"
            onClick={() => createNewRecipe('pdf')}
            className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200"
          >
            <Plus className="h-3.5 w-3.5 text-sky-300" />
            New PDF Recipe
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200"
          >
            <FileUp className="h-3.5 w-3.5 text-emerald-300" />
            Import .json
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportJson(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Built-in & Custom Recipes */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                Built-in Recipes ({BUILT_IN_RECIPES.length})
              </h2>
            </div>
            <div className="space-y-2">
              {BUILT_IN_RECIPES.map((r) => {
                const selected = activeRecipe.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectRecipe(r)}
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-cyan-400/50 bg-cyan-500/15 shadow-sm'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">
                        {r.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
                          r.kind === 'image'
                            ? 'bg-purple-500/20 text-purple-200'
                            : 'bg-sky-500/20 text-sky-200'
                        }`}
                      >
                        {r.kind === 'image' ? (
                          <ImageIcon className="h-2.5 w-2.5" />
                        ) : (
                          <FileText className="h-2.5 w-2.5" />
                        )}
                        {r.kind}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {r.description}
                    </p>
                    <div className="mt-2 text-[11px] text-cyan-300/90">
                      {r.steps.length} steps
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Saved Custom Recipes ({customRecipes.length})
            </h2>
            {customRecipes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-3 text-xs text-slate-500">
                Customize any recipe and click <strong>Save Recipe</strong> to
                persist it in your browser&apos;s localStorage.
              </p>
            ) : (
              <div className="space-y-2">
                {customRecipes.map((r) => {
                  const selected = activeRecipe.id === r.id;
                  return (
                    <div
                      key={r.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition-all ${
                        selected
                          ? 'border-cyan-400/50 bg-cyan-500/15'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectRecipe(r)}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">
                            {r.name}
                          </span>
                          <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                            {r.kind}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {r.steps.length} steps
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomRecipe(r.id)}
                        title="Delete custom recipe"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Builder & Runner */}
        <div className="space-y-5 lg:col-span-8">
          {/* Recipe Header & Actions */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      activeRecipe.kind === 'image'
                        ? 'border-purple-400/35 bg-purple-500/15 text-purple-200'
                        : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {activeRecipe.kind} pipeline
                  </span>
                  {activeRecipe.builtIn && (
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] text-slate-300">
                      Built-in Preset
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={activeRecipe.name}
                  onChange={(e) =>
                    setActiveRecipe((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  placeholder="Recipe Name"
                  className="glass-input w-full rounded-xl px-3 py-2 text-base font-semibold text-white"
                />
                <input
                  type="text"
                  value={activeRecipe.description}
                  onChange={(e) =>
                    setActiveRecipe((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Short description of what this pipeline does..."
                  className="glass-input w-full rounded-xl px-3 py-1.5 text-xs text-slate-300"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveRecipe}
                  className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-emerald-200"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Recipe
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-200"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Export .json
                </button>
              </div>
            </div>

            {/* Visual Step Chain */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Pipeline Steps ({activeRecipe.steps.length})
                </h3>
              </div>

              {activeRecipe.steps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                  No steps yet. Add a transformation step below.
                </div>
              ) : (
                <div className="space-y-1">
                  {activeRecipe.steps.map((step, idx) => {
                    const meta = STEP_CATALOG.find((c) => c.type === step.type);
                    const status = stepStatuses[step.id];
                    return (
                      <div key={step.id}>
                        <div
                          className={`rounded-xl border p-3.5 transition-all ${
                            status === 'running'
                              ? 'border-cyan-400/60 bg-cyan-500/15 shadow-[0_0_24px_rgba(34,211,238,0.18)]'
                              : status === 'done'
                                ? 'border-emerald-400/40 bg-emerald-500/10'
                                : 'border-white/12 bg-white/[0.035]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-xs font-bold text-cyan-200">
                                {idx + 1}
                              </span>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-white">
                                    {meta?.label ?? step.type}
                                  </span>
                                  {status === 'running' && (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                                  )}
                                  {status === 'done' && (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {meta?.shortDesc}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0 || running}
                                onClick={() => moveStep(idx, -1)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
                                title="Move up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  idx === activeRecipe.steps.length - 1 ||
                                  running
                                }
                                onClick={() => moveStep(idx, 1)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
                                title="Move down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={running}
                                onClick={() => removeStep(step.id)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30"
                                title="Remove step"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Step-Specific Parameter Controls */}
                          <div className="mt-3 flex flex-wrap items-center gap-3 pl-8 text-xs">
                            {step.type === 'img-resize' && (
                              <label className="flex items-center gap-2 text-slate-300">
                                <span>Max Width (px):</span>
                                <input
                                  type="number"
                                  min={64}
                                  max={8000}
                                  value={step.maxWidth ?? 1600}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      maxWidth: Math.max(
                                        64,
                                        Number(e.target.value) || 1600
                                      ),
                                    })
                                  }
                                  className="glass-input w-24 rounded-lg px-2 py-1 text-xs"
                                />
                              </label>
                            )}

                            {step.type === 'img-convert' && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-300">Format:</span>
                                {(
                                  [
                                    ['image/webp', 'WebP'],
                                    ['image/jpeg', 'JPEG'],
                                    ['image/png', 'PNG'],
                                  ] as const
                                ).map(([fmt, lbl]) => (
                                  <button
                                    key={fmt}
                                    type="button"
                                    onClick={() =>
                                      updateStep(step.id, { format: fmt })
                                    }
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                      (step.format ?? 'image/webp') === fmt
                                        ? 'border-cyan-400/50 bg-cyan-500/20 text-white'
                                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                                    }`}
                                  >
                                    {lbl}
                                  </button>
                                ))}
                              </div>
                            )}

                            {step.type === 'img-compress' && (
                              <label className="flex items-center gap-3 text-slate-300">
                                <span>
                                  Quality:{' '}
                                  <strong className="text-cyan-200">
                                    {Math.round((step.quality ?? 0.8) * 100)}%
                                  </strong>
                                </span>
                                <input
                                  type="range"
                                  min={0.1}
                                  max={1}
                                  step={0.05}
                                  value={step.quality ?? 0.8}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      quality: Number(e.target.value),
                                    })
                                  }
                                  className="glass-slider w-36"
                                />
                              </label>
                            )}

                            {step.type === 'img-to-pdf' && (
                              <div className="flex flex-wrap items-center gap-3 text-slate-300">
                                <div className="flex items-center gap-1.5">
                                  <span>Page:</span>
                                  {(['fit', 'a4', 'letter'] as const).map(
                                    (sz) => (
                                      <button
                                        key={sz}
                                        type="button"
                                        onClick={() =>
                                          updateStep(step.id, { pageSize: sz })
                                        }
                                        className={`rounded-lg border px-2 py-0.5 text-[11px] uppercase ${
                                          (step.pageSize ?? 'a4') === sz
                                            ? 'border-cyan-400/50 bg-cyan-500/20 text-white'
                                            : 'border-white/10 bg-white/[0.04] text-slate-300'
                                        }`}
                                      >
                                        {sz}
                                      </button>
                                    )
                                  )}
                                </div>
                                <label className="flex items-center gap-1.5">
                                  <span>Margin (pt):</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={step.marginPt ?? 24}
                                    onChange={(e) =>
                                      updateStep(step.id, {
                                        marginPt: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      })
                                    }
                                    className="glass-input w-16 rounded-lg px-2 py-0.5 text-xs"
                                  />
                                </label>
                              </div>
                            )}

                            {step.type === 'pdf-rotate' && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-300">Angle:</span>
                                {([90, 180, 270] as const).map((deg) => (
                                  <button
                                    key={deg}
                                    type="button"
                                    onClick={() =>
                                      updateStep(step.id, { angle: deg })
                                    }
                                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                      (step.angle ?? 90) === deg
                                        ? 'border-sky-400/50 bg-sky-500/20 text-white'
                                        : 'border-white/10 bg-white/[0.04] text-slate-300'
                                    }`}
                                  >
                                    {deg}&deg;
                                  </button>
                                ))}
                              </div>
                            )}

                            {step.type === 'pdf-watermark' && (
                              <div className="flex flex-wrap items-center gap-2.5 text-slate-300">
                                <input
                                  type="text"
                                  value={step.watermarkText ?? 'CONFIDENTIAL'}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      watermarkText: e.target.value,
                                    })
                                  }
                                  placeholder="Watermark text"
                                  className="glass-input w-44 rounded-lg px-2.5 py-1 text-xs"
                                />
                                <select
                                  value={step.watermarkPosition ?? 'diagonal'}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      watermarkPosition: e.target
                                        .value as PipelineStep['watermarkPosition'],
                                    })
                                  }
                                  className="glass-input rounded-lg px-2 py-1 text-xs"
                                >
                                  <option value="diagonal">Diagonal</option>
                                  <option value="bottom-right">
                                    Bottom Right
                                  </option>
                                  <option value="top-center">Top Center</option>
                                  <option value="bottom-center">
                                    Bottom Center
                                  </option>
                                </select>
                                <label className="flex items-center gap-1.5">
                                  <span>
                                    Opacity{' '}
                                    {Math.round(
                                      (step.watermarkOpacity ?? 0.25) * 100
                                    )}
                                    %
                                  </span>
                                  <input
                                    type="range"
                                    min={0.08}
                                    max={0.85}
                                    step={0.05}
                                    value={step.watermarkOpacity ?? 0.25}
                                    onChange={(e) =>
                                      updateStep(step.id, {
                                        watermarkOpacity: Number(e.target.value),
                                      })
                                    }
                                    className="glass-slider w-20"
                                  />
                                </label>
                              </div>
                            )}

                            {step.type === 'pdf-compress' && (
                              <label className="flex items-center gap-2 text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={step.stripMetadata ?? true}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      stripMetadata: e.target.checked,
                                    })
                                  }
                                  className="h-3.5 w-3.5 accent-cyan-400"
                                />
                                <span>
                                  Strip Author / Creator / Producer metadata
                                </span>
                              </label>
                            )}
                          </div>
                        </div>

                        {idx < activeRecipe.steps.length - 1 && (
                          <div className="flex justify-center py-0.5 text-slate-600">
                            <ArrowDown className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Step Bar */}
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-4">
                <span className="mr-1 text-[11px] font-medium text-slate-400">
                  Add Step:
                </span>
                {availableSteps.map((s) => (
                  <button
                    key={s.type}
                    type="button"
                    disabled={running}
                    onClick={() => addStep(s.type)}
                    className="glass-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-200 disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3 text-cyan-300" />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Input Files Drop & Run Panel */}
          <div className="glass-panel rounded-2xl p-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFilesAdded(Array.from(e.dataTransfer.files));
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`cursor-pointer rounded-xl border border-dashed p-5 text-center transition-all ${
                dragging
                  ? 'border-cyan-400 bg-cyan-500/15'
                  : 'border-white/20 bg-white/[0.02] hover:border-white/35'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={acceptAttr}
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files
                    ? Array.from(e.target.files)
                    : [];
                  handleFilesAdded(files);
                  e.target.value = '';
                }}
              />
              <UploadCloud className="mx-auto h-7 w-7 text-cyan-300" />
              <p className="mt-2 text-sm font-medium text-white">
                Drop{' '}
                {activeRecipe.kind === 'image'
                  ? 'PNG / JPG / WebP images'
                  : 'PDF files'}{' '}
                here to run &ldquo;{activeRecipe.name}&rdquo;
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Or click to browse local files &middot; Processed 100% in RAM
              </p>
            </div>

            {inputFiles.length > 0 && (
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {inputFiles.length} file{inputFiles.length === 1 ? '' : 's'}{' '}
                    queued (
                    {formatBytes(
                      inputFiles.reduce((acc, f) => acc + f.size, 0)
                    )}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={() => setInputFiles([])}
                    className="text-rose-300 hover:underline"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {inputFiles.map((f, i) => (
                    <span
                      key={`${f.name}-${i}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1 text-xs text-slate-200"
                    >
                      <span className="max-w-[180px] truncate">{f.name}</span>
                      <span className="text-[10px] text-slate-400">
                        {formatBytes(f.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setInputFiles((prev) =>
                            prev.filter((_, idx) => idx !== i)
                          )
                        }
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={
                  running ||
                  inputFiles.length === 0 ||
                  activeRecipe.steps.length === 0
                }
                onClick={() => void handleRun()}
                className="glass-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                {running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Pipeline...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Run Recipe ({activeRecipe.steps.length} steps)
                  </>
                )}
              </button>

              {progress && (
                <div className="min-w-[200px] flex-1">
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span className="truncate">{progress.message}</span>
                    <span>{progress.percent}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-all duration-300"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            {/* Output Results */}
            {result && (
              <div className="mt-5 rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.07] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      Pipeline Completed in {result.durationMs} ms
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {formatBytes(result.totalInputBytes)} &rarr;{' '}
                      {formatBytes(result.totalOutputBytes)} (
                      {calcSavingsPercent(
                        result.totalInputBytes,
                        result.totalOutputBytes
                      ) >= 0
                        ? `${calcSavingsPercent(result.totalInputBytes, result.totalOutputBytes)}% smaller`
                        : `${Math.abs(calcSavingsPercent(result.totalInputBytes, result.totalOutputBytes))}% larger`}
                      ) &middot; {result.outputs.length} output file
                      {result.outputs.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  {result.outputs.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => void handleDownloadAllZip()}
                      className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                    >
                      <FolderArchive className="h-4 w-4" />
                      Download All (.zip)
                    </button>
                  ) : (
                    result.outputs[0] && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            result.outputs[0].blob,
                            result.outputs[0].name
                          )
                        }
                        className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Download className="h-4 w-4" />
                        Download {result.outputs[0].name}
                      </button>
                    )
                  )}
                </div>

                {/* Output File List */}
                <div className="mt-3 space-y-1.5">
                  {result.outputs.map((out, i) => (
                    <div
                      key={`${out.name}-${i}`}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-slate-200">
                        {out.name}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400">
                          {formatBytes(out.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => triggerDownload(out.blob, out.name)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] text-sky-200 hover:bg-white/12"
                        >
                          <Download className="h-3 w-3" />
                          Save
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Step Logs */}
                <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-[11px] text-slate-300">
                  {result.logs.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
