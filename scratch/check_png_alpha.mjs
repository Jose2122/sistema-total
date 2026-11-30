import fs from 'fs';

// Check PNG IHDR chunk
const buf = fs.readFileSync('public/logo-tc-white.png');
const width = buf.readUInt32BE(16);
const height = buf.readUInt32BE(20);
const colorType = buf[25]; // 6 is RGBA, 2 is RGB, 0 is grayscale
console.log(`White logo: ${width}x${height}, colorType: ${colorType} (${colorType === 6 ? 'RGBA with transparency' : colorType === 2 ? 'RGB solid' : 'Other'})`);

const bufBlue = fs.readFileSync('public/logo-tc-blue.png');
console.log(`Blue logo: ${bufBlue.readUInt32BE(16)}x${bufBlue.readUInt32BE(20)}, colorType: ${bufBlue[25]}`);

