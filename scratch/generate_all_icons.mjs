import fs from 'fs';
import zlib from 'zlib';

function createIconWithBackground(logoPath, outputPath, size, logoScaleRatio = 0.72) {
  const buf = fs.readFileSync(logoPath);
  let pos = 8, idatBuffers = [], inW = 0, inH = 0;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.slice(pos + 4, pos + 8).toString('ascii');
    const data = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { inW = data.readUInt32BE(0); inH = data.readUInt32BE(4); }
    else if (type === 'IDAT') { idatBuffers.push(data); }
    pos += 12 + len;
  }
  const decompressed = zlib.inflateSync(Buffer.concat(idatBuffers));
  const inRowStride = 1 + inW * 4;

  const targetW = Math.round(size * logoScaleRatio);
  const scale = targetW / inW;
  const targetH = Math.round(inH * scale);

  const offsetX = Math.round((size - targetW) / 2);
  const offsetY = Math.round((size - targetH) / 2);

  const outRowStride = 1 + size * 4;
  const outData = Buffer.alloc(outRowStride * size);

  // Background color: #0a1120 (Total Clean Deep Navy)
  const bgR = 10, bgG = 17, bgB = 32;

  for (let y = 0; y < size; y++) {
    const outRow = y * outRowStride;
    outData[outRow] = 0;

    for (let x = 0; x < size; x++) {
      const outP = outRow + 1 + x * 4;

      if (x >= offsetX && x < offsetX + targetW && y >= offsetY && y < offsetY + targetH) {
        const inX = Math.min(inW - 1, Math.floor((x - offsetX) / scale));
        const inY = Math.min(inH - 1, Math.floor((y - offsetY) / scale));
        const inP = inY * inRowStride + 1 + inX * 4;

        const srcR = decompressed[inP];
        const srcG = decompressed[inP + 1];
        const srcB = decompressed[inP + 2];
        const srcA = decompressed[inP + 3] / 255;

        // Blend white logo onto deep navy background
        outData[outP] = Math.round(srcR * srcA + bgR * (1 - srcA));
        outData[outP + 1] = Math.round(srcG * srcA + bgG * (1 - srcA));
        outData[outP + 2] = Math.round(srcB * srcA + bgB * (1 - srcA));
        outData[outP + 3] = 255; // 100% opaque for Apple & Android
      } else {
        outData[outP] = bgR;
        outData[outP + 1] = bgG;
        outData[outP + 2] = bgB;
        outData[outP + 3] = 255;
      }
    }
  }

  const recompressed = zlib.deflateSync(outData);

  function createChunk(type, data) {
    const len = data.length;
    const chunk = Buffer.alloc(12 + len);
    chunk.writeUInt32BE(len, 0);
    chunk.write(type, 4);
    data.copy(chunk, 8);
    const crc = crc32(Buffer.concat([Buffer.from(type), data]));
    chunk.writeUInt32BE(crc, 8 + len);
    return chunk;
  }

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c;
  }
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  const outChunks = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  outChunks.push(createChunk('IHDR', ihdr));
  outChunks.push(createChunk('IDAT', recompressed));
  outChunks.push(createChunk('IEND', Buffer.alloc(0)));

  fs.writeFileSync(outputPath, Buffer.concat(outChunks));
  console.log(`Generated ${size}x${size} icon -> ${outputPath}`);
}

// 1. Apple Touch Icon for iPhone / iPad Home Screen (180x180)
createIconWithBackground('public/logo-tc-white.png', 'public/apple-touch-icon.png', 180, 0.75);

// 2. Android Chrome standard icons (192x192 & 512x512)
createIconWithBackground('public/logo-tc-white.png', 'public/icon-192.png', 192, 0.75);
createIconWithBackground('public/logo-tc-white.png', 'public/icon-512.png', 512, 0.75);

// 3. Android Adaptive Maskable Icon (safe zone ~60% scale)
createIconWithBackground('public/logo-tc-white.png', 'public/icon-maskable.png', 512, 0.60);

// 4. Overwrite logo-tc-transparent.png with crisp icon as fallback
createIconWithBackground('public/logo-tc-white.png', 'public/logo-tc-transparent.png', 512, 0.75);

