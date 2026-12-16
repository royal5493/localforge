import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  AlertCircle,
} from 'lucide-react';
import type {
  CodeDocFormat,
  DocsTab,
  SpreadsheetSheet,
} from '../types/studio';
import {
  copyToClipboard,
  formatBytes,
  isDocxFile,
  isJsonFile,
  isMarkdownFile,
  isSpreadsheetFile,
  isYamlFile,
  stripExtension,
  triggerDownload,
} from '../utils/format';
import {
  convertDocxFile,
  convertJsonToYaml,
  convertYamlToJson,
  exportSheetToCsv,
  exportSheetToJson,
  exportSheetsToXlsx,
  parseSpreadsheetFile,
  renderMarkdownToHtml,
  validateAndFormatJson,
  validateAndFormatYaml,
  wrapStandaloneHtml,
  type DocxConversionResult,
} from '../utils/docsEngine';

interface DocsStudioProps {
  pendingFiles: File[];
  onConsumePendingFiles: () => void;
}

const SAMPLE_SHEET: SpreadsheetSheet = {
  name: 'Budget',
  headers: ['Item', 'Category', 'Quantity', 'Unit Cost', 'Status'],
  rows: [
    ['LocalForge Pro', 'Software', '1', '$0', '100% Local'],
    ['Privacy Audit', 'Security', '4', '$0', 'Verified'],
    ['Offline Sync', 'PWA', '1', '$0', 'Active'],
  ],
};

const SAMPLE_JSON = `{
  "app": "LocalForge",
  "version": "0.2.0",
  "privacy": {
    "uploads": 0,
    "clientSide": true,
    "offlineReady": true
  },
  "studios": ["PDF", "Image", "Docs & Data", "Media"]
}`;

const SAMPLE_MARKDOWN = `# LocalForge Markdown Studio

Everything renders **100% locally** in your browser with zero uploads.

## Key Features
- Live split-pane preview
- Instant export to \`.md\` or standalone \`.html\`
- Full **GFM** tables, task lists & code blocks

| Studio | Engine | Uploads |
| :--- | :--- | :--- |
| PDF | pdf-lib + pdfjs | 0 B |
| Docs | SheetJS + Mammoth | 0 B |
| Media | Web Audio + Canvas | 0 B |

> Privacy is not an option — it is the architecture.
`;

