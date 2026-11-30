import fs from 'fs';
import zlib from 'zlib';

function cropPng(inputPath, outputPath, padding = 12) {
  const buf = fs.readFileSync(inputPath);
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
  let minX = width, maxX = 0, minY = height, maxY = 0;
  const inRowStride = 1 + width * 4;

  for (let y = 0; y < height; y++) {
    const rowStart = y * inRowStride + 1;
    for (let x = 0; x < width; x++) {
      const a = decompressed[rowStart + x * 4 + 3];
      if (a > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const cropX0 = Math.max(0, minX - padding);
  const cropX1 = Math.min(width - 1, maxX + padding);
  const cropY0 = Math.max(0, minY - padding);
  const cropY1 = Math.min(height - 1, maxY + padding);

  const newW = cropX1 - cropX0 + 1;
  const newH = cropY1 - cropY0 + 1;

  console.log(`Cropping ${inputPath} -> ${outputPath}: ${newW}x${newH}`);

  const outRowStride = 1 + newW * 4;
  const outData = Buffer.alloc(outRowStride * newH);

  for (let y = 0; y < newH; y++) {
    const outRowStart = y * outRowStride;
    outData[outRowStart] = 0; // Filter type 0 (None)
    const inY = cropY0 + y;
    const inRowStart = inY * inRowStride + 1;

    for (let x = 0; x < newW; x++) {
      const inX = cropX0 + x;
      const inP = inRowStart + inX * 4;
      const outP = outRowStart + 1 + x * 4;

      outData[outP] = decompressed[inP];
      outData[outP + 1] = decompressed[inP + 1];
      outData[outP + 2] = decompressed[inP + 2];
      outData[outP + 3] = decompressed[inP + 3];
    }
  }

  const recompressed = zlib.deflateSync(outData);

  // Build PNG
  const outChunks = [];
  outChunks.push(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(newW, 0);
  ihdr.writeUInt32BE(newH, 4);
  ihdr[8] = 8; // Bit depth
  ihdr[9] = 6; // Color type RGBA
  ihdr[10] = 0; // Compression
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // Interlace
  outChunks.push(createChunk('IHDR', ihdr));

  // IDAT
  outChunks.push(createChunk('IDAT', recompressed));

  // IEND
  outChunks.push(createChunk('IEND', Buffer.alloc(0)));

  fs.writeFileSync(outputPath, Buffer.concat(outChunks));
  console.log(`Wrote cropped PNG (${fs.statSync(outputPath).size} bytes)`);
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

cropPng('C:/Users/Usuario/.gemini/antigravity/brain/1c5adf28-2ee4-4f62-853c-243ee0ddbc60/.user_uploaded/media_1795550287260_868a0208.png', 'public/logo-tc-white.png');
cropPng('C:/Users/Usuario/.gemini/antigravity/brain/1c5adf28-2ee4-4f62-853c-243ee0ddbc60/.user_uploaded/media_1795550287257_7eb36b38.png', 'public/logo-tc-blue.png');

