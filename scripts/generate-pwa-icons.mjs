import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = [18, 38, 63, 255]; // #12263F
  const white = [248, 250, 252, 255];
  const amber = [245, 163, 0, 255];
  const rust = [204, 85, 28, 255];

  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.68 : 0.84;
  const rOuter = (size * scale) / 2;
  const rInner = rOuter * 0.84;
  const cornerR = maskable ? 0 : size * 0.18;

  function setPx(x, y, col, alpha = 1) {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const i = (y * size + x) * 4;
    const a = alpha;
    buf[i] = Math.round(buf[i] * (1 - a) + col[0] * a);
    buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + col[1] * a);
    buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + col[2] * a);
    buf[i + 3] = 255;
  }

  // Fill background (rounded rect for any, full bleed for maskable)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let inside = true;
      if (cornerR > 0) {
        const dx = Math.max(cornerR - x, 0, x - (size - 1 - cornerR));
        const dy = Math.max(cornerR - y, 0, y - (size - 1 - cornerR));
        if (dx * dx + dy * dy > cornerR * cornerR) inside = false;
      }
      const i = (y * size + x) * 4;
      if (inside) {
        buf[i] = bg[0];
        buf[i + 1] = bg[1];
        buf[i + 2] = bg[2];
        buf[i + 3] = 255;
      } else {
        buf[i] = 0;
        buf[i + 1] = 0;
        buf[i + 2] = 0;
        buf[i + 3] = 0;
      }
    }
  }

  // Draw globe ring + diagonal express arrow swoosh + GS monogram mark
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Outer globe ring
      if (dist >= rInner && dist <= rOuter) {
        setPx(x, y, white, 0.92);
      }

      // Latitude bands
      const latDist = Math.abs(dy);
      if (dist <= rInner && (Math.abs(latDist - rInner * 0.42) < size * 0.015)) {
        setPx(x, y, white, 0.35);
      }

      // Diagonal express swoosh stripe from bottom-left to top-right
      const nx = dx / (size * scale);
      const ny = dy / (size * scale);
      // Line y = -0.78 * x + offset
      const lineDist = Math.abs(ny + 0.72 * nx);
      if (nx >= -0.44 && nx <= 0.44 && lineDist < 0.055) {
        setPx(x, y, lineDist < 0.025 ? amber : rust, 1);
      }

      // Arrowhead at top-right (nx ~ 0.35, ny ~ -0.26)
      const ax = nx - 0.32;
      const ay = ny + 0.23;
      if (ax >= -0.06 && ax <= 0.14 && ay >= -0.14 && ay <= 0.06 && (ax - ay) <= 0.16 && (-ax - ay) <= 0.09) {
        setPx(x, y, amber, 1);
      }
    }
  }

  return encodePNG(size, size, buf);
}

const pub = path.resolve(process.cwd(), 'public');
fs.mkdirSync(pub, { recursive: true });
fs.writeFileSync(path.join(pub, 'pwa-192x192.png'), drawIcon(192, false));
fs.writeFileSync(path.join(pub, 'pwa-512x512.png'), drawIcon(512, false));
fs.writeFileSync(path.join(pub, 'pwa-maskable-512x512.png'), drawIcon(512, true));
fs.writeFileSync(path.join(pub, 'apple-touch-icon.png'), drawIcon(180, true));
console.log('Generated PWA PNG icons in public/');
