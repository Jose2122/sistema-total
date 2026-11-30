import fs from 'fs';
import zlib from 'zlib';

function createPwaIcon(logoPath, outputPath, size = 512) {
  const buf = fs.readFileSync(logoPath);
  let pos = 8;
  let idatBuffers = [];
  let width = 0, height = 0;

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.slice(pos + 4, pos + 8).toString('ascii');
    const data = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idatBuffers.push(data);
    }
    pos += 12 + len;
  }

  const decompressed = zlib.inflateSync(Buffer.concat(idatBuffers));
  const inStride = 1 + width * 4;

  // Target canvas: size x size with dark background #0d1424 (rgb: 13, 20, 36)
  const outStride = 1 + size * 4;
  const outData = Buffer.alloc(outStride * size);

  // Compute scale so logo fits nicely inside (80% of width)
  const targetW = Math.round(size * 0.82);
  const scale = targetW / width;
  const targetH = Math.round(height * scale);

  const offsetX = Math.round((size - targetW) / 2);
  const offsetY = Math.round((size - targetH) / 2);

  for (let y = 0; y < size; y++) {
    const outRow = y * outStride;
    outData[outRow] = 0; // Filter 0

    for (let x = 0; x < size; x++) {
      const outP = outRow + 1 + x * 4;
      // Default dark theme background
      let bgR = 13, bgG = 20, bgB = 36, bgA = 255;

      // Check if within logo rect
      if (x >= offsetX && x < offsetX + targetW && y >= offsetY && y < offsetY + targetH) {
        const inX = Math.min(width - 1, Math.floor((x - offsetX) / scale));
        const inY = Math.min(height - 1, Math.floor((y - offsetY) / scale));
        const inP = inY * inStride + 1 + inX * 4;

        const srcR = decompressed[inP];
        const srcG = decompressed[inP + 1];
        const srcB = decompressed[inP + 2];
        const srcA = decompressed[inP + 3] / 255;

        // Alpha blend over background
        outData[outP] = Math.round(srcR * srcA + bgR * (1 - srcA));
        outData[outP + 1] = Math.round(srcG * srcA + bgG * (1 - srcA));
        outData[outP + 2] = Math.round(srcB * srcA + bgB * (1 - srcA));
        outData[outP + 3] = 255;
      } else {
        outData[outP] = bgR;
        outData[outP + 1] = bgG;
        outData[outP + 2] = bgB;
        outData[outP + 3] = bgA;
      }
    }
  }

  const recompressed = zlib.deflateSync(outData);

  const outChunks = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  outChunks.push(createChunk('IHDR', ihdr));
  outChunks.push(createChunk('IDAT', recompressed));
  outChunks.push(createChunk('IEND', Buffer.alloc(0)));

  fs.writeFileSync(outputPath, Buffer.concat(outChunks));
  console.log(`Saved PWA square icon ${size}x${size} to ${outputPath}`);
}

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
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

createPwaIcon('public/logo-tc-white.png', 'public/logo-tc-transparent.png', 512);

