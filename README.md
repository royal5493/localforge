![LocalForge Hero](assets/hero.jpg)

<div align="center">

<img src="assets/logo.jpg" width="84" alt="LocalForge Logo" />

# LocalForge

**100% In-Browser, Zero-Upload File, Pipelines, Local AI & Plugin Studio**

*Merge, split, rotate, watermark, compress & redact PDFs, batch-optimize images, edit CSV/Excel/JSON/YAML/Markdown/DOCX, trim/extract/re-encode video & audio, chain visual Recipes, run on-device WASM OCR & background removal, and extend with Open Plugins — completely offline, directly in your browser's RAM.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20App-22c55e?style=for-the-badge&logo=vercel&logoColor=white)](https://royal5493.github.io/localforge/)
[![Version 0.3.1](https://img.shields.io/badge/Version-0.3.1-38bdf8?style=for-the-badge)](#features)
[![Zero Upload](https://img.shields.io/badge/Uploads-0%20Bytes-10b981?style=for-the-badge&logo=shield&logoColor=white)](#architecture)
[![100% Client-Side](https://img.shields.io/badge/Processing-100%25%20Local-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](#architecture)
[![Offline PWA](https://img.shields.io/badge/PWA-Works%20Offline-8b5cf6?style=for-the-badge&logo=pwa&logoColor=white)](#pwa--offline-mode)
[![Plugin SDK](https://img.shields.io/badge/Plugin%20SDK-Open%20Extensible-6366f1?style=for-the-badge)](PLUGIN_GUIDE.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)

</div>

---

## Why LocalForge?

Most online PDF, document, image, OCR, and media converters upload your private tax forms, contracts, spreadsheets, IDs, and personal recordings to remote third-party servers. **LocalForge eliminates the server completely.**

- **0 Bytes Uploaded** — Every byte is read, transformed, and exported inside browser memory.
- **Works Offline (PWA)** — Turn off Wi-Fi and keep working; the service worker caches the entire app shell.
- **Liquid Glass UI** — Atmospheric dark-mesh canvas with frosted glass panels, specular highlights, and zero-clutter workflows.
- **Universal Smart Auto-Routing** — Drop any PDF, image, spreadsheet, JSON/YAML/Markdown, DOCX, video, audio, or SVG onto the drop zone to launch the matching studio immediately.

---

## Architecture

Zero backend, zero telemetry, zero network egress:

```mermaid
flowchart LR
    U["User Device (Local Files)"] -->|Drag & Drop / File Picker| DZ["Universal Drop Zone (Auto-Route)"]
    DZ -->|.pdf| PDF["PDF Studio (pdf-lib + pdfjs-dist)"]
    DZ -->|.png / .jpg / .webp| IMG["Image Studio (Canvas + JSZip)"]
    DZ -->|.csv / .xlsx / .json / .yaml / .md / .docx| DOCS["Docs & Data Studio (SheetJS + js-yaml + marked + mammoth)"]
    DZ -->|.mp4 / .webm / .mov / .mp3 / .wav| MEDIA["Video & Audio Studio (Web Audio + Canvas + MediaRecorder)"]
    DZ -->|Multi-step Workflows| REC["Visual Pipelines / Recipes (localStorage + JSON)"]
    DZ -->|OCR & Cutouts| AI["Browser Local AI Studio (Tesseract WASM + Canvas)"]
    DZ -->|.svg / Any File| PLG["Open Plugin Studio (LocalForgePlugin SDK)"]

    subgraph Browser["100% Client-Side Browser Sandbox (RAM Only)"]
        DZ
        PDF
        IMG
        DOCS
        MEDIA
        REC
        AI
        PLG
    end

    Browser -->|Blob / ZIP Download| OUT["Local Disk (0 Bytes Uploaded)"]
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
| **Pixel-Level Redact** | Interactive `<canvas>` redaction boxes exported as flattened high-DPI bitmaps | Underlying text permanently destroyed |
| **Images → PDF** | Combine PNG, JPEG, or WebP images into a single PDF (`Fit`, `A4`, `Letter`, margins) | Canvas + `pdf-lib` pipeline |

### 2. Image Studio (Canvas API + `JSZip`)

| Feature | Capabilities |
| :--- | :--- |
| **Format Conversion** | Convert cleanly between **WebP**, **JPEG**, and **PNG** |
| **Smart Resize** | Custom width/height with **aspect-ratio lock** & quick width presets (`1920w`, `1280w`, `800w`) |
| **Live Quality Tuning** | Interactive quality slider with real-time **Before vs After size savings (%)** |
| **Automatic EXIF Stripping** | Re-encoding via Canvas automatically strips GPS coordinates, camera model & EXIF metadata |
| **Batch Export** | Drop multiple images → save individually or **Download All as `.zip`** |

### 3. Docs & Data Studio (`xlsx` + `js-yaml` + `marked` + `mammoth`)

| Tool | Capabilities |
| :--- | :--- |
| **CSV / Excel Spreadsheet Editor** | Drop `.csv`, `.xlsx`, `.xls` → inline cell & header editing, multi-sheet tabs, add/delete rows & columns, live search/filter, export to `.csv`, `.xlsx`, or `.json` |
| **JSON / YAML / Markdown Studio** | Live syntax validation, one-click prettify/minify, instant **JSON ↔ YAML** conversion, split-pane live Markdown preview + export to `.md` or standalone `.html` |
| **DOCX Viewer & Converter** | Drop `.docx` → convert locally via `mammoth` to clean HTML preview, Markdown, or plain text with 1-click copy & download |

### 4. Video & Audio Studio (Web Audio + Canvas + MediaRecorder)

| Tool | Capabilities |
| :--- | :--- |
| **Interactive Trim Player** | Drop `.mp4`, `.webm`, `.mov`, `.mp3`, `.wav`, `.ogg` with start/end trim sliders & trimmed-region preview |
| **Extract Audio to `.wav`** | Decodes audio tracks via `AudioContext.decodeAudioData` and encodes clean 16-bit PCM `.wav` locally (supports trim range) |
| **Frame & Thumbnail Strip Capture** | Capture crisp `.png` / `.jpg` frames at the current playhead or batch-sample evenly spaced strips across a trim window (export individually or as `.zip`) |
| **Video Re-encode / Compress** | Local Canvas + `MediaRecorder` re-encoding with resolution scale (`100% / 75% / 50%`), target bitrate, audio toggle, and WebM/MP4 output |

### 5. Visual Local Pipelines ("Recipes") — *New in v0.3.0*

| Capability | Details |
| :--- | :--- |
| **Image Pipeline Steps** | Resize (`maxWidth`), Convert Format (`PNG`/`JPEG`/`WebP`), Compress (`quality`), Strip EXIF, Merge All Images → Single PDF |
| **PDF Pipeline Steps** | Merge All PDFs, Rotate Pages (`90°`/`180°`/`270°`), Add Watermark Text, Compress/Optimize |
| **4 Built-in Recipes** | *Web-Ready Image Pack*, *Photos → Compressed PDF*, *Merge + Watermark + Optimize PDF*, *Privacy Clean & Shrink* |
| **Save, Share & Run** | Add/remove/reorder steps, persist custom recipes in `localStorage`, export/import `.json` recipes, and watch live step-by-step progress with single-file or `.zip` export |

### 6. Browser Local AI Studio — *New in v0.3.0*

| Tool | Capabilities |
| :--- | :--- |
| **100% Local WASM OCR (`tesseract.js`)** | Extract editable text from dropped PNG/JPG/WebP images or rendered PDF pages with live progress bar, confidence score, word count, and 1-click Copy / `.txt` / `.md` export |
| **Smart Background Remover** | Instantaneous offline HTML5 Canvas corner/seed flood-fill & global color-key remover with interactive click-to-sample seed, Tolerance & Edge Feathering sliders, live checkerboard transparency preview, and crisp PNG download |

### 7. Open Plugin SDK & Built-in Plugins — *New in v0.3.0*

Build and register new local tools in 1 TypeScript file — see the full **[Plugin SDK Guide (`PLUGIN_GUIDE.md`)](PLUGIN_GUIDE.md)**.

| Built-in Plugin | Capabilities |
| :--- | :--- |
| **SVG Optimizer & Previewer** | Strips XML headers, comments, Inkscape/editor metadata & whitespace from `.svg` files with live checkerboard preview, size reduction %, and `.svg` download |
| **File Hash & Base64 Inspector** | Computes native Web Crypto `SHA-256`, `SHA-1`, and `SHA-512` checksums, verifies expected hashes, and encodes Base64 Data URIs for any dropped file |
| **Offline QR Code Generator** | Pure TypeScript ISO/IEC 18004 Reed-Solomon QR encoder for URLs & text with custom colors and crisp PNG/SVG downloads |

---

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite 6
- **Styling:** Tailwind CSS v4 (Liquid Glass dark-mesh design system)
- **PDF Engine:** [`pdf-lib`](https://pdf-lib.js.org/) + [`pdfjs-dist`](https://mozilla.github.io/pdf.js/)
- **Docs & Data Engine:** [`xlsx` (SheetJS)](https://sheetjs.com/), [`js-yaml`](https://github.com/nodeca/js-yaml), [`marked`](https://marked.js.org/), [`mammoth`](https://github.com/mwilliamson/mammoth.js)
- **Local AI & OCR:** [`tesseract.js`](https://tesseract.projectnaptha.com/) (WASM) + HTML5 Canvas Flood-Fill Engine
- **Image, Media & Crypto:** Native HTML5 Canvas API, Web Audio API, MediaRecorder API, Web Crypto API & [`jszip`](https://stuk.github.io/jszip/)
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

# 4. Run automated unit tests
npm test

# 5. Build for production (with PWA offline service worker)
npm run build
npm run preview
```

<details>
<summary><strong>👋 New to GitHub? Simple 2-Minute Setup Guide (No Experience Needed)</strong></summary>

<br />

Never used GitHub or a command line before? No problem — follow these 5 plain-English steps to run LocalForge safely on your own computer:

1. **Install Node.js (one-time setup):**
   - Go to [nodejs.org](https://nodejs.org/) and click the big green **"LTS"** button to download and install it (just click *Next* through the installer).
2. **Download LocalForge:**
   - Scroll to the top of this GitHub page, click the green **`<> Code`** button, and choose **Download ZIP**.
   - Double-click the downloaded ZIP file and extract/unzip it to a folder (for example, your Desktop or Documents folder).
3. **Open a Terminal in that folder:**
   - **Windows:** Open the unzipped `localforge` folder, click the address bar at the top, type `cmd`, and press **Enter**.
   - **Mac:** Right-click the unzipped `localforge` folder and choose **New Terminal at Folder**.
4. **Install & start LocalForge:**
   - Type `npm install` and press **Enter** (wait ~30 seconds while it downloads the offline libraries).
   - Type `npm run dev` and press **Enter**.
5. **Open in your browser:**
   - You will see a local address like `http://localhost:5173`. Copy and paste it into Chrome, Edge, Safari, or Firefox — you're ready to drop files! Everything stays 100% on your computer.

</details>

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
  - Universal DropZone & automatic file-type routing
- [x] **Phase 3 — Visual Pipelines, Browser Local AI & Open Plugin SDK (v0.3.0)**
  - Visual Local Pipelines ("Recipes"): multi-step Image & PDF builder, 4 built-in presets, `localStorage` persistence, `.json` export/import, live step execution & ZIP export
  - Browser Local AI Studio: in-browser `tesseract.js` WASM OCR (images & rendered PDFs) + offline HTML5 Canvas Smart Background Remover with flood-fill & edge feathering
  - Open Plugin SDK (`LocalForgePlugin` interface + registry + [`PLUGIN_GUIDE.md`](PLUGIN_GUIDE.md)) shipping with SVG Optimizer, Web Crypto File Hash/Base64 Inspector, and Offline QR Code Generator

---

## License

Released under the [MIT License](LICENSE).
