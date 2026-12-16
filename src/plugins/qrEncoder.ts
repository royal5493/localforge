/**
 * Pure TypeScript ISO/IEC 18004 QR Code Encoder (Byte Mode, EC Level M, Versions 1-10).
 * Zero external dependencies — runs 100% offline in browser RAM.
 */

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  groups: [number, number][]; // [numBlocks, dataCodewordsPerBlock]
  alignment: number[];
  versionBits?: number;
}

const VERSION_SPECS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, groups: [[1, 16]], alignment: [] },
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, groups: [[1, 28]], alignment: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, groups: [[1, 44]], alignment: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, groups: [[2, 32]], alignment: [6, 26] },
  { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, groups: [[2, 43]], alignment: [6, 30] },
  { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, groups: [[4, 27]], alignment: [6, 34] },
  { version: 7, size: 45, dataCodewords: 124, ecPerBlock: 18, groups: [[4, 31]], alignment: [6, 22, 38], versionBits: 0x07c94 },
  { version: 8, size: 49, dataCodewords: 154, ecPerBlock: 22, groups: [[2, 38], [2, 39]], alignment: [6, 24, 42], versionBits: 0x085bc },
  { version: 9, size: 53, dataCodewords: 182, ecPerBlock: 22, groups: [[3, 36], [2, 37]], alignment: [6, 26, 46], versionBits: 0x09a99 },
  { version: 10, size: 57, dataCodewords: 216, ecPerBlock: 26, groups: [[4, 43], [1, 44]], alignment: [6, 28, 50], versionBits: 0x0a4d3 },
];

// GF(256) arithmetic with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function formatInfoBits(mask: number): number {
  // EC Level M = 00 (2 bits), followed by 3-bit mask
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >> bit) & 1) {
      rem ^= poly << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

export function generateQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  // Byte mode overhead: 4-bit mode + 8/16-bit length + 4-bit terminator
  const spec = VERSION_SPECS.find((v) => {
    const countBits = v.version <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + bytes.length * 8;
    return Math.ceil(totalBits / 8) <= v.dataCodewords;
  });

  if (!spec) {
    throw new Error(
      'Input is too long for offline QR Version 10 (max ~210 UTF-8 bytes).'
    );
  }

  // 1. Build bit stream
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    dataBytes[i] = byte;
  }

  let padIdx = bits.length / 8;
  let toggle = true;
  while (padIdx < spec.dataCodewords) {
    dataBytes[padIdx++] = toggle ? 0xec : 0x11;
    toggle = !toggle;
  }

  // 2. Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [numBlocks, blockLen] of spec.groups) {
    for (let b = 0; b < numBlocks; b++) {
      const slice = dataBytes.slice(offset, offset + blockLen);
      offset += blockLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
    }
  }

  const codewords: number[] = [];
  const maxBlockLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxBlockLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) codewords.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      codewords.push(ec[i]);
    }
  }

  // 3. Place function patterns
  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setFunc(rr, cc, inOuter && (onBorder || inCore));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Dark module
  setFunc(size - 8, 8, true);

  // Alignment patterns
  const centers = spec.alignment;
  for (const r of centers) {
    for (const c of centers) {
      if (isFunction[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r + dr, c + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info cells
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = true;
    if (i < 7) isFunction[size - 1 - i][8] = true;
  }

  // Version info (v7+)
  if (spec.versionBits !== undefined) {
    for (let i = 0; i < 18; i++) {
      const dark = ((spec.versionBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }

  // 4. Place data bits in zigzag columns
  let bitIdx = 0;
  const totalDataBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunction[r][c]) continue;
        let dark = false;
        if (bitIdx < totalDataBits) {
          dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        modules[r][c] = dark;
      }
    }
  }

  // 5. Apply mask 0: (r + c) % 2 === 0
  const mask = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunction[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  // 6. Write format info for Level M + mask 0
  const fmt = formatInfoBits(mask);
  const fmtCoords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const dark = ((fmt >> (14 - i)) & 1) === 1;
    const [r, c] = fmtCoords1[i];
    modules[r][c] = dark;
  }
  for (let i = 0; i < 8; i++) {
    modules[8][size - 1 - i] = ((fmt >> i) & 1) === 1;
  }
  for (let i = 0; i < 7; i++) {
    modules[size - 1 - i][8] = ((fmt >> (14 - i)) & 1) === 1;
  }

  return { version: spec.version, size, modules };
}

export function qrMatrixToSvg(
  qr: QrMatrix,
  fgColor = '#0f172a',
  bgColor = '#ffffff',
  quietZone = 4
): string {
  const total = qr.size + quietZone * 2;
  const rects: string[] = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        rects.push(`<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1"/>`);
      }
    }
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">`,
    `<rect width="100%" height="100%" fill="${bgColor}"/>`,
    `<g fill="${fgColor}">${rects.join('')}</g>`,
    `</svg>`,
  ].join('');
}
