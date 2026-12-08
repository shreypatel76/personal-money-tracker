import fs from 'fs';
import path from 'path';
import { PNG } from 'pngjs';

// Draw an authentic iOS 27.2 / ISO 27.2 theme icon with layered glass cards
function renderIcon(size) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;

  // iOS 27.2 Superellipse: (|x/r|^3.8 + |y/r|^3.8) <= 1
  const r = size * 0.475;
  const power = 3.8;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (size * y + x) << 2;

      const nx = Math.abs(x - cx) / r;
      const ny = Math.abs(y - cy) / r;
      const d = Math.pow(nx, power) + Math.pow(ny, power);

      if (d <= 1.0) {
        // iOS 27.2 Electric Blue to Indigo/Violet gradient (#2997FF -> #0071E3 -> #5856D6)
        const t = (x + y) / (2 * size);
        let rVal, gVal, bVal;
        if (t < 0.5) {
          const lt = t / 0.5;
          rVal = Math.round(41 + (0 - 41) * lt);
          gVal = Math.round(151 + (113 - 151) * lt);
          bVal = Math.round(255 + (227 - 255) * lt);
        } else {
          const lt = (t - 0.5) / 0.5;
          rVal = Math.round(0 + (88 - 0) * lt);
          gVal = Math.round(113 + (86 - 113) * lt);
          bVal = Math.round(227 + (214 - 227) * lt);
        }

        // Specular top gloss
        const glossFactor = Math.max(0, 1 - (y / (size * 0.45)));
        rVal = Math.min(255, Math.round(rVal + 55 * glossFactor));
        gVal = Math.min(255, Math.round(gVal + 55 * glossFactor));
        bVal = Math.min(255, Math.round(bVal + 40 * glossFactor));

        // Anti-aliased outer edge
        const edgeAlpha = d > 0.94 ? Math.round(255 * (1 - (d - 0.94) / 0.06)) : 255;

        // --- Card geometry for iOS 27.2 Wallet emblem ---
        const rx = x / size;
        const ry = y / size;

        // Front Card
        const cardX1 = 0.20, cardX2 = 0.80;
        const cardY1 = 0.31, cardY2 = 0.69;
        const cardR = 0.085;

        const inCard =
          rx >= cardX1 && rx <= cardX2 && ry >= cardY1 && ry <= cardY2 &&
          (rx >= cardX1 + cardR || ry >= cardY1 + cardR || Math.hypot((rx - (cardX1 + cardR)) / cardR, (ry - (cardY1 + cardR)) / cardR) <= 1) &&
          (rx <= cardX2 - cardR || ry >= cardY1 + cardR || Math.hypot((rx - (cardX2 - cardR)) / cardR, (ry - (cardY1 + cardR)) / cardR) <= 1) &&
          (rx >= cardX1 + cardR || ry <= cardY2 - cardR || Math.hypot((rx - (cardX1 + cardR)) / cardR, (ry - (cardY2 - cardR)) / cardR) <= 1) &&
          (rx <= cardX2 - cardR || ry <= cardY2 - cardR || Math.hypot((rx - (cardX2 - cardR)) / cardR, (ry - (cardY2 - cardR)) / cardR) <= 1);

        // Gold chip inside card
        const inChip = inCard && rx >= 0.27 && rx <= 0.40 && ry >= 0.42 && ry <= 0.52;

        // Card lines
        const inStripe1 = inCard && rx >= 0.27 && rx <= 0.56 && ry >= 0.58 && ry <= 0.61;
        const inStripe2 = inCard && rx >= 0.27 && rx <= 0.45 && ry >= 0.63 && ry <= 0.65;

        // Apple Card dual holographic circles
        const dotDist1 = Math.hypot((rx - 0.65) / 0.045, (ry - 0.55) / 0.045);
        const dotDist2 = Math.hypot((rx - 0.71) / 0.045, (ry - 0.55) / 0.045);

        if (inChip) {
          // Gold Apple chip
          png.data[idx] = 255;
          png.data[idx + 1] = 185;
          png.data[idx + 2] = 10;
          png.data[idx + 3] = edgeAlpha;
        } else if (inStripe1 || inStripe2) {
          // Card stripe accents
          png.data[idx] = 175;
          png.data[idx + 1] = 185;
          png.data[idx + 2] = 205;
          png.data[idx + 3] = edgeAlpha;
        } else if (dotDist1 <= 1.0) {
          // Coral dot
          png.data[idx] = 255;
          png.data[idx + 1] = 59;
          png.data[idx + 2] = 48;
          png.data[idx + 3] = edgeAlpha;
        } else if (dotDist2 <= 1.0) {
          // Orange dot
          png.data[idx] = 255;
          png.data[idx + 1] = 149;
          png.data[idx + 2] = 0;
          png.data[idx + 3] = edgeAlpha;
        } else if (inCard) {
          // Crisp White Apple Card body with slight gradient
          const cardT = (ry - cardY1) / (cardY2 - cardY1);
          const cw = Math.round(255 - 12 * cardT);
          png.data[idx] = cw;
          png.data[idx + 1] = cw;
          png.data[idx + 2] = cw;
          png.data[idx + 3] = edgeAlpha;
        } else {
          // Background iOS 27.2 gradient
          png.data[idx] = rVal;
          png.data[idx + 1] = gVal;
          png.data[idx + 2] = bVal;
          png.data[idx + 3] = edgeAlpha;
        }
      } else {
        // Transparent outside
        png.data[idx] = 0;
        png.data[idx + 1] = 0;
        png.data[idx + 2] = 0;
        png.data[idx + 3] = 0;
      }
    }
  }

  return PNG.sync.write(png);
}

// Build Windows .ICO format
function createIco(pngBuffers) {
  const count = pngBuffers.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  for (const { buffer, size } of pngBuffers) {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += buffer.length;
  }

  return Buffer.concat([
    header,
    ...dirEntries,
    ...pngBuffers.map((p) => p.buffer),
  ]);
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

console.log('Rendering iOS 27.2 / ISO 27.2 high-end icons...');

const png512 = renderIcon(512);
const png192 = renderIcon(192);
const png180 = renderIcon(180);
const png64 = renderIcon(64);
const png48 = renderIcon(48);
const png32 = renderIcon(32);
const png16 = renderIcon(16);

fs.writeFileSync(path.join(publicDir, 'icon-512.png'), png512);
fs.writeFileSync(path.join(publicDir, 'icon-192.png'), png192);
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), png180);
fs.writeFileSync(path.join(publicDir, 'favicon.png'), png64);

const png256 = renderIcon(256);

const icoBuffer = createIco([
  { buffer: png256, size: 256 },
  { buffer: png64, size: 64 },
  { buffer: png48, size: 48 },
  { buffer: png32, size: 32 },
  { buffer: png16, size: 16 },
]);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), icoBuffer);

console.log('Successfully generated iOS 27.2 / ISO 27.2 theme icons!');
