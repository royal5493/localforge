import { describe, expect, it } from 'vitest';
import {
  calcSavingsPercent,
  extensionForMime,
  formatBytes,
  formatDuration,
  isAudioFile,
  isDocsFile,
  isImageFile,
  isMediaFile,
  isPdfFile,
  isSvgFile,
  isVideoFile,
  stripExtension,
} from '../format';
import { parsePageRanges } from '../pdfEngine';
import {
  convertJsonToYaml,
  convertYamlToJson,
  sanitizeHtmlBasic,
  validateAndFormatJson,
  validateAndFormatYaml,
} from '../docsEngine';
import {
  BUILT_IN_RECIPES,
  exportRecipeJson,
  parseRecipeJson,
} from '../pipelineEngine';
import { generateQrMatrix, qrMatrixToSvg } from '../../plugins/qrEncoder';
import { optimizeSvgMarkup } from '../../plugins/builtInViews';

function mockFile(name: string, type = '', size = 12): File {
  const blob = new Blob([new Uint8Array(size)], { type });
  return new File([blob], name, { type });
}

describe('format utilities & file detectors', () => {
  it('formats bytes accurately across units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-50)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536, 1)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB');
  });

  it('calculates savings percentages safely', () => {
    expect(calcSavingsPercent(0, 100)).toBe(0);
    expect(calcSavingsPercent(1000, 250)).toBe(75);
    expect(calcSavingsPercent(1000, 1200)).toBe(-20);
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(-1)).toBe('00:00');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('00:00');
    expect(formatDuration(5.4)).toBe('00:05.4');
    expect(formatDuration(65.2)).toBe('01:05.2');
    expect(formatDuration(3661)).toBe('1:01:01');
  });

  it('strips file extensions without erasing dotfiles', () => {
    expect(stripExtension('report.pdf')).toBe('report');
    expect(stripExtension('archive.tar.gz')).toBe('archive.tar');
    expect(stripExtension('README')).toBe('README');
    expect(stripExtension('.gitignore')).toBe('.gitignore');
  });

  it('maps image MIME types to extensions', () => {
    expect(extensionForMime('image/png')).toBe('png');
    expect(extensionForMime('image/jpeg')).toBe('jpg');
    expect(extensionForMime('image/webp')).toBe('webp');
    expect(extensionForMime('application/octet-stream')).toBe('png');
  });

  it('detects PDF, image, SVG, docs, and media files accurately', () => {
    expect(isPdfFile(mockFile('doc.PDF'))).toBe(true);
    expect(isPdfFile(mockFile('doc.bin', 'application/pdf'))).toBe(true);
    expect(isPdfFile(mockFile('doc.txt', 'text/plain'))).toBe(false);

    expect(isImageFile(mockFile('photo.webp'))).toBe(true);
    expect(isImageFile(mockFile('photo.bin', 'image/png'))).toBe(true);
    expect(isSvgFile(mockFile('icon.SVG'))).toBe(true);
    expect(isSvgFile(mockFile('icon', 'image/svg+xml'))).toBe(true);

    expect(isDocsFile(mockFile('sheet.csv'))).toBe(true);
    expect(isDocsFile(mockFile('data.xlsx'))).toBe(true);
    expect(isDocsFile(mockFile('config.yaml'))).toBe(true);
    expect(isDocsFile(mockFile('notes.md'))).toBe(true);
    expect(isDocsFile(mockFile('letter.docx'))).toBe(true);
    expect(isDocsFile(mockFile('video.mp4'))).toBe(false);

    expect(isVideoFile(mockFile('clip.mp4'))).toBe(true);
    expect(isAudioFile(mockFile('song.mp3'))).toBe(true);
    expect(isMediaFile(mockFile('voice.wav'))).toBe(true);
  });
});

describe('pdfEngine.parsePageRanges', () => {
  it('parses single pages, ranges, reverse ranges, and deduplicates', () => {
    expect(parsePageRanges('1, 3-5, 2', 6)).toEqual([0, 2, 3, 4, 1]);
    expect(parsePageRanges('4-2, 2', 5)).toEqual([3, 2, 1]);
    expect(parsePageRanges(' 1 - 3 , , 5 ', 5)).toEqual([0, 1, 2, 4]);
  });

  it('throws on invalid, out-of-bounds, malformed, or empty ranges', () => {
    expect(() => parsePageRanges('', 5)).toThrow();
    expect(() => parsePageRanges('   ', 5)).toThrow();
    expect(() => parsePageRanges('1', 0)).toThrow();
    expect(() => parsePageRanges('0-2', 5)).toThrow();
    expect(() => parsePageRanges('1-6', 5)).toThrow();
    expect(() => parsePageRanges('1-2-3', 5)).toThrow();
    expect(() => parsePageRanges('1-', 5)).toThrow();
    expect(() => parsePageRanges('-3', 5)).toThrow();
    expect(() => parsePageRanges('abc', 5)).toThrow();
    expect(() => parsePageRanges('1e2', 200)).toThrow();
  });
});

