/**
 * Pure TypeScript ISO/IEC 18004 QR Code Generator (Model 2, Byte Mode, EC Level L)
 * Supports Versions 1 through 16 (up to ~580 UTF-8 bytes) with:
 * - Multi-block Reed-Solomon Error Correction splitting & interleaving
 * - Full Alignment Pattern & 18-bit BCH Version Information placement (V7+)
 * - 8-bit (V1-V9) and 16-bit (V10-V16) byte count encoding
 * - Automated 8-mask penalty evaluation for optimal camera scanning
 * Zero external dependencies, 100% offline.
 */

interface QRVersionConfig {
  version: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  ecPerBlock: number;
  alignmentPatterns: number[];
}

// ISO/IEC 18004 Table 9 - Error Correction Level L (Versions 1 to 16)
const VERSION_CONFIGS: QRVersionConfig[] = [
  { version: 1,  g1Blocks: 1, g1Data: 19,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 7,  alignmentPatterns: [] },
  { version: 2,  g1Blocks: 1, g1Data: 34,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 10, alignmentPatterns: [6, 18] },
  { version: 3,  g1Blocks: 1, g1Data: 55,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 15, alignmentPatterns: [6, 22] },
  { version: 4,  g1Blocks: 1, g1Data: 80,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 20, alignmentPatterns: [6, 26] },
  { version: 5,  g1Blocks: 1, g1Data: 108, g2Blocks: 0, g2Data: 0,   ecPerBlock: 26, alignmentPatterns: [6, 30] },
  { version: 6,  g1Blocks: 2, g1Data: 68,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 18, alignmentPatterns: [6, 34] },
  { version: 7,  g1Blocks: 2, g1Data: 78,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 20, alignmentPatterns: [6, 22, 38] },
  { version: 8,  g1Blocks: 2, g1Data: 97,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 24, alignmentPatterns: [6, 24, 42] },
  { version: 9,  g1Blocks: 2, g1Data: 116, g2Blocks: 0, g2Data: 0,   ecPerBlock: 30, alignmentPatterns: [6, 26, 46] },
  { version: 10, g1Blocks: 2, g1Data: 68,  g2Blocks: 2, g2Data: 69,  ecPerBlock: 18, alignmentPatterns: [6, 28, 50] },
  { version: 11, g1Blocks: 4, g1Data: 81,  g2Blocks: 0, g2Data: 0,   ecPerBlock: 20, alignmentPatterns: [6, 30, 54] },
  { version: 12, g1Blocks: 2, g1Data: 92,  g2Blocks: 2, g2Data: 93,  ecPerBlock: 24, alignmentPatterns: [6, 32, 58] },
  { version: 13, g1Blocks: 4, g1Data: 107, g2Blocks: 0, g2Data: 0,   ecPerBlock: 26, alignmentPatterns: [6, 34, 62] },
  { version: 14, g1Blocks: 3, g1Data: 115, g2Blocks: 1, g2Data: 116, ecPerBlock: 30, alignmentPatterns: [6, 26, 46, 66] },
  { version: 15, g1Blocks: 5, g1Data: 87,  g2Blocks: 1, g2Data: 88,  ecPerBlock: 22, alignmentPatterns: [6, 26, 48, 70] },
  { version: 16, g1Blocks: 5, g1Data: 98,  g2Blocks: 1, g2Data: 99,  ecPerBlock: 24, alignmentPatterns: [6, 26, 50, 74] },
];

// Galois Field GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const EXP_TABLE = new Uint8Array(512);
const LOG_TABLE = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = x;
    EXP_TABLE[i + 255] = x;
    LOG_TABLE[x] = i;
    x <<= 1;
    if (x >= 256) x ^= 0x11d;
  }
})();

function gfMultiply(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  // Coefficients ordered from highest degree x^degree (1) down to constant term x^0
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const nextPoly = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j++) {
      nextPoly[j] ^= poly[j];
      nextPoly[j + 1] ^= gfMultiply(poly[j], EXP_TABLE[i]);
    }
    poly = nextPoly;
  }
  return poly;
}

function calculateErrorCorrection(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const remainder = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ remainder[0];
    for (let j = 0; j < ecCount - 1; j++) {
      remainder[j] = remainder[j + 1] ^ gfMultiply(gen[j + 1], factor);
    }
    remainder[ecCount - 1] = gfMultiply(gen[ecCount], factor);
  }
  return remainder;
}

function computeFormatInfoBits(maskPattern: number): number[] {
  // EC Level L = 0b01
  const data = (0b01 << 3) | (maskPattern & 0x7);
  let d = data << 10;
  const g = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((d >> i) & 1) d ^= g << (i - 10);
  }
  const masked = ((data << 10) | d) ^ 0x5412;
  const bits: number[] = [];
  for (let i = 14; i >= 0; i--) {
    bits.push((masked >> i) & 1);
  }
  return bits;
}

function computeVersionInfoBits(version: number): number {
  let d = version << 12;
  const g = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((d >> i) & 1) d ^= g << (i - 12);
  }
  return (version << 12) | d;
}

function shouldInvertMask(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
    case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
    case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    default: return false;
  }
}

