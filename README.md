![LocalForge Hero](assets/hero.jpg)

<div align="center">

# LocalForge

**100% In-Browser, Zero-Upload File & PDF Studio**

*Merge, split, rotate, watermark, compress PDFs & batch-optimize images — completely offline, directly in your browser's RAM.*

[![Zero Upload](https://img.shields.io/badge/Uploads-0%20Bytes-10b981?style=for-the-badge&logo=shield&logoColor=white)](#architecture)
[![100% Client-Side](https://img.shields.io/badge/Processing-100%25%20Local-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](#architecture)
[![Offline PWA](https://img.shields.io/badge/PWA-Works%20Offline-8b5cf6?style=for-the-badge&logo=pwa&logoColor=white)](#pwa--offline-mode)
[![React + TypeScript](https://img.shields.io/badge/React%2019-TypeScript-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](#tech-stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)

</div>

---

## Why LocalForge?

Most online PDF and image converters upload your private tax forms, contracts, IDs, and personal photos to remote third-party servers. **LocalForge eliminates the server completely.**

- **0 Bytes Uploaded** — Every byte is read, transformed, and exported inside browser memory.
- **Works Offline (PWA)** — Turn off Wi-Fi and keep working; the service worker caches the entire app shell.
- **Liquid Glass UI** — Atmospheric dark-mesh canvas with frosted glass panels, specular highlights, and zero-clutter workflows.
- **Smart Auto-Routing** — Drop any PDF or image onto the universal drop zone to launch the matching studio immediately.

---

## Architecture

Zero backend, zero telemetry, zero network egress:

```mermaid
flowchart LR
    U["User Device (Local Files)"] -->|Drag & Drop / File Picker| DZ["Universal Drop Zone (Auto-Detect)"]
    DZ -->|.pdf| PDF["PDF Studio (pdf-lib + pdfjs-dist)"]
    DZ -->|.png / .jpg / .webp| IMG["Image Studio (HTML5 Canvas + JSZip)"]

    subgraph Browser["100% Client-Side Browser Sandbox (RAM Only)"]
        DZ
        PDF --> P1["Merge · Split · Rotate · Delete · Watermark · Compress · Img→PDF"]
        IMG --> I1["Convert · Resize · Quality % · Strip EXIF · Batch ZIP"]
    end

    P1 -->|Blob URL Download| OUT["Local Disk (0 Bytes Uploaded)"]
    I1 -->|Blob / ZIP Download| OUT
    NET["Remote Servers / Cloud"] -.-x|BLOCKED · Zero Network Calls| Browser
```

---

## Phase 1 MVP Features

### PDF Studio (`pdf-lib` + `pdfjs-dist`)

| Tool | Capabilities | Privacy Guarantee |
| :--- | :--- | :--- |
| **Merge PDFs** | Combine multiple PDFs with drag-and-drop & arrow reordering | Processed in local RAM |
| **Split / Extract** | Extract custom page ranges (e.g. `1-3, 5`) + quick presets | Zero server upload |
| **Rotate & Delete** | Visual page thumbnail grid, rotate `90° / 180° / 270°`, delete/restore pages | Rendered locally via `pdfjs-dist` |
| **Watermark / Stamp** | Custom text, diagonal/header/footer/signature placement, opacity, size & ink color | Applied directly to PDF streams |
| **Compress / Optimize** | Object stream compression + optional author/creator metadata stripping | Live before/after size comparison |
| **Images → PDF** | Combine PNG, JPEG, or WebP images into a single PDF (`Fit`, `A4`, `Letter`, margins) | Canvas + `pdf-lib` pipeline |

### Image Studio (Canvas API + `JSZip`)

| Feature | Capabilities |
| :--- | :--- |
| **Format Conversion** | Convert cleanly between **WebP**, **JPEG**, and **PNG** |
| **Smart Resize** | Custom width/height with **aspect-ratio lock** & quick width presets (`1920w`, `1280w`, `800w`) |
| **Live Quality Tuning** | Interactive quality slider with real-time **Before vs After size savings (%)** |
| **Automatic EXIF Stripping** | Re-encoding via Canvas automatically strips GPS coordinates, camera model & EXIF metadata |
| **Batch Export** | Drop multiple images → save individually or **Download All as `.zip`** |

---

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite 6
- **Styling:** Tailwind CSS v4 (Liquid Glass dark-mesh design system)
- **PDF Engine:** [`pdf-lib`](https://pdf-lib.js.org/) + [`pdfjs-dist`](https://mozilla.github.io/pdf.js/)
- **Image & Archive Engine:** Native HTML5 Canvas API + [`jszip`](https://stuk.github.io/jszip/)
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

- [x] **Phase 1 — Core PDF & Image Studio (MVP)**
  - Liquid Glass UI + live privacy & offline indicator
  - PDF Merge, Split, Rotate/Delete, Watermark/Stamp, Compress, Images → PDF
  - Image Convert (PNG/JPG/WebP), Resize, Quality slider with live savings %, Auto-EXIF strip, Batch ZIP
  - Offline-ready PWA manifest & service worker
- [ ] **Phase 2 — Media & Document Power Tools**
  - PDF → PNG/JPEG page rasterizer & batch ZIP export
  - Client-side PDF encryption / password protection
  - Local OCR (Tesseract.js WASM) for searchable PDFs
  - SVG optimizer & ICO/Favicon generator
- [ ] **Phase 3 — Local WASM Media Lab**
  - FFmpeg.wasm audio/video trimmer, GIF maker & compressor
  - Local CSV / JSON / Parquet viewer & converter
  - Desktop wrapper (Tauri) for native drag-and-drop & huge file streaming

---

## License

Released under the [MIT License](LICENSE).