export function DocsStudio({
  pendingFiles,
  onConsumePendingFiles,
}: DocsStudioProps) {
  const [activeTab, setActiveTab] = useState<DocsTab>('spreadsheet');
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Spreadsheet state
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([SAMPLE_SHEET]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [sheetFileName, setSheetFileName] = useState('sample-budget.csv');
  const [sheetSearch, setSheetSearch] = useState('');

  // Code / JSON / YAML / Markdown state
  const [codeFormat, setCodeFormat] = useState<CodeDocFormat>('json');
  const [codeText, setCodeText] = useState<string>(SAMPLE_JSON);
  const [codeFileName, setCodeFileName] = useState<string>('config.json');
  const [codeStatus, setCodeStatus] = useState<{
    valid: boolean;
    message: string;
  }>({ valid: true, message: 'Valid JSON' });

  // DOCX state
  const [docxFileName, setDocxFileName] = useState<string>('');
  const [docxFileSize, setDocxFileSize] = useState<number>(0);
  const [docxResult, setDocxResult] = useState<DocxConversionResult | null>(
    null
  );
  const [docxView, setDocxView] = useState<'html' | 'markdown' | 'text'>(
    'html'
  );
  const [docxBusy, setDocxBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeSheet = sheets[activeSheetIdx] ?? sheets[0];

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } else {
      setError('Clipboard access was denied by the browser.');
    }
  };

  const handleLoadFiles = async (files: File[]) => {
    setError(null);
    const file = files[0];
    if (!file) return;

    try {
      if (isSpreadsheetFile(file)) {
        const parsed = await parseSpreadsheetFile(file);
        setSheets(parsed);
        setActiveSheetIdx(0);
        setSheetFileName(file.name);
        setSheetSearch('');
        setActiveTab('spreadsheet');
      } else if (isDocxFile(file)) {
        setActiveTab('docx');
        setDocxBusy(true);
        try {
          const res = await convertDocxFile(file);
          setDocxResult(res);
          setDocxFileName(file.name);
          setDocxFileSize(file.size);
        } finally {
          setDocxBusy(false);
        }
      } else if (isJsonFile(file)) {
        const txt = await file.text();
        setCodeFormat('json');
        setCodeText(txt);
        setCodeFileName(file.name);
        const check = validateAndFormatJson(txt);
        setCodeStatus({
          valid: check.valid,
          message: check.valid ? 'Valid JSON' : (check.error ?? 'Invalid JSON'),
        });
        setActiveTab('code');
      } else if (isYamlFile(file)) {
        const txt = await file.text();
        setCodeFormat('yaml');
        setCodeText(txt);
        setCodeFileName(file.name);
        const check = validateAndFormatYaml(txt);
        setCodeStatus({
          valid: check.valid,
          message: check.valid ? 'Valid YAML' : (check.error ?? 'Invalid YAML'),
        });
        setActiveTab('code');
      } else if (isMarkdownFile(file)) {
        const txt = await file.text();
        setCodeFormat('markdown');
        setCodeText(txt);
        setCodeFileName(file.name);
        setCodeStatus({ valid: true, message: 'Live Markdown Preview' });
        setActiveTab('code');
      } else {
        setError(
          'Unsupported document type. Drop .csv, .xlsx, .xls, .json, .yaml, .yml, .md, or .docx.'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to parse document.'
      );
    }
  };

  // Auto-load files routed from the universal DropZone
  useEffect(() => {
    if (pendingFiles.length > 0) {
      void handleLoadFiles(pendingFiles);
      onConsumePendingFiles();
    }
  }, [pendingFiles]);

  /* ---------------- Spreadsheet Helpers ---------------- */
  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    const q = sheetSearch.trim().toLowerCase();
    return activeSheet.rows
      .map((cells, originalIndex) => ({ cells, originalIndex }))
      .filter(({ cells }) =>
        q === '' ? true : cells.some((c) => c.toLowerCase().includes(q))
      );
  }, [activeSheet, sheetSearch]);

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    setSheets((prev) =>
      prev.map((s, sIdx) => {
        if (sIdx !== activeSheetIdx) return s;
        const nextRows = s.rows.map((r, rIdx) =>
          rIdx === rowIdx ? r.map((c, cIdx) => (cIdx === colIdx ? value : c)) : r
        );
        return { ...s, rows: nextRows };
      })
    );
  };

  const updateHeader = (colIdx: number, value: string) => {
    setSheets((prev) =>
      prev.map((s, sIdx) => {
        if (sIdx !== activeSheetIdx) return s;
        const nextHeaders = s.headers.map((h, i) => (i === colIdx ? value : h));
        return { ...s, headers: nextHeaders };
      })
    );
  };

  const addRow = () => {
    setSheets((prev) =>
      prev.map((s, sIdx) =>
        sIdx === activeSheetIdx
          ? { ...s, rows: [...s.rows, Array(s.headers.length).fill('')] }
          : s
      )
    );
  };

  const addColumn = () => {
    setSheets((prev) =>
      prev.map((s, sIdx) =>
        sIdx === activeSheetIdx
          ? {
              ...s,
              headers: [...s.headers, `Column ${s.headers.length + 1}`],
              rows: s.rows.map((r) => [...r, '']),
            }
          : s
      )
    );
  };

  const deleteRow = (rowIdx: number) => {
    setSheets((prev) =>
      prev.map((s, sIdx) =>
        sIdx === activeSheetIdx
          ? { ...s, rows: s.rows.filter((_, idx) => idx !== rowIdx) }
          : s
      )
    );
  };

  /* ---------------- Code / Markdown Helpers ---------------- */
  const handleCodeChange = (next: string) => {
    setCodeText(next);
    if (codeFormat === 'json') {
      const check = validateAndFormatJson(next);
      setCodeStatus({
        valid: check.valid,
        message: check.valid ? 'Valid JSON' : (check.error ?? 'Invalid JSON'),
      });
    } else if (codeFormat === 'yaml') {
      const check = validateAndFormatYaml(next);
      setCodeStatus({
        valid: check.valid,
        message: check.valid ? 'Valid YAML' : (check.error ?? 'Invalid YAML'),
      });
    } else {
      setCodeStatus({ valid: true, message: 'Live Markdown Preview' });
    }
  };

  const switchCodeFormat = (target: CodeDocFormat) => {
    setError(null);
    setCodeFormat(target);
    if (target === 'markdown') {
      if (codeText.trim() === SAMPLE_JSON.trim()) {
        setCodeText(SAMPLE_MARKDOWN);
        setCodeFileName('document.md');
      }
      setCodeStatus({ valid: true, message: 'Live Markdown Preview' });
    } else if (target === 'json') {
      const check = validateAndFormatJson(codeText);
      setCodeStatus({
        valid: check.valid,
        message: check.valid ? 'Valid JSON' : (check.error ?? 'Invalid JSON'),
      });
    } else {
      const check = validateAndFormatYaml(codeText);
      setCodeStatus({
        valid: check.valid,
        message: check.valid ? 'Valid YAML' : (check.error ?? 'Invalid YAML'),
      });
    }
  };

  const handlePrettify = () => {
    setError(null);
    if (codeFormat === 'json') {
      const res = validateAndFormatJson(codeText, false);
      if (res.valid && res.formatted !== undefined) {
        setCodeText(res.formatted);
        setCodeStatus({ valid: true, message: 'Prettified JSON' });
      } else {
        setCodeStatus({ valid: false, message: res.error ?? 'Invalid JSON' });
      }
    } else if (codeFormat === 'yaml') {
      const res = validateAndFormatYaml(codeText);
      if (res.valid && res.formatted !== undefined) {
        setCodeText(res.formatted);
        setCodeStatus({ valid: true, message: 'Formatted YAML' });
      } else {
        setCodeStatus({ valid: false, message: res.error ?? 'Invalid YAML' });
      }
    }
  };

  const handleMinify = () => {
    setError(null);
    if (codeFormat === 'json') {
      const res = validateAndFormatJson(codeText, true);
      if (res.valid && res.formatted !== undefined) {
        setCodeText(res.formatted);
        setCodeStatus({ valid: true, message: 'Minified JSON' });
      } else {
        setCodeStatus({ valid: false, message: res.error ?? 'Invalid JSON' });
      }
    }
  };

  const handleConvertJsonYaml = () => {
    setError(null);
    try {
      if (codeFormat === 'json') {
        const out = convertJsonToYaml(codeText);
        setCodeFormat('yaml');
        setCodeText(out);
        setCodeFileName(`${stripExtension(codeFileName)}.yaml`);
        setCodeStatus({ valid: true, message: 'Converted JSON → YAML' });
      } else if (codeFormat === 'yaml') {
        const out = convertYamlToJson(codeText, false);
        setCodeFormat('json');
        setCodeText(out);
        setCodeFileName(`${stripExtension(codeFileName)}.json`);
        setCodeStatus({ valid: true, message: 'Converted YAML → JSON' });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Conversion failed due to syntax error.'
      );
    }
  };

  const markdownHtml = useMemo(
    () => (codeFormat === 'markdown' ? renderMarkdownToHtml(codeText) : ''),
    [codeFormat, codeText]
  );

  return (
    <section
      className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) void handleLoadFiles(files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls,.json,.yaml,.yml,.md,.markdown,.docx"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) void handleLoadFiles(files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top Studio Bar */}
      <div className="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['spreadsheet', 'CSV / Excel Editor', FileSpreadsheet],
              ['code', 'JSON / YAML / Markdown', FileCode2],
              ['docx', 'DOCX Converter', FileText],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setError(null);
                }}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-emerald-500/30 to-teal-500/30 text-white border border-emerald-400/35 shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-emerald-300" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-emerald-200"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          <span>Open Local Doc / Sheet</span>
        </button>
      </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{error}</span>
        </div>
      )}

      {/* ====================================================================
          TAB 1: CSV / EXCEL SPREADSHEET EDITOR
         ==================================================================== */}
      {activeTab === 'spreadsheet' && activeSheet && (
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                {sheetFileName}
              </h2>
              <p className="text-xs text-slate-400">
                {activeSheet.rows.length} rows &times; {activeSheet.headers.length}{' '}
                columns &middot; Click any header or cell to edit inline
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                  placeholder="Filter rows…"
                  className="glass-input rounded-xl py-1.5 pl-8 pr-3 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={addRow}
                className="glass-btn-secondary flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs text-slate-200"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-300" />
                <span>Row</span>
              </button>
              <button
                type="button"
                onClick={addColumn}
                className="glass-btn-secondary flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs text-slate-200"
              >
                <Plus className="h-3.5 w-3.5 text-sky-300" />
                <span>Col</span>
              </button>
            </div>
          </div>

          {/* Sheet Selector (if multi-sheet workbook) */}
          {sheets.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              {sheets.map((s, idx) => (
                <button
                  key={`${s.name}-${idx}`}
                  type="button"
                  onClick={() => setActiveSheetIdx(idx)}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                    idx === activeSheetIdx
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          {/* Editable Liquid Glass Table */}
          <div className="max-h-[480px] overflow-auto rounded-2xl border border-white/12 bg-slate-950/55">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-md">
                <tr className="border-b border-white/12">
                  <th className="w-10 px-2.5 py-2.5 text-center font-medium text-slate-500">
                    #
                  </th>
                  {activeSheet.headers.map((header, colIdx) => (
                    <th
                      key={colIdx}
                      className="min-w-[130px] border-l border-white/[0.08] p-1"
                    >
                      <input
                        type="text"
                        value={header}
                        onChange={(e) => updateHeader(colIdx, e.target.value)}
                        className="w-full rounded-lg bg-transparent px-2 py-1.5 font-semibold text-emerald-200 focus:bg-white/[0.06] focus:outline-none"
                      />
                    </th>
                  ))}
                  <th className="w-10 border-l border-white/[0.08] px-2 text-center text-slate-500">
                    &times;
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(({ cells, originalIndex }) => (
                  <tr
                    key={originalIndex}
                    className="border-b border-white/[0.06] transition hover:bg-white/[0.03]"
                  >
                    <td className="px-2.5 py-1.5 text-center font-mono text-[11px] text-slate-500">
                      {originalIndex + 1}
                    </td>
                    {activeSheet.headers.map((_, colIdx) => (
                      <td
                        key={colIdx}
                        className="border-l border-white/[0.06] p-0.5"
                      >
                        <input
                          type="text"
                          value={cells[colIdx] ?? ''}
                          onChange={(e) =>
                            updateCell(originalIndex, colIdx, e.target.value)
                          }
                          className="w-full rounded bg-transparent px-2 py-1.5 text-slate-100 focus:bg-sky-500/15 focus:outline-none"
                        />
                      </td>
                    ))}
                    <td className="border-l border-white/[0.06] px-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => deleteRow(originalIndex)}
                        className="rounded-md p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                        title="Delete row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={activeSheet.headers.length + 2}
                      className="py-10 text-center text-slate-400"
                    >
                      No rows match &ldquo;{sheetSearch}&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Export Actions */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              Drop any <span className="text-emerald-300">.csv</span>,{' '}
              <span className="text-emerald-300">.xlsx</span>, or{' '}
              <span className="text-emerald-300">.xls</span> file anywhere to
              replace the table.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    exportSheetToCsv(activeSheet),
                    `${stripExtension(sheetFileName)}.csv`
                  )
                }
                className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-emerald-300" />
                <span>Export .CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    exportSheetsToXlsx(sheets),
                    `${stripExtension(sheetFileName)}.xlsx`
                  )
                }
                className="glass-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .XLSX</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    exportSheetToJson(activeSheet),
                    `${stripExtension(sheetFileName)}.json`
                  )
                }
                className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-100"
              >
                <Code2 className="h-3.5 w-3.5 text-sky-300" />
                <span>Export .JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: JSON / YAML / MARKDOWN STUDIO
         ==================================================================== */}
      {activeTab === 'code' && (
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          {/* Toolbar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-black/25 p-1">
              {(['json', 'yaml', 'markdown'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => switchCodeFormat(fmt)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium uppercase tracking-wide transition ${
                    codeFormat === fmt
                      ? 'bg-emerald-500/25 text-white border border-emerald-400/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {codeFormat !== 'markdown' && (
                <>
                  <button
                    type="button"
                    onClick={handlePrettify}
                    className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                    <span>Prettify</span>
                  </button>
                  {codeFormat === 'json' && (
                    <button
                      type="button"
                      onClick={handleMinify}
                      className="glass-btn-secondary rounded-xl px-3 py-1.5 text-xs text-slate-200"
                    >
                      Minify
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleConvertJsonYaml}
                    className="glass-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>
                      {codeFormat === 'json' ? 'Convert → YAML' : 'Convert → JSON'}
                    </span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleCopy(codeText, 'code')}
                className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-slate-200"
              >
                {copiedKey === 'code' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'code' ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const ext =
                    codeFormat === 'json'
                      ? 'json'
                      : codeFormat === 'yaml'
                        ? 'yaml'
                        : 'md';
                  triggerDownload(
                    new Blob([codeText], { type: 'text/plain;charset=utf-8' }),
                    `${stripExtension(codeFileName)}.${ext}`
                  );
                }}
                className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-slate-200"
              >
                <Download className="h-3.5 w-3.5 text-emerald-300" />
                <span>
                  .{codeFormat === 'markdown' ? 'MD' : codeFormat.toUpperCase()}
                </span>
              </button>

              {codeFormat === 'markdown' && (
                <button
                  type="button"
                  onClick={() => {
                    const html = wrapStandaloneHtml(
                      stripExtension(codeFileName),
                      markdownHtml
                    );
                    triggerDownload(
                      new Blob([html], { type: 'text/html;charset=utf-8' }),
                      `${stripExtension(codeFileName)}.html`
                    );
                  }}
                  className="glass-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export HTML</span>
                </button>
              )}
            </div>
          </div>

          {/* Validation Bar */}
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-mono text-slate-400">{codeFileName}</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                codeStatus.valid
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
              }`}
            >
              {codeStatus.valid ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <AlertCircle className="h-3 w-3" />
              )}
              <span className="max-w-md truncate">{codeStatus.message}</span>
            </span>
          </div>

          {/* Editor / Split Preview */}
          <div
            className={`grid gap-4 ${
              codeFormat === 'markdown'
                ? 'grid-cols-1 lg:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            <textarea
              value={codeText}
              onChange={(e) => handleCodeChange(e.target.value)}
              spellCheck={false}
              rows={20}
              className="glass-input w-full resize-y rounded-2xl p-4 font-mono text-xs leading-relaxed text-sky-100"
              placeholder={`Paste or drop a .${codeFormat} file here…`}
            />

            {codeFormat === 'markdown' && (
              <div className="h-[460px] overflow-auto rounded-2xl border border-white/12 bg-slate-950/60 p-5">
                <div
                  className="prose-glass text-sm leading-relaxed text-slate-200"
                  dangerouslySetInnerHTML={{ __html: markdownHtml }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: DOCX VIEWER & CONVERTER
         ==================================================================== */}
      {activeTab === 'docx' && (
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          {!docxResult ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={docxBusy}
              className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] py-16 text-center transition hover:border-emerald-400/50 hover:bg-emerald-500/[0.05]"
            >
              <FileText className="h-10 w-10 text-emerald-300/80" />
              <p className="mt-3 text-sm font-medium text-white">
                {docxBusy
                  ? 'Converting DOCX locally…'
                  : 'Drop a .docx Word document here or click to select'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Powered by Mammoth.js &mdash; converts locally to clean HTML,
                Markdown, or plain text
              </p>
            </button>
          ) : (
            <div>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {docxFileName}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {formatBytes(docxFileSize)} &middot; Converted 100% locally
                    in browser memory
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-black/25 p-1">
                    {(
                      [
                        ['html', 'HTML Preview'],
                        ['markdown', 'Markdown'],
                        ['text', 'Plain Text'],
                      ] as const
                    ).map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setDocxView(v)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          docxView === v
                            ? 'bg-emerald-500/25 text-white border border-emerald-400/40'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const content =
                        docxView === 'html'
                          ? docxResult.html
                          : docxView === 'markdown'
                            ? docxResult.markdown
                            : docxResult.plainText;
                      void handleCopy(content, 'docx');
                    }}
                    className="glass-btn-secondary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                  >
                    {copiedKey === 'docx' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === 'docx' ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const base = stripExtension(docxFileName);
                      if (docxView === 'html') {
                        const html = wrapStandaloneHtml(base, docxResult.html);
                        triggerDownload(
                          new Blob([html], { type: 'text/html;charset=utf-8' }),
                          `${base}.html`
                        );
                      } else if (docxView === 'markdown') {
                        triggerDownload(
                          new Blob([docxResult.markdown], {
                            type: 'text/markdown;charset=utf-8',
                          }),
                          `${base}.md`
                        );
                      } else {
                        triggerDownload(
                          new Blob([docxResult.plainText], {
                            type: 'text/plain;charset=utf-8',
                          }),
                          `${base}.txt`
                        );
                      }
                    }}
                    className="glass-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      Download .
                      {docxView === 'html'
                        ? 'HTML'
                        : docxView === 'markdown'
                          ? 'MD'
                          : 'TXT'}
                    </span>
                  </button>
                </div>
              </div>

              {docxView === 'html' ? (
                <div className="max-h-[520px] overflow-auto rounded-2xl border border-white/12 bg-slate-950/60 p-6">
                  <div
                    className="prose-glass text-sm leading-relaxed text-slate-200"
                    dangerouslySetInnerHTML={{ __html: docxResult.html }}
                  />
                </div>
              ) : (
                <textarea
                  readOnly
                  rows={20}
                  value={
                    docxView === 'markdown'
                      ? docxResult.markdown
                      : docxResult.plainText
                  }
                  className="glass-input w-full rounded-2xl p-4 font-mono text-xs leading-relaxed text-slate-200"
                />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
