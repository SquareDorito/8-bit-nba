import { deflateSync } from 'node:zlib';
import { fetchGameMeta, getDemoMeta } from './_gameMeta.js';

// Crisp 5x7 8-bit arcade bitmap font (A-Z, 0-9, punctuation)
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '#': ['01010', '11111', '01010', '01010', '11111', '01010', '00000'],
  '@': ['01110', '10001', '10111', '10101', '10110', '10000', '01111'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '•': ['00000', '00000', '01110', '01110', '01110', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function hexToRgb(hex) {
  const clean = String(hex || '#2563eb').replace(/^#/, '');
  const n = parseInt(clean.length === 6 ? clean : '2563eb', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blendRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function ensureVibrantRgb(rgb) {
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (lum < 0.22) {
    return blendRgb(rgb, [255, 255, 255], 0.35);
  }
  return rgb;
}

class PixelCanvas {
  constructor(width, height) {
    this.w = width;
    this.h = height;
    this.buf = new Uint8Array(width * height * 3);
  }

  setPixel(x, y, rgb) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.buf[i] = rgb[0];
    this.buf[i + 1] = rgb[1];
    this.buf[i + 2] = rgb[2];
  }

  fillRect(x, y, w, h, rgb) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + w));
    const y1 = Math.min(this.h, Math.floor(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const i = (py * this.w + px) * 3;
        this.buf[i] = rgb[0];
        this.buf[i + 1] = rgb[1];
        this.buf[i + 2] = rgb[2];
      }
    }
  }

  strokeRect(x, y, w, h, thick, rgb) {
    this.fillRect(x, y, w, thick, rgb);
    this.fillRect(x, y + h - thick, w, thick, rgb);
    this.fillRect(x, y, thick, h, rgb);
    this.fillRect(x + w - thick, y, thick, h, rgb);
  }

  fillCircle(cx, cy, r, rgb) {
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r2) {
          this.setPixel(Math.round(cx + dx), Math.round(cy + dy), rgb);
        }
      }
    }
  }

  measureText(text, scale) {
    const str = String(text || '').toUpperCase();
    return Math.max(0, str.length * 6 * scale - scale);
  }

  drawText(text, x, y, scale, rgb, align = 'left', shadowRgb = null) {
    const str = String(text || '').toUpperCase();
    const tw = this.measureText(str, scale);
    let sx = Math.round(x);
    if (align === 'center') sx = Math.round(x - tw / 2);
    else if (align === 'right') sx = Math.round(x - tw);
    const sy = Math.round(y);

    if (shadowRgb) {
      this.drawTextRaw(str, sx + Math.max(1, Math.floor(scale / 2)), sy + Math.max(1, Math.floor(scale / 2)), scale, shadowRgb);
    }
    this.drawTextRaw(str, sx, sy, scale, rgb);
  }

  drawTextRaw(str, sx, sy, scale, rgb) {
    for (let cIdx = 0; cIdx < str.length; cIdx++) {
      const ch = str[cIdx];
      const glyph = FONT_5X7[ch] || FONT_5X7[' '];
      const gx = sx + cIdx * 6 * scale;
      for (let row = 0; row < 7; row++) {
        const line = glyph[row];
        for (let col = 0; col < 5; col++) {
          if (line[col] === '1') {
            this.fillRect(gx + col * scale, sy + row * scale, scale, scale, rgb);
          }
        }
      }
    }
  }

  // Scales native retro pixel canvas by integer factor and encodes to valid PNG
  toPngBuffer(pixelScale = 4) {
    const outW = this.w * pixelScale;
    const outH = this.h * pixelScale;
    const rowBytes = 1 + outW * 3;
    const raw = Buffer.allocUnsafe(rowBytes * outH);

    for (let ny = 0; ny < this.h; ny++) {
      const srcRow = ny * this.w * 3;
      const singleRow = Buffer.allocUnsafe(rowBytes);
      singleRow[0] = 0; // PNG filter type None
      let dst = 1;
      for (let nx = 0; nx < this.w; nx++) {
        const si = srcRow + nx * 3;
        const r = this.buf[si];
        const g = this.buf[si + 1];
        const b = this.buf[si + 2];
        for (let k = 0; k < pixelScale; k++) {
          singleRow[dst++] = r;
          singleRow[dst++] = g;
          singleRow[dst++] = b;
        }
      }
      for (let sy = 0; sy < pixelScale; sy++) {
        singleRow.copy(raw, (ny * pixelScale + sy) * rowBytes);
      }
    }

    const compressed = deflateSync(raw, { level: 6 });
    return encodePng(outW, outH, compressed);
  }
}

