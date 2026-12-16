# LocalForge Open Plugin SDK Guide

LocalForge v0.3.0 introduces a typed, zero-upload **Open Plugin SDK** so contributors can add new client-side tools in a single file with zero boilerplate.

Every plugin runs strictly in browser memory (**0 bytes uploaded**) and automatically appears inside **Plugin Studio**.

---

## 1. The `LocalForgePlugin` Interface

Defined in [`src/plugins/types.ts`](src/plugins/types.ts):

```ts
export interface LocalForgePlugin {
  /** Unique kebab-case identifier (e.g. "svg-optimizer") */
  id: string;
  /** Human-readable plugin title */
  name: string;
  /** Short 1-2 sentence description shown in Plugin Studio */
  description: string;
  /** Category badge for filtering: 'graphics' | 'security' | 'utilities' | 'developer' */
  category: PluginCategory;
  /** Icon key: 'sparkles' | 'shield' | 'qrcode' | 'code' | 'wrench' | 'file' */
  icon: PluginIconName;
  version?: string;
  author?: string;
  /** Accepted file extensions (e.g. ['.svg'], ['*'] for any file, or [] for generators) */
  acceptedExtensions: string[];
  /** Optional headless execution function (LocalForge renders a generic file runner UI) */
  run?: (files: File[], options?: Record<string, unknown>) => Promise<PluginRunOutput>;
  /** Optional rich interactive React component */
  Component?: ComponentType<PluginComponentProps>;
}
```

A plugin only needs **either** `run()` (fastest — LocalForge automatically renders a dropzone, run button, metrics grid, and artifact downloads) **or** a custom React `Component` (for live previews, canvases, and interactive controls).

---

## 2. Add a New Plugin in 1 File

Create a new file (for example, `src/plugins/wordCountPlugin.ts`) and register it with `pluginRegistry`:

```ts
import { pluginRegistry } from './registry';
import type { LocalForgePlugin } from './types';

export const wordCountPlugin: LocalForgePlugin = {
  id: 'text-word-counter',
  name: 'Text & Word Counter',
  description: 'Counts words, characters, lines, and estimated reading time for local .txt or .md files.',
  category: 'utilities',
  icon: 'file',
  version: '1.0.0',
  author: 'Your Name',
  acceptedExtensions: ['.txt', '.md'],
  async run(files) {
    const file = files[0];
    if (!file) throw new Error('Select a .txt or .md file.');

    const text = await file.text();
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lines = text.split(/\r?\n/).length;

    return {
      summary: `Analyzed ${file.name} locally`,
      metrics: {
        Words: words,
        Characters: text.length,
        Lines: lines,
        'Reading Time': `${Math.max(1, Math.ceil(words / 200))} min`,
      },
    };
  },
};

pluginRegistry.register(wordCountPlugin);
```

Then import your file once in `src/plugins/builtInPlugins.ts` (e.g., `import './wordCountPlugin';`) — it immediately appears in **Plugin Studio**!

---

## 3. Built-in Reference Plugins

Explore [`src/plugins/builtInPlugins.ts`](src/plugins/builtInPlugins.ts) and [`src/plugins/builtInViews.tsx`](src/plugins/builtInViews.tsx) for complete working examples:

1. **SVG Optimizer & Previewer** (`svg-optimizer`) — Strips XML headers, comments, editor bloat, and whitespace with live checkerboard preview & size reduction %.
2. **File Hash & Base64 Inspector** (`file-hash-base64`) — Computes Web Crypto `SHA-256`, `SHA-1`, `SHA-512` digests, verifies expected hashes, and generates Base64 Data URIs.
3. **Offline QR Code Generator** (`offline-qr-generator`) — Pure TypeScript ISO/IEC 18004 QR encoder with custom colors and PNG/SVG download.

---

## 4. Privacy & Quality Checklist for Contributors

- **Zero Network Egress:** Never call external APIs, CDNs, or telemetry endpoints from a plugin.
- **Clean Memory Management:** Revoke any `URL.createObjectURL(...)` handles when unmounting.
- **TypeScript Strictness:** Ensure `npm run build` (`tsc -b && vite build`) passes with `0` errors.
