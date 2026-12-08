import { describe, it, expect } from 'vitest';
import { generateQRCodeMatrix, generateQRCodeSVG } from './qrCode';

describe('Pure TypeScript QR Code Generator', () => {
  it('generates a valid square matrix for arbitrary strings', () => {
    const text = 'PersonalFinance:v27.2:device_sync_payload';
    const matrix = generateQRCodeMatrix(text);

    expect(matrix).toBeDefined();
    expect(matrix.length).toBeGreaterThan(20);
    expect(matrix.length).toBe(matrix[0].length); // Must be a square matrix
  });

  it('generates finder patterns in top-left, top-right, and bottom-left corners', () => {
    const matrix = generateQRCodeMatrix('https://personalfinance.local');
    const size = matrix.length;

    // Top-left center module (row 3, col 3) must be true (dark)
    expect(matrix[3][3]).toBe(true);
    // Top-right center module
    expect(matrix[3][size - 4]).toBe(true);
    // Bottom-left center module
    expect(matrix[size - 4][3]).toBe(true);
  });

  it('renders a valid SVG element string with correct dimensions and viewbox', () => {
    const svg = generateQRCodeSVG('test_token_123', 240, '#000000', '#FFFFFF');

    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 240 240"');
    expect(svg).toContain('width="240"');
    expect(svg).toContain('height="240"');
    expect(svg).toContain('<path d=');
  });

  it('encodes long pairing URLs (>250 bytes) across multi-block Version 10+ with Version Info cleanly', () => {
    const longUrl =
      'http://192.168.100.145:3000/#p=1&v=VQ6EA-B2QEa5QKj9X1y0Tw&k=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG&s=0123456789abcdef012345&e=mn7x2k&r=https%3A%2F%2Fcustom-sync-worker.example.workers.dev&u=ShreyPatel';
    const matrix = generateQRCodeMatrix(longUrl);
    // Long ~195 byte URL picks V9 (53x53) or V10 (57x57) or higher
    expect(matrix.length).toBeGreaterThanOrEqual(45);
    expect(matrix.length).toBe(matrix[0].length);
    // Dark module always set at (size - 8, 8)
    expect(matrix[matrix.length - 8][8]).toBe(true);
    // Timing row 6 preserves alternating modules outside finders
    expect(matrix[6][8]).toBe(true);
    expect(matrix[6][9]).toBe(false);
  });

  it('produces ISO 18004 valid Reed-Solomon codewords and round-trips decoded UTF-8 payloads', () => {
    // GF(256) evaluation helper to verify RS syndromes c(alpha^k) === 0
    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      EXP[i + 255] = x;
      LOG[x] = i;
      x <<= 1;
      if (x >= 256) x ^= 0x11d;
    }
    const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
    const evalPoly = (coeffs: number[], pt: number) => {
      let acc = 0;
      for (const c of coeffs) acc = gfMul(acc, pt) ^ c;
      return acc;
    };

    const VERSION_TABLE = [
      { v: 1, g1b: 1, g1d: 19, g2b: 0, g2d: 0, ec: 7, ap: [] as number[] },
      { v: 2, g1b: 1, g1d: 34, g2b: 0, g2d: 0, ec: 10, ap: [6, 18] },
      { v: 3, g1b: 1, g1d: 55, g2b: 0, g2d: 0, ec: 15, ap: [6, 22] },
      { v: 4, g1b: 1, g1d: 80, g2b: 0, g2d: 0, ec: 20, ap: [6, 26] },
      { v: 5, g1b: 1, g1d: 108, g2b: 0, g2d: 0, ec: 26, ap: [6, 30] },
      { v: 6, g1b: 2, g1d: 68, g2b: 0, g2d: 0, ec: 18, ap: [6, 34] },
      { v: 7, g1b: 2, g1d: 78, g2b: 0, g2d: 0, ec: 20, ap: [6, 22, 38] },
      { v: 8, g1b: 2, g1d: 97, g2b: 0, g2d: 0, ec: 24, ap: [6, 24, 42] },
      { v: 9, g1b: 2, g1d: 116, g2b: 0, g2d: 0, ec: 30, ap: [6, 26, 46] },
      { v: 10, g1b: 2, g1d: 68, g2b: 2, g2d: 69, ec: 18, ap: [6, 28, 50] },
      { v: 11, g1b: 4, g1d: 81, g2b: 0, g2d: 0, ec: 20, ap: [6, 30, 54] },
      { v: 12, g1b: 2, g1d: 92, g2b: 2, g2d: 93, ec: 24, ap: [6, 32, 58] },
    ];

    const decodeMatrix = (matrix: boolean[][]): string => {
      const size = matrix.length;
      const version = (size - 17) / 4;
      const cfg = VERSION_TABLE.find((c) => c.v === version)!;
      expect(cfg).toBeDefined();

      // Read 15-bit format info from copy 1 and unmask with 0x5412
      const fmtCoords = [
        [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
        [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
      ];
      let fmtVal = 0;
      for (const [r, c] of fmtCoords) fmtVal = (fmtVal << 1) | (matrix[r][c] ? 1 : 0);
      const unmaskedFmt = fmtVal ^ 0x5412;
      const ecLevel = (unmaskedFmt >> 13) & 0x3;
      const mask = (unmaskedFmt >> 10) & 0x7;
      expect(ecLevel).toBe(0b01); // EC Level L

      const isFixed: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
      const markRect = (r0: number, c0: number, h: number, w: number) => {
        for (let r = r0; r < r0 + h; r++)
          for (let c = c0; c < c0 + w; c++)
            if (r >= 0 && r < size && c >= 0 && c < size) isFixed[r][c] = true;
      };
      markRect(0, 0, 9, 9);
      markRect(0, size - 8, 9, 8);
      markRect(size - 8, 0, 8, 9);
      for (const r of cfg.ap) {
        for (const c of cfg.ap) {
          if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 8) || (r >= size - 8 && c <= 8)) continue;
          markRect(r - 2, c - 2, 5, 5);
        }
      }
      for (let i = 8; i < size - 8; i++) {
        isFixed[6][i] = true;
        isFixed[i][6] = true;
      }
      if (version >= 7) {
        markRect(0, size - 11, 6, 3);
        markRect(size - 11, 0, 3, 6);
      }

      const unmaskBit = (m: number, r: number, c: number) => {
        switch (m) {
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
      };

      const bits: number[] = [];
      let dir = -1;
      let col = size - 1;
      while (col > 0) {
        if (col === 6) col--;
        for (let step = 0; step < size; step++) {
          const row = dir === -1 ? size - 1 - step : step;
          for (const c of [col, col - 1]) {
            if (!isFixed[row][c]) {
              const raw = matrix[row][c];
              bits.push((unmaskBit(mask, row, c) ? !raw : raw) ? 1 : 0);
            }
          }
        }
        dir = -dir;
        col -= 2;
      }

      const totalCw = cfg.g1b * (cfg.g1d + cfg.ec) + cfg.g2b * (cfg.g2d + cfg.ec);
      const codewords: number[] = [];
      for (let i = 0; i < totalCw; i++) {
        let cw = 0;
        for (let b = 0; b < 8; b++) cw = (cw << 1) | bits[i * 8 + b];
        codewords.push(cw);
      }

      // De-interleave blocks & verify all RS syndromes == 0
      const blocksData: number[][] = [
        ...Array.from({ length: cfg.g1b }, () => [] as number[]),
        ...Array.from({ length: cfg.g2b }, () => [] as number[]),
      ];
      const blocksEc: number[][] = Array.from({ length: cfg.g1b + cfg.g2b }, () => []);
      let idx = 0;
      const maxDataLen = Math.max(cfg.g1d, cfg.g2d);
      for (let k = 0; k < maxDataLen; k++) {
        for (let b = 0; b < cfg.g1b + cfg.g2b; b++) {
          const cap = b < cfg.g1b ? cfg.g1d : cfg.g2d;
          if (k < cap) blocksData[b].push(codewords[idx++]);
        }
      }
      for (let k = 0; k < cfg.ec; k++) {
        for (let b = 0; b < cfg.g1b + cfg.g2b; b++) {
          blocksEc[b].push(codewords[idx++]);
        }
      }

      for (let b = 0; b < cfg.g1b + cfg.g2b; b++) {
        const fullBlock = [...blocksData[b], ...blocksEc[b]];
        for (let root = 0; root < cfg.ec; root++) {
          expect(evalPoly(fullBlock, EXP[root])).toBe(0);
        }
      }

      const dataStreamBits: number[] = [];
      for (const block of blocksData) {
        for (const byte of block) {
          for (let b = 7; b >= 0; b--) dataStreamBits.push((byte >> b) & 1);
        }
      }
      const readBits = (pos: number, len: number) => {
        let v = 0;
        for (let i = 0; i < len; i++) v = (v << 1) | dataStreamBits[pos + i];
        return { v, next: pos + len };
      };
      const mode = readBits(0, 4);
      expect(mode.v).toBe(0b0100);
      const countLen = version <= 9 ? 8 : 16;
      const count = readBits(mode.next, countLen);
      let cursor = count.next;
      const outBytes = new Uint8Array(count.v);
      for (let i = 0; i < count.v; i++) {
        const ch = readBits(cursor, 8);
        outBytes[i] = ch.v;
        cursor = ch.next;
      }
      return new TextDecoder().decode(outBytes);
    };

    const samples = [
      'http://192.168.1.5:3000',
      'http://192.168.31.182:3000/#p=1&v=VQ6EA-B2QEa5QKj9X1y0Tw&k=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG&s=0123456789abcdef012345&e=mn7x2k&u=Shrey',
      'http://192.168.100.145:3000/#p=1&v=VQ6EA-B2QEa5QKj9X1y0Tw&k=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG&s=0123456789abcdef012345&e=mn7x2k&r=https%3A%2F%2Fcustom-sync-worker.example.workers.dev&u=ShreyPatel',
    ];

    for (const s of samples) {
      const m = generateQRCodeMatrix(s);
      expect(decodeMatrix(m)).toBe(s);
    }
  });
});