// Precomputed CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, idatData) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idatData),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderOgImage(meta) {
  // 300 x 157 native 8-bit canvas -> 4x scale = 1200 x 628 (~1200x630 crisp OG PNG!)
  const W = 300;
  const H = 157;
  const g = new PixelCanvas(W, H);

  const bgDeep = hexToRgb('#0b0e18');
  const panel = hexToRgb('#12182b');
  const border = hexToRgb('#2d3e63');
  const gold = hexToRgb('#facc15');
  const cyan = hexToRgb('#38bdf8');
  const white = hexToRgb('#f8fafc');
  const dim = hexToRgb('#94a3b8');
  const shadow = hexToRgb('#05070e');
  const wood1 = hexToRgb('#d99b52');
  const wood2 = hexToRgb('#c88b43');
  const awayRgb = ensureVibrantRgb(hexToRgb(meta.away.color));
  const homeRgb = ensureVibrantRgb(hexToRgb(meta.home.color));

  // Dark arena backdrop
  g.fillRect(0, 0, W, H, bgDeep);

  // Subtle retro pixel bleacher rows in upper arena
  for (let row = 0; row < 3; row++) {
    const ry = 26 + row * 7;
    g.fillRect(0, ry, W, 6, row % 2 === 0 ? hexToRgb('#0f1526') : hexToRgb('#131b30'));
    for (let fx = 6; fx < W - 6; fx += 6) {
      if ((fx + row * 11) % 5 === 0) continue;
      const fanCol = (fx + row) % 3 === 0 ? homeRgb : (fx + row) % 3 === 1 ? awayRgb : hexToRgb('#334155');
      g.fillRect(fx, ry + 2, 3, 3, blendRgb(fanCol, bgDeep, 0.45));
    }
  }

  // Mini 8-bit hardwood court strip in lower background
  const courtTop = 108;
  for (let y = courtTop; y < 141; y++) {
    g.fillRect(0, y, W, 1, Math.floor((y - courtTop) / 4) % 2 === 0 ? wood1 : wood2);
  }
  // Left & right painted keys on mini court
  g.fillRect(0, 114, 42, 20, blendRgb(awayRgb, wood1, 0.25));
  g.strokeRect(0, 114, 42, 20, 1, white);
  g.fillRect(W - 42, 114, 42, 20, blendRgb(homeRgb, wood1, 0.25));
  g.strokeRect(W - 42, 114, 42, 20, 1, white);
  // Half court line & center circle
  g.fillRect(149, courtTop, 2, 33, white);
  g.fillCircle(150, 124, 9, white);
  g.fillCircle(150, 124, 7, homeRgb);

  // Top split team color stripe
  g.fillRect(0, 0, W / 2, 4, awayRgb);
  g.fillRect(W / 2, 0, W / 2, 4, homeRgb);

  // Top Header Bar: HOOPBIT.TV + LIVE / STATUS PILL
  g.fillRect(0, 4, W, 22, hexToRgb('#070b14'));
  g.fillRect(0, 25, W, 1, border);

  // Pixel basketball icon
  g.fillRect(12, 10, 9, 9, hexToRgb('#ea580c'));
  g.strokeRect(12, 10, 9, 9, 1, hexToRgb('#431407'));
  g.fillRect(14, 12, 2, 2, hexToRgb('#fdba74'));
  g.drawText('HOOPBIT.TV', 26, 11, 1, gold, 'left', shadow);

  const isLive = meta.phase === 'in';
  const isPost = meta.phase === 'post';
  const isDemo = meta.phase === 'demo';
  const isPre = meta.phase === 'pre';

  const statusText = isLive
    ? `LIVE • ${meta.statusDetail}`
    : isDemo
      ? 'DEMO #999000'
      : isPost
        ? 'FINAL • 8-BIT REPLAY'
        : meta.statusDetail || 'PREGAME';

  const pillBg = isLive
    ? hexToRgb('#dc2626')
    : isDemo
      ? hexToRgb('#0e7490')
      : isPost
        ? hexToRgb('#1e293b')
        : hexToRgb('#312e81');
  const pillBorder = isLive
    ? hexToRgb('#fca5a5')
    : isDemo
      ? cyan
      : isPost
        ? hexToRgb('#64748b')
        : hexToRgb('#818cf8');

  const pillTextW = g.measureText(statusText, 1);
  const dotPad = isLive ? 9 : 0;
  const pillW = Math.min(180, pillTextW + 14 + dotPad);
  const pillX = W - pillW - 10;
  g.fillRect(pillX, 8, pillW, 13, pillBg);
  g.strokeRect(pillX, 8, pillW, 13, 1, pillBorder);
  if (isLive) {
    g.fillCircle(pillX + 7, 14, 2, white);
  }
  g.drawText(statusText.slice(0, 26), pillX + 7 + dotPad, 11, 1, white);

  // Main Centerpiece Scoreboard Cards (AWAY @ HOME)
  const cardY = 34;
  const cardH = 82;
  const cardW = 122;

  // AWAY card
  g.fillRect(14, cardY, cardW, cardH, panel);
  g.strokeRect(14, cardY, cardW, cardH, 2, awayRgb);
  g.fillRect(16, cardY + 2, cardW - 4, 4, awayRgb);

  g.drawText(meta.away.record ? `AWAY ${meta.away.record}` : 'AWAY', 14 + cardW / 2, cardY + 11, 1, dim, 'center');
  g.drawText(meta.away.abbr, 14 + cardW / 2, cardY + 24, 3, white, 'center', shadow);
  g.drawText(meta.away.shortName.slice(0, 14), 14 + cardW / 2, cardY + 49, 1, hexToRgb('#cbd5e1'), 'center');
  if (!isPre) {
    g.drawText(meta.away.score, 14 + cardW / 2, cardY + 60, 2, gold, 'center', shadow);
  } else {
    g.drawText('PREGAME', 14 + cardW / 2, cardY + 64, 1, cyan, 'center');
  }

  // Center "@" emblem
  g.fillRect(140, 62, 20, 22, hexToRgb('#090e1c'));
  g.strokeRect(140, 62, 20, 22, 1, border);
  g.drawText('@', 150, 66, 2, cyan, 'center', shadow);

  // HOME card
  const homeX = W - 14 - cardW;
  g.fillRect(homeX, cardY, cardW, cardH, panel);
  g.strokeRect(homeX, cardY, cardW, cardH, 2, homeRgb);
  g.fillRect(homeX + 2, cardY + 2, cardW - 4, 4, homeRgb);

  g.drawText(meta.home.record ? `HOME ${meta.home.record}` : 'HOME', homeX + cardW / 2, cardY + 11, 1, dim, 'center');
  g.drawText(meta.home.abbr, homeX + cardW / 2, cardY + 24, 3, white, 'center', shadow);
  g.drawText(meta.home.shortName.slice(0, 14), homeX + cardW / 2, cardY + 49, 1, hexToRgb('#cbd5e1'), 'center');
  if (!isPre) {
    g.drawText(meta.home.score, homeX + cardW / 2, cardY + 60, 2, gold, 'center', shadow);
  } else {
    g.drawText('PREGAME', homeX + cardW / 2, cardY + 64, 1, cyan, 'center');
  }

  // Bottom broadcast bar (guaranteed non-overlapping left venue + right URL)
  g.fillRect(0, 141, W, 16, hexToRgb('#070b14'));
  g.fillRect(0, 141, W, 1, border);
  g.drawText(meta.venue.slice(0, 22), 10, 146, 1, dim, 'left');
  g.drawText('HOOPBIT.KENNOH.XYZ', W - 10, 146, 1, cyan, 'right');

  return g.toPngBuffer(4);
}

export default async function handler(req, res) {
  const rawEvent = Array.isArray(req.query?.event) ? req.query.event[0] : req.query?.event;
  const eventId = String(rawEvent || '999000');
  const meta = (await fetchGameMeta(eventId)) || getDemoMeta();

  const png = renderOgImage(meta);

  const cacheControl =
    meta.phase === 'post'
      ? 'public, s-maxage=3600, stale-while-revalidate=86400'
      : meta.phase === 'in'
        ? 'public, s-maxage=15, stale-while-revalidate=30'
        : 'public, s-maxage=60, stale-while-revalidate=300';

  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', cacheControl);
  return res.status(200).send(png);
}