function evaluatePenalty(matrix: boolean[][]): number {
  const n = matrix.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row/col
  for (let r = 0; r < n; r++) {
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (matrix[r][c] === matrix[r][c - 1]) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c++) {
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (matrix[r][c] === matrix[r - 1][c]) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = matrix[r][c];
      if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 ratio preceded or followed by 4 light modules
  const isFinderLike = (line: boolean[], start: number): boolean => {
    const p = [true, false, true, true, true, false, true];
    for (let i = 0; i < 7; i++) {
      if (line[start + i] !== p[i]) return false;
    }
    const leftClear = start >= 4 && !line[start - 1] && !line[start - 2] && !line[start - 3] && !line[start - 4];
    const rightClear =
      start + 10 < line.length &&
      !line[start + 7] &&
      !line[start + 8] &&
      !line[start + 9] &&
      !line[start + 10];
    return leftClear || rightClear;
  };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= n - 7; c++) {
      if (isFinderLike(matrix[r], c)) penalty += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    const colArr = Array.from({ length: n }, (_, r) => matrix[r][c]);
    for (let r = 0; r <= n - 7; r++) {
      if (isFinderLike(colArr, r)) penalty += 40;
    }
  }

  // Rule 4: Proportion of dark modules near 50%
  let darkCount = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) darkCount++;
    }
  }
  const pct = (darkCount * 100) / (n * n);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export function generateQRCodeMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);

  let selectedConfig: QRVersionConfig | null = null;
  for (const cfg of VERSION_CONFIGS) {
    const totalData = cfg.g1Blocks * cfg.g1Data + cfg.g2Blocks * cfg.g2Data;
    const headerBits = 4 + (cfg.version <= 9 ? 8 : 16);
    const maxBytes = Math.floor((totalData * 8 - headerBits) / 8);
    if (bytes.length <= maxBytes) {
      selectedConfig = cfg;
      break;
    }
  }

  if (!selectedConfig) {
    throw new Error(`QR payload (${bytes.length} bytes) exceeds maximum supported capacity (~580 bytes).`);
  }

  const config = selectedConfig;
  const totalDataCodewords = config.g1Blocks * config.g1Data + config.g2Blocks * config.g2Data;
  const size = config.version * 4 + 17;

  // Build Bitstream (Byte Mode 0100)
  const bitStream: number[] = [];
  const pushBits = (value: number, count: number) => {
    for (let i = count - 1; i >= 0; i--) {
      bitStream.push((value >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, config.version <= 9 ? 8 : 16);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const totalDataBits = totalDataCodewords * 8;
  pushBits(0, Math.min(4, totalDataBits - bitStream.length));
  while (bitStream.length % 8 !== 0) {
    bitStream.push(0);
  }

  const padPatterns = [0xec, 0x11];
  let padIdx = 0;
  while (bitStream.length < totalDataBits) {
    pushBits(padPatterns[padIdx % 2], 8);
    padIdx++;
  }

  const allDataCodewords = new Uint8Array(totalDataCodewords);
  for (let i = 0; i < totalDataCodewords; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bitStream[i * 8 + b];
    }
    allDataCodewords[i] = val;
  }

  // Split into RS blocks (Group 1 + Group 2) & compute EC per block
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < config.g1Blocks; i++) {
    const block = allDataCodewords.slice(offset, offset + config.g1Data);
    offset += config.g1Data;
    dataBlocks.push(block);
    ecBlocks.push(calculateErrorCorrection(block, config.ecPerBlock));
  }
  for (let i = 0; i < config.g2Blocks; i++) {
    const block = allDataCodewords.slice(offset, offset + config.g2Data);
    offset += config.g2Data;
    dataBlocks.push(block);
    ecBlocks.push(calculateErrorCorrection(block, config.ecPerBlock));
  }

  // Interleave Data Codewords then EC Codewords
  const maxDataLen = Math.max(config.g1Data, config.g2Data);
  const interleaved: number[] = [];
  for (let colIdx = 0; colIdx < maxDataLen; colIdx++) {
    for (const block of dataBlocks) {
      if (colIdx < block.length) interleaved.push(block[colIdx]);
    }
  }
  for (let colIdx = 0; colIdx < config.ecPerBlock; colIdx++) {
    for (const ec of ecBlocks) {
      interleaved.push(ec[colIdx]);
    }
  }

  const finalBits: number[] = [];
  for (const cw of interleaved) {
    for (let i = 7; i >= 0; i--) {
      finalBits.push((cw >> i) & 1);
    }
  }

  // Build Base Function Pattern Matrix (fixed[r][c] marks un-maskable function modules)
  const baseMatrix: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const isFixed: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      baseMatrix[r][c] = val;
      isFixed[r][c] = true;
    }
  };

  // 1. Finder Patterns & 1px Separators
  const addFinderPattern = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const val =
            dr >= 0 &&
            dr <= 6 &&
            dc >= 0 &&
            dc <= 6 &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFixed(nr, nc, val);
        }
      }
    }
  };

  addFinderPattern(0, 0);
  addFinderPattern(0, size - 7);
  addFinderPattern(size - 7, 0);

  // 2. Alignment Patterns (MUST run before Timing Patterns so intersections are preserved correctly)
  for (const r of config.alignmentPatterns) {
    for (const c of config.alignmentPatterns) {
      // Skip alignment centers that collide with Finder + Separator regions
      const overlapsTopLeft = r <= 8 && c <= 8;
      const overlapsTopRight = r <= 8 && c >= size - 8;
      const overlapsBottomLeft = r >= size - 8 && c <= 8;
      if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) continue;

      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFixed(r + dr, c + dc, val);
        }
      }
    }
  }

  // 3. Timing Patterns (only fill unset modules between finders)
  for (let i = 8; i < size - 8; i++) {
    if (!isFixed[6][i]) setFixed(6, i, i % 2 === 0);
    if (!isFixed[i][6]) setFixed(i, 6, i % 2 === 0);
  }

  // 4. Dark Module
  setFixed(size - 8, 8, true);

  // 5. Version Information (for Version >= 7)
  if (config.version >= 7) {
    const versionBits = computeVersionInfoBits(config.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((versionBits >> i) & 1) === 1;
      const row = Math.floor(i / 3);
      const col = size - 11 + (i % 3);
      setFixed(row, col, bit);
      setFixed(col, row, bit);
    }
  }

  // 6. Reserve Format Information Areas
  for (let i = 0; i < 9; i++) {
    if (!isFixed[8][i]) setFixed(8, i, false);
    if (!isFixed[i][8]) setFixed(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFixed[8][i]) setFixed(8, i, false);
    if (!isFixed[i][8]) setFixed(i, 8, false);
  }

  // Place Data + EC Bits (identical across all masks before masking XOR)
  const rawDataMatrix: boolean[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => baseMatrix[r][c] ?? false)
  );

  let bitIdx = 0;
  let dir = -1;
  let col = size - 1;
  while (col > 0) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = dir === -1 ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!isFixed[row][c]) {
          rawDataMatrix[row][c] = bitIdx < finalBits.length ? finalBits[bitIdx++] === 1 : false;
        }
      }
    }
    dir = -dir;
    col -= 2;
  }

  // Evaluate all 8 Mask Patterns and pick minimum penalty score
  let bestMatrix: boolean[][] | null = null;
  let bestPenalty = Infinity;

  const formatCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
    [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];

  for (let mask = 0; mask < 8; mask++) {
    const candidate = rawDataMatrix.map((rowArr, r) =>
      rowArr.map((val, c) => (isFixed[r][c] ? val : shouldInvertMask(mask, r, c) ? !val : val))
    );

    const formatBits = computeFormatInfoBits(mask);
    for (let i = 0; i < 15; i++) {
      const bit = formatBits[i] === 1;
      const [r, c] = formatCoords1[i];
      candidate[r][c] = bit;
      if (i < 7) {
        candidate[size - 1 - i][8] = bit;
      } else {
        candidate[8][size - 8 + (i - 7)] = bit;
      }
    }

    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = candidate;
    }
  }

  return bestMatrix!;
}

