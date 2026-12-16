import * as XLSX from 'xlsx';
import * as yaml from 'js-yaml';
import { marked } from 'marked';
import mammoth from 'mammoth';
import type { SpreadsheetSheet } from '../types/studio';

/* ==========================================================================
   1. SPREADSHEET ENGINE (CSV / XLSX / XLS via SheetJS)
   ========================================================================== */

export async function parseSpreadsheetFile(
  file: File
): Promise<SpreadsheetSheet[]> {
  if (file.size === 0) {
    return [
      {
        name: 'Sheet1',
        headers: ['Column A', 'Column B', 'Column C'],
        rows: [['', '', '']],
      },
    ];
  }
  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array' });
  } catch {
    throw new Error(
      `"${file.name}" could not be parsed as a valid CSV or Excel spreadsheet.`
    );
  }

  const sheets: SpreadsheetSheet[] = workbook.SheetNames.map((name) => {
    const ws = workbook.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    if (aoa.length === 0) {
      return {
        name,
        headers: ['Column A', 'Column B', 'Column C'],
        rows: [['', '', '']],
      };
    }

    const maxCols = Math.max(
      1,
      ...aoa.map((r) => (Array.isArray(r) ? r.length : 0))
    );

    const rawHeader = Array.isArray(aoa[0]) ? aoa[0] : [];
    const headers = Array.from({ length: maxCols }, (_, i) => {
      const val = rawHeader[i];
      const str = val === undefined || val === null ? '' : String(val).trim();
      return str || `Column ${i + 1}`;
    });

    const rows = aoa.slice(1).map((r) => {
      const arr = Array.isArray(r) ? r : [];
      return Array.from({ length: maxCols }, (_, i) => {
        const val = arr[i];
        return val === undefined || val === null ? '' : String(val);
      });
    });

    return {
      name,
      headers,
      rows: rows.length > 0 ? rows : [Array(maxCols).fill('')],
    };
  });

  return sheets.length > 0
    ? sheets
    : [
        {
          name: 'Sheet1',
          headers: ['Column A', 'Column B', 'Column C'],
          rows: [['', '', '']],
        },
      ];
}

