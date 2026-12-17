import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../assets');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderFridayOrb(size) {
  const buf = Buffer.alloc(size * size * 4);
  const half = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.hypot(dx, dy);
      const idx = (y * size + x) * 4;

      // Dark obsidian circular badge with molten-gold HUD rings and core
      if (dist > 0.98) {
        buf[idx + 3] = 0;
        continue;
      }

      const edgeAlpha = dist > 0.92 ? Math.max(0, Math.min(1, (0.98 - dist) / 0.06)) : 1;

      // Base dark warm background (#090A0D)
      let r = 9;
      let g = 10;
      let b = 13;

      // Outer gold bezel ring
      const outerRing = Math.exp(-Math.pow((dist - 0.86) / 0.032, 2));
      // Middle dashed/arc-style gold ring
      const angle = Math.atan2(dy, dx);
      const arcMask = 0.55 + 0.45 * Math.sin(angle * 4);
      const midRing = Math.exp(-Math.pow((dist - 0.64) / 0.028, 2)) * arcMask;
      // Warm atmospheric glow
      const aura = Math.exp(-Math.pow(dist / 0.48, 2)) * 0.55;
      // Molten gold core sphere (#FFB020 -> #FFE2A8 highlight)
      const core = dist < 0.34 ? 1 : Math.exp(-Math.pow((dist - 0.34) / 0.06, 2));

      r = Math.min(255, Math.round(r + outerRing * 210 + midRing * 195 + aura * 180 + core * 245));
      g = Math.min(255, Math.round(g + outerRing * 145 + midRing * 135 + aura * 110 + core * 185));
      b = Math.min(255, Math.round(b + outerRing * 45 + midRing * 40 + aura * 24 + core * 68));

      // Top-left specular highlight on core
      if (dist < 0.32) {
        const spec = Math.exp(-Math.pow(Math.hypot(dx + 0.09, dy + 0.09) / 0.16, 2));
        r = Math.min(255, Math.round(r + spec * 40));
        g = Math.min(255, Math.round(g + spec * 65));
        b = Math.min(255, Math.round(b + spec * 110));
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = Math.round(edgeAlpha * 255);
    }
  }

  return encodePng(size, size, buf);
}

function encodeIco(pngEntries) {
  // Windows ICO supports PNG-encoded image payloads directly inside ICONDIR entries
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(pngEntries.length, 4);

  const dirEntries = [];
  let offset = 6 + pngEntries.length * 16;

  for (const entry of pngEntries) {
    const dir = Buffer.alloc(16);
    dir[0] = entry.size >= 256 ? 0 : entry.size;
    dir[1] = entry.size >= 256 ? 0 : entry.size;
    dir[2] = 0; // palette
    dir[3] = 0; // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(entry.buffer.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += entry.buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.buffer)]);
}

fs.mkdirSync(ASSETS_DIR, { recursive: true });

const icon256 = renderFridayOrb(256);
const icon64 = renderFridayOrb(64);
const icon48 = renderFridayOrb(48);
const icon32 = renderFridayOrb(32);
const icon16 = renderFridayOrb(16);

fs.writeFileSync(path.join(ASSETS_DIR, 'icon.png'), icon256);
fs.writeFileSync(path.join(ASSETS_DIR, 'tray.png'), icon32);
fs.writeFileSync(
  path.join(ASSETS_DIR, 'icon.ico'),
  encodeIco([
    { size: 256, buffer: icon256 },
    { size: 64, buffer: icon64 },
    { size: 48, buffer: icon48 },
    { size: 32, buffer: icon32 },
    { size: 16, buffer: icon16 },
  ])
);

console.log('Generated FRIDAY desktop icons in', ASSETS_DIR);
