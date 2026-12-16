import { calcSavingsPercent, formatBytes, stripExtension } from '../utils/format';
import {
  FileHashBase64View,
  OfflineQrGeneratorView,
  SvgOptimizerView,
  optimizeSvgMarkup,
} from './builtInViews';
import { pluginRegistry } from './registry';
import type { LocalForgePlugin } from './types';

export const svgOptimizerPlugin: LocalForgePlugin = {
  id: 'svg-optimizer',
  name: 'SVG Optimizer & Previewer',
  description:
    'Strips XML headers, comments, editor metadata, and redundant whitespace from .svg files with live checkerboard preview and size reduction stats.',
  category: 'graphics',
  icon: 'sparkles',
  version: '1.0.0',
  author: 'LocalForge Core',
  acceptedExtensions: ['.svg'],
  Component: SvgOptimizerView,
  async run(files) {
    const file = files[0];
    if (!file) throw new Error('Provide an .svg file.');
    const raw = await file.text();
    const optimized = optimizeSvgMarkup(raw);
    const blob = new Blob([optimized], { type: 'image/svg+xml' });
    const saved = calcSavingsPercent(file.size, blob.size);
    return {
      summary: `Optimized ${file.name}: ${formatBytes(file.size)} → ${formatBytes(blob.size)} (${saved}% saved)`,
      textOutput: optimized,
      metrics: {
        originalSize: formatBytes(file.size),
        optimizedSize: formatBytes(blob.size),
        reduction: `${saved}%`,
      },
      artifacts: [
        {
          name: `${stripExtension(file.name)}-min.svg`,
          blob,
          mime: 'image/svg+xml',
        },
      ],
    };
  },
};

export const fileHashBase64Plugin: LocalForgePlugin = {
  id: 'file-hash-base64',
  name: 'File Hash & Base64 Inspector',
  description:
    'Computes native Web Crypto SHA-256, SHA-1, and SHA-512 checksums, verifies expected hashes, and encodes Base64 Data URIs for any local file.',
  category: 'security',
  icon: 'shield',
  version: '1.0.0',
  author: 'LocalForge Core',
  acceptedExtensions: ['*'],
  Component: FileHashBase64View,
  async run(files) {
    const file = files[0];
    if (!file) throw new Error('Provide a file to hash.');
    const buf = await file.arrayBuffer();
    const hex = async (algo: 'SHA-256' | 'SHA-1' | 'SHA-512') =>
      Array.from(new Uint8Array(await crypto.subtle.digest(algo, buf)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    const [sha256, sha1, sha512] = await Promise.all([
      hex('SHA-256'),
      hex('SHA-1'),
      hex('SHA-512'),
    ]);
    return {
      summary: `Computed SHA-256, SHA-1, and SHA-512 for ${file.name}`,
      metrics: { 'SHA-256': sha256, 'SHA-1': sha1, 'SHA-512': sha512 },
    };
  },
};

export const offlineQrGeneratorPlugin: LocalForgePlugin = {
  id: 'offline-qr-generator',
  name: 'Offline QR Code Generator',
  description:
    'Pure TypeScript ISO/IEC 18004 QR encoder for URLs, Wi-Fi payloads, and text with custom colors and crisp PNG/SVG downloads — zero network calls.',
  category: 'utilities',
  icon: 'qrcode',
  version: '1.0.0',
  author: 'LocalForge Core',
  acceptedExtensions: [],
  Component: OfflineQrGeneratorView,
};

export const BUILT_IN_PLUGINS: LocalForgePlugin[] = [
  svgOptimizerPlugin,
  fileHashBase64Plugin,
  offlineQrGeneratorPlugin,
];

let initialized = false;

export function registerBuiltInPlugins(): void {
  if (initialized) return;
  pluginRegistry.registerMany(BUILT_IN_PLUGINS);
  initialized = true;
}

// Auto-register on module import
registerBuiltInPlugins();