export function exportSheetToCsv(sheet: SpreadsheetSheet): Blob {
  const aoa = [sheet.headers, ...sheet.rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const csv = XLSX.utils.sheet_to_csv(ws);
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}

export function exportSheetsToXlsx(sheets: SpreadsheetSheet[]): Blob {
  const wb = XLSX.utils.book_new();
  sheets.forEach((sheet, idx) => {
    const aoa = [sheet.headers, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const safeName = (sheet.name || `Sheet${idx + 1}`).slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function exportSheetToJson(sheet: SpreadsheetSheet): Blob {
  const objects = sheet.rows.map((row) => {
    const obj: Record<string, string> = {};
    sheet.headers.forEach((h, i) => {
      obj[h || `col_${i + 1}`] = row[i] ?? '';
    });
    return obj;
  });
  return new Blob([JSON.stringify(objects, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
}

/* ==========================================================================
   2. JSON / YAML / MARKDOWN ENGINE
   ========================================================================== */

export function validateAndFormatJson(
  text: string,
  minify = false
): { valid: boolean; formatted?: string; error?: string } {
  try {
    const parsed = JSON.parse(text);
    const formatted = minify
      ? JSON.stringify(parsed)
      : JSON.stringify(parsed, null, 2);
    return { valid: true, formatted };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function validateAndFormatYaml(
  text: string
): { valid: boolean; formatted?: string; error?: string } {
  try {
    if (!text.trim()) {
      return { valid: true, formatted: '' };
    }
    const parsed = yaml.load(text);
    const formatted =
      parsed === undefined
        ? ''
        : yaml.dump(parsed, {
            indent: 2,
            lineWidth: 100,
            noRefs: true,
          });
    return { valid: true, formatted };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid YAML syntax.',
    };
  }
}

export function convertJsonToYaml(text: string): string {
  const parsed = JSON.parse(text);
  return yaml.dump(parsed, { indent: 2, lineWidth: 100, noRefs: true });
}

export function convertYamlToJson(text: string, minify = false): string {
  if (!text.trim()) return 'null';
  const parsed = yaml.load(text);
  const safeVal = parsed === undefined ? null : parsed;
  return minify ? JSON.stringify(safeVal) : JSON.stringify(safeVal, null, 2);
}

export function sanitizeHtmlBasic(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<(object|embed)[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed)[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript:/gi, '');
}

export function renderMarkdownToHtml(markdown: string): string {
  const raw = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: true,
  }) as string;
  return sanitizeHtmlBasic(raw);
}

export function wrapStandaloneHtml(title: string, bodyHtml: string): string {
  const safeTitle = title.replace(/[<>&"]/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      max-width: 820px;
      margin: 40px auto;
      padding: 0 24px;
      line-height: 1.65;
      color: #0f172a;
      background: #ffffff;
    }
    pre { background: #0f172a; color: #e2e8f0; padding: 14px 16px; border-radius: 10px; overflow-x: auto; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; }
    blockquote { border-left: 3px solid #38bdf8; margin: 16px 0; padding: 4px 16px; color: #475569; }
    table { border-collapse: collapse; width: 100%; margin: 16px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background: #f1f5f9; }
    img { max-width: 100%; border-radius: 8px; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

/* ==========================================================================
   3. DOCX CONVERTER (via mammoth)
   ========================================================================== */

export interface DocxConversionResult {
  html: string;
  markdown: string;
  plainText: string;
  warnings: string[];
}

function htmlToSimpleMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent ?? '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const children = Array.from(el.childNodes).map(walk).join('');

    switch (tag) {
      case 'h1':
        return `# ${children.trim()}\n\n`;
      case 'h2':
        return `## ${children.trim()}\n\n`;
      case 'h3':
        return `### ${children.trim()}\n\n`;
      case 'h4':
        return `#### ${children.trim()}\n\n`;
      case 'h5':
        return `##### ${children.trim()}\n\n`;
      case 'h6':
        return `###### ${children.trim()}\n\n`;
      case 'p':
        return children.trim() ? `${children.trim()}\n\n` : '';
      case 'br':
        return '\n';
      case 'strong':
      case 'b':
        return `**${children}**`;
      case 'em':
      case 'i':
        return `*${children}*`;
      case 'code':
        return `\`${children}\``;
      case 'pre':
        return `\`\`\`\n${children.trim()}\n\`\`\`\n\n`;
      case 'blockquote':
        return (
          children
            .trim()
            .split('\n')
            .map((line) => `> ${line}`)
            .join('\n') + '\n\n'
        );
      case 'ul':
        return `${children}\n`;
      case 'ol':
        return `${children}\n`;
      case 'li': {
        const parentTag = el.parentElement?.tagName.toLowerCase();
        if (parentTag === 'ol') {
          const idx =
            Array.from(el.parentElement?.children ?? []).indexOf(el) + 1;
          return `${idx}. ${children.trim()}\n`;
        }
        return `- ${children.trim()}\n`;
      }
      case 'a': {
        const href = el.getAttribute('href') ?? '';
        return href ? `[${children}](${href})` : children;
      }
      case 'tr':
        return `| ${Array.from(el.children)
          .map((c) => walk(c).trim().replace(/\n+/g, ' '))
          .join(' | ')} |\n`;
      case 'table': {
        const rows = Array.from(el.querySelectorAll('tr'));
        if (rows.length === 0) return '';
        const firstCols = rows[0].children.length;
        const lines = rows.map((r) => walk(r).trim());
        const sep = `| ${Array(Math.max(1, firstCols)).fill('---').join(' | ')} |`;
        return `${lines[0]}\n${sep}\n${lines.slice(1).join('\n')}\n\n`;
      }
      default:
        return children;
    }
  };

  return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim();
}

export async function convertDocxFile(
  file: File
): Promise<DocxConversionResult> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes) and cannot be converted.`);
  }
  const arrayBuffer = await file.arrayBuffer();
  try {
    const [htmlRes, textRes] = await Promise.all([
      mammoth.convertToHtml({ arrayBuffer }),
      mammoth.extractRawText({ arrayBuffer }),
    ]);

    const cleanHtml = sanitizeHtmlBasic(htmlRes.value);
    const markdown = htmlToSimpleMarkdown(cleanHtml);
    const warnings = htmlRes.messages.map((m) => m.message);

    return {
      html: cleanHtml,
      markdown,
      plainText: textRes.value.trim(),
      warnings,
    };
  } catch {
    throw new Error(
      `"${file.name}" appears to be corrupted or is not a valid Word (.docx) file.`
    );
  }
}
