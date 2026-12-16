![LocalForge Hero](assets/hero.jpg)

<div align="center">

# LocalForge

**100% In-Browser, Zero-Upload File, PDF, Docs & Media Studio**

*Merge, split, rotate, watermark, compress & redact PDFs, batch-optimize images, edit CSV/Excel/JSON/YAML/Markdown/DOCX, and trim/extract/re-encode video & audio — completely offline, directly in your browser's RAM.*

[![Version 0.2.0](https://img.shields.io/badge/Version-0.2.0-38bdf8?style=for-the-badge)](#features)
[![Zero Upload](https://img.shields.io/badge/Uploads-0%20Bytes-10b981?style=for-the-badge&logo=shield&logoColor=white)](#architecture)
[![100% Client-Side](https://img.shields.io/badge/Processing-100%25%20Local-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](#architecture)
[![Offline PWA](https://img.shields.io/badge/PWA-Works%20Offline-8b5cf6?style=for-the-badge&logo=pwa&logoColor=white)](#pwa--offline-mode)
[![React + TypeScript](https://img.shields.io/badge/React%2019-TypeScript-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](#tech-stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)

</div>

---

## Why LocalForge?

Most online PDF, document, image, and media converters upload your private tax forms, contracts, spreadsheets, IDs, and personal recordings to remote third-party servers. **LocalForge eliminates the server completely.**

- **0 Bytes Uploaded** — Every byte is read, transformed, and exported inside browser memory.
- **Works Offline (PWA)** — Turn off Wi-Fi and keep working; the service worker caches the entire app shell.
- **Liquid Glass UI** — Atmospheric dark-mesh canvas with frosted glass panels, specular highlights, and zero-clutter workflows.
- **Universal Smart Auto-Routing** — Drop any PDF, image, spreadsheet, JSON/YAML/Markdown, DOCX, video, or audio file onto the drop zone to launch the matching studio immediately.

---

## Architecture

Zero backend, zero telemetry, zero network egress:

```mermaid
flowchart LR
    U["User Device (Local Files)"] -->|Drag & Drop / File Picker| DZ["Universal Drop Zone (Auto-Route)"]
    DZ -->|.pdf| PDF["PDF Studio (pdf-lib + pdfjs-dist)"]
    DZ -->|.png / .jpg / .webp| IMG["Image Studio (Canvas + JSZip)"]
    DZ -->|.csv / .xlsx / .json / .yaml / .md / .docx| DOCS["Docs & Data Studio (SheetJS + js-yaml + marked + mammoth)"]
    DZ -->|.mp4 / .webm / .mov / .mp3 / .wav / .ogg| MEDIA["Video & Audio Studio (Web Audio + Canvas + MediaRecorder)"]

    subgraph Browser["100% Client-Side Browser Sandbox (RAM Only)"]
        DZ
        PDF --> P1["Merge · Split · Rotate · Watermark · Compress · Pixel Redact · Img→PDF"]
        IMG --> I1["Convert · Resize · Quality % · Strip EXIF · Batch ZIP"]
        DOCS --> D1["Inline Spreadsheet · JSON↔YAML · Live Markdown · DOCX→HTML/MD/TXT"]
        MEDIA --> M1["Trim Player · Extract 16-bit WAV · Frame Strips · Video Compress"]
    end

    P1 -->|Blob URL Download| OUT["Local Disk (0 Bytes Uploaded)"]
    I1 -->|Blob / ZIP Download| OUT
    D1 -->|Blob Download| OUT
    M1 -->|Blob / ZIP Download| OUT
    NET["Remote Servers / Cloud"] -.-x|BLOCKED · Zero Network Calls| Browser
```

---

## Features

### 1. PDF Studio (`pdf-lib` + `pdfjs-dist`)

| Tool | Capabilities | Privacy Guarantee |
| :--- | :--- | :--- |
| **Merge PDFs** | Combine multiple PDFs with drag-and-drop & arrow reordering | Processed in local RAM |
| **Split / Extract** | Extract custom page ranges (e.g. `1-3, 5`) + quick presets | Zero server upload |
| **Rotate & Delete** | Visual page thumbnail grid, rotate `90° / 180° / 270°`, delete/restore pages | Rendered locally via `pdfjs-dist` |
| **Watermark / Stamp** | Custom text, diagonal/header/footer/signature placement, opacity, size & ink color | Applied directly to PDF streams |
| **Compress / Optimize** | Object stream compression + optional author/creator metadata stripping | Live before/after size comparison |
| **Pixel-Level Redact (v2)** | Interactive `<canvas>` redaction boxes exported as flattened high-DPI bitmaps | Underlying text permanently destroyed |
| **Images → PDF** | Combine PNG, JPEG, or WebP images into a single PDF (`Fit`, `A4`, `Letter`, margins) | Canvas + `pdf-lib` pipeline |

### 2. Image Studio (Canvas API + `JSZip`)

| Feature | Capabilities |
| :--- | :--- |
| **Format Conversion** | Convert cleanly between **WebP**, **JPEG**, and **PNG** |
| **Smart Resize** | Custom width/height with **aspect-ratio lock** & quick width presets (`1920w`, `1280w`, `800w`) |
| **Live Quality Tuning** | Interactive quality slider with real-time **Before vs After size savings (%)** |
| **Automatic EXIF Stripping** | Re-encoding via Canvas automatically strips GPS coordinates, camera model & EXIF metadata |
| **Batch Export** | Drop multiple images → save individually or **Download All as `.zip`** |

### 3. Docs & Data Studio (v2 — `xlsx` + `js-yaml` + `marked` + `mammoth`)

| Tool | Capabilities |
| :--- | :--- |
| **CSV / Excel Spreadsheet Editor** | Drop `.csv`, `.xlsx`, `.xls` → inline cell & header editing, multi-sheet tabs, add/delete rows & columns, live search/filter, export to `.csv`, `.xlsx`, or `.json` |
| **JSON / YAML / Markdown Studio** | Live syntax validation, one-click prettify/minify, instant **JSON ↔ YAML** conversion, split-pane live Markdown preview + export to `.md` or standalone `.html` |
| **DOCX Viewer & Converter** | Drop `.docx` → convert locally via `mammoth` to clean HTML preview, Markdown, or plain text with 1-click copy & download |

### 4. Video & Audio Studio (v2 — Native Web Audio + Canvas + MediaRecorder)

| Tool | Capabilities |
| :--- | :--- |
| **Interactive Trim Player** | Drop `.mp4`, `.webm`, `.mov`, `.mp3`, `.wav`, `.ogg` with start/end trim sliders & trimmed-region preview |
| **Extract Audio to `.wav`** | Decodes audio tracks via `AudioContext.decodeAudioData` and encodes clean 16-bit PCM `.wav` locally (supports trim range) |
| **Frame & Thumbnail Strip Capture** | Capture crisp `.png` / `.jpg` frames at the current playhead or batch-sample evenly spaced strips across a trim window (export individually or as `.zip`) |
| **Video Re-encode / Compress** | Local Canvas + `MediaRecorder` re-encoding with resolution scale (`100% / 75% / 50%`), target bitrate, audio toggle, and WebM/MP4 output — zero SharedArrayBuffer/COOP header issues |

---

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite 6
- **Styling:** Tailwind CSS v4 (Liquid Glass dark-mesh design system)
- **PDF Engine:** [`pdf-lib`](https://pdf-lib.js.org/) + [`pdfjs-dist`](https://mozilla.github.io/pdf.js/)
- **Docs & Data Engine:** [`xlsx` (SheetJS)](https://sheetjs.com/), [`js-yaml`](https://github.com/nodeca/js-yaml), [`marked`](https://marked.js.org/), [`mammoth`](https://github.com/mwilliamson/mammoth.js)
- **Image & Media Engine:** Native HTML5 Canvas API, Web Audio API, MediaRecorder API & [`jszip`](https://stuk.github.io/jszip/)
- **Icons:** [`lucide-react`](https://lucide.dev/)

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/your-username/localforge.git
cd localforge

# 2. Install dependencies
npm install

# 3. Start the local dev server
npm run dev

# 4. Build for production (with PWA offline service worker)
npm run build
npm run preview
```

### PWA & Offline Mode

When built and served over `localhost` or HTTPS, LocalForge registers `/sw.js` and caches the application shell. Disconnect from the internet and watch the header privacy pill switch to **Offline Mode** — every studio feature continues working without interruption.

---

## Roadmap

- [x] **Phase 1 — Core PDF & Image Studio (v0.1.0)**
  - Liquid Glass UI + live privacy & offline indicator
  - PDF Merge, Split, Rotate/Delete, Watermark/Stamp, Compress, Images → PDF
  - Image Convert (PNG/JPG/WebP), Resize, Quality slider with live savings %, Auto-EXIF strip, Batch ZIP
  - Offline-ready PWA manifest & service worker
- [x] **Phase 2 — Docs, Media & Pixel-Level PDF Redaction (v0.2.0)**
  - Docs & Data Studio: interactive CSV/XLSX spreadsheet editor, JSON ↔ YAML & live Markdown studio, DOCX → HTML/MD/Text converter
  - Video & Audio Studio: trim player, 16-bit PCM WAV audio extraction, frame/thumbnail strip capture + ZIP, native Canvas + MediaRecorder video compression
  - PDF Studio v2: true pixel-level interactive `<canvas>` redaction that rasterizes pages to permanently destroy underlying text
  - Universal 4-studio DropZone & automatic file-type routing
- [ ] **Phase 3 — Local OCR & Desktop Packaging (v0.3.0)**
  - Client-side OCR (Tesseract.js WASM) for searchable PDFs
  - Client-side PDF encryption / password protection
  - Desktop wrapper (Tauri) for native drag-and-drop & huge file streaming

---

## License

Released under the [MIT License](LICENSE).