describe('docsEngine JSON / YAML / HTML sanitization', () => {
  it('validates, formats, and minifies JSON', () => {
    const ok = validateAndFormatJson('{"a":1,"b":[2,3]}');
    expect(ok.valid).toBe(true);
    expect(ok.formatted).toContain('\n');

    const min = validateAndFormatJson('{\n  "a": 1\n}', true);
    expect(min.valid).toBe(true);
    expect(min.formatted).toBe('{"a":1}');

    const bad = validateAndFormatJson('{bad json}');
    expect(bad.valid).toBe(false);
    expect(bad.error).toBeTruthy();
  });

  it('converts JSON <-> YAML and handles empty YAML safely', () => {
    const yml = convertJsonToYaml('{"app":"LocalForge","local":true}');
    expect(yml).toContain('app: LocalForge');
    expect(yml).toContain('local: true');

    const backToJson = convertYamlToJson(yml, true);
    expect(backToJson).toBe('{"app":"LocalForge","local":true}');

    expect(convertYamlToJson('')).toBe('null');
    expect(validateAndFormatYaml('')).toEqual({ valid: true, formatted: '' });
  });

  it('strips scripts, iframes, event handlers, and javascript: URIs', () => {
    const dirty =
      '<p onclick="alert(1)" onmouseover=evil()>Hi</p><script>steal()</script><iframe src="x"></iframe><a href="javascript:void(0)">link</a>';
    const clean = sanitizeHtmlBasic(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('onmouseover');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('Hi');
  });
});

describe('pipelineEngine JSON export & import', () => {
  it('round-trips a built-in recipe through JSON export and import', () => {
    const original = BUILT_IN_RECIPES[0];
    const json = exportRecipeJson(original);
    const imported = parseRecipeJson(json);

    expect(imported.name).toBe(original.name);
    expect(imported.kind).toBe(original.kind);
    expect(imported.builtIn).toBe(false);
    expect(imported.steps.length).toBe(original.steps.length);
    expect(imported.steps.map((s) => s.type)).toEqual(
      original.steps.map((s) => s.type)
    );
  });

  it('rejects empty, malformed, unsupported, or cross-kind recipe JSON', () => {
    expect(() => parseRecipeJson('')).toThrow();
    expect(() => parseRecipeJson('{not-json')).toThrow();
    expect(() =>
      parseRecipeJson(JSON.stringify({ name: 'Empty', kind: 'image', steps: [] }))
    ).toThrow();
    expect(() =>
      parseRecipeJson(
        JSON.stringify({
          name: 'Bad Step',
          kind: 'image',
          steps: [{ id: '1', type: 'unknown-step' }],
        })
      )
    ).toThrow();
    // Cross-kind mismatch: PDF step inside an image recipe
    expect(() =>
      parseRecipeJson(
        JSON.stringify({
          name: 'Mixed Kind',
          kind: 'image',
          steps: [{ id: '1', type: 'pdf-merge' }],
        })
      )
    ).toThrow();
  });
});

describe('qrEncoder (pure TS ISO/IEC 18004)', () => {
  it('generates valid QR Version 1 matrix for short URLs with finder patterns', () => {
    const qr = generateQrMatrix('https://localforge.dev');
    expect(qr.version).toBeGreaterThanOrEqual(1);
    expect(qr.size).toBe(17 + qr.version * 4);
    expect(qr.modules.length).toBe(qr.size);
    expect(qr.modules[0].length).toBe(qr.size);
    // Top-left 7x7 finder pattern outer border & center 3x3 are dark
    expect(qr.modules[0][0]).toBe(true);
    expect(qr.modules[3][3]).toBe(true);
    expect(qr.modules[1][1]).toBe(false);
  });

  it('scales up versions for longer UTF-8 text and throws when exceeding v10 capacity', () => {
    const longQr = generateQrMatrix('A'.repeat(120));
    expect(longQr.version).toBeGreaterThan(4);

    expect(() => generateQrMatrix('A'.repeat(300))).toThrow(/too long/i);
  });

  it('renders crisp SVG output with custom colors and quiet zone', () => {
    const qr = generateQrMatrix('hello');
    const svg = qrMatrixToSvg(qr, '#111111', '#fafafa', 4);
    const total = qr.size + 8;
    expect(svg).toContain(`viewBox="0 0 ${total} ${total}"`);
    expect(svg).toContain('fill="#fafafa"');
    expect(svg).toContain('fill="#111111"');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
  });
});

describe('optimizeSvgMarkup', () => {
  it('strips XML declaration, comments, Inkscape metadata, empty groups, and minifies whitespace', () => {
    const raw = `<?xml version="1.0" encoding="UTF-8"?>
      <!-- Editor comment -->
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 10 10">
        <metadata><rdf:RDF>bloat</rdf:RDF></metadata>
        <g></g>
        <circle cx="5" cy="5" r="4" />
      </svg>`;
    const opt = optimizeSvgMarkup(raw);
    expect(opt).not.toContain('<?xml');
    expect(opt).not.toContain('<!--');
    expect(opt).not.toContain('<metadata');
    expect(opt).not.toContain('inkscape');
    expect(opt).not.toContain('<g></g>');
    expect(opt).toContain('<circle cx="5" cy="5" r="4"/>');
    expect(opt.length).toBeLessThan(raw.length);
  });

  it('respects option flags when disabled', () => {
    const raw = '<svg><!-- keep me --><circle cx="1" cy="1" r="1"/></svg>';
    const kept = optimizeSvgMarkup(raw, {
      removeComments: false,
      removeMetadata: false,
      minifyWhitespace: false,
    });
    expect(kept).toContain('<!-- keep me -->');
  });
});
