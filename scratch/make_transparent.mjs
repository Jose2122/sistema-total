import fs from 'fs';
import zlib from 'zlib';

function makeBlackTransparent(inputPath, outputPath) {
  const buf = fs.readFileSync(inputPath);
  
  // Parse PNG chunks
  let pos = 8;
  const chunks = [];
  let idatBuffers = [];
  let width = 0, height = 0;

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.slice(pos + 4, pos + 8).toString('ascii');
    const data = buf.slice(pos + 8, pos + 8 + len);
    const crc = buf.readUInt32BE(pos + 8 + len);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idatBuffers.push(data);
    }
    chunks.push({ len, type, data, crc });
    pos += 12 + len;
  }

  const compressed = Buffer.concat(idatBuffers);
  const decompressed = zlib.inflateSync(compressed);
  
  // Format: (1 filter byte + width * 4 bytes per row)
  const rowStride = 1 + width * 4;
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowStride + 1; // skip filter byte
    for (let x = 0; x < width; x++) {
      const p = rowStart + x * 4;
      const r = decompressed[p];
      const g = decompressed[p + 1];
      const b = decompressed[p + 2];
      // If pixel is near black (background), make alpha 0
      if (r < 18 && g < 18 && b < 18) {
        decompressed[p + 3] = 0;
      }
    }
  }

  const recompressed = zlib.deflateSync(decompressed);

  // Build new PNG
  const outChunks = [];
  outChunks.push(buf.slice(0, 8)); // PNG signature

  // IHDR
  const ihdrChunk = chunks.find(c => c.type === 'IHDR');
  const ihdrBuf = Buffer.alloc(12 + ihdrChunk.len);
  ihdrBuf.writeUInt32BE(ihdrChunk.len, 0);
  ihdrBuf.write('IHDR', 4);
  ihdrChunk.data.copy(ihdrBuf, 8);
  ihdrBuf.writeUInt32BE(ihdrChunk.crc, 8 + ihdrChunk.len);
  outChunks.push(ihdrBuf);

  // New IDAT
  const idatBuf = Buffer.alloc(12 + recompressed.length);
  idatBuf.writeUInt32BE(recompressed.length, 0);
  idatBuf.write('IDAT', 4);
  recompressed.copy(idatBuf, 8);
  // Calculate CRC for IDAT (type + data)
  const crcData = Buffer.concat([Buffer.from('IDAT'), recompressed]);
  const crc = crc32(crcData);
  idatBuf.writeUInt32BE(crc, 8 + recompressed.length);
  outChunks.push(idatBuf);

  // IEND
  const iendBuf = Buffer.alloc(12);
  iendBuf.writeUInt32BE(0, 0);
  iendBuf.write('IEND', 4);
  iendBuf.writeUInt32BE(0xae426082, 8);
  outChunks.push(iendBuf);

  fs.writeFileSync(outputPath, Buffer.concat(outChunks));
  console.log('Saved transparent logo:', outputPath);
}

// Standard CRC32 table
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

try {
  makeBlackTransparent('public/logo-tc-white.png', 'public/logo-tc-transparent.png');
} catch (e) {
  console.error('Error in makeBlackTransparent:', e);
}