function sanitizeHexColor(color: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : fallback;
}

export function buildQRCodePathData(text: string, sizePx = 220): { pathD: string; sizePx: number } | null {
  try {
    const matrix = generateQRCodeMatrix(text);
    const moduleCount = matrix.length;
    const quietZone = 4;
    const totalUnits = moduleCount + quietZone * 2;
    const moduleSize = sizePx / totalUnits;

    let pathD = '';
    for (let r = 0; r < moduleCount; r++) {
      const y1 = Number(((r + quietZone) * moduleSize).toFixed(2));
      const y2 = Number(((r + quietZone + 1) * moduleSize).toFixed(2));
      const h = (y2 - y1).toFixed(2);
      for (let c = 0; c < moduleCount; c++) {
        if (matrix[r][c]) {
          const x1 = Number(((c + quietZone) * moduleSize).toFixed(2));
          const x2 = Number(((c + quietZone + 1) * moduleSize).toFixed(2));
          const w = (x2 - x1).toFixed(2);
          pathD += `M${x1},${y1}h${w}v${h}h-${w}z `;
        }
      }
    }
    return { pathD, sizePx };
  } catch (e) {
    console.error('QR Generation failed:', e);
    return null;
  }
}

export function generateQRCodeSVG(text: string, sizePx = 220, fgColor = '#000000', bgColor = '#FFFFFF'): string {
  const safeFg = sanitizeHexColor(fgColor, '#000000');
  const safeBg = sanitizeHexColor(bgColor, '#FFFFFF');
  const built = buildQRCodePathData(text, sizePx);
  if (built) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizePx} ${sizePx}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="${safeBg}" rx="8" />
  <path d="${built.pathD}" fill="${safeFg}" />
</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sizePx} ${sizePx}" width="${sizePx}" height="${sizePx}">
  <rect width="100%" height="100%" fill="${safeBg}" />
  <text x="50%" y="50%" text-anchor="middle" fill="${safeFg}" font-size="12" font-family="sans-serif">QR Error</text>
</svg>`;
}
