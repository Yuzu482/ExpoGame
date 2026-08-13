import fs from 'node:fs';
import zlib from 'node:zlib';

const targetBytes = 1871189;
const output = new URL('../assets/maou_bgm_piano39.png', import.meta.url);
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i += 1) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data) => {
  let c = 0xffffffff;
  for (const byte of data) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const result = Buffer.alloc(body.length + 12);
  result.writeUInt32BE(data.length, 0); body.copy(result, 4);
  result.writeUInt32BE(crc32(body), body.length + 8);
  return result;
};
const build = (paddingBytes) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  const text = Buffer.concat([Buffer.from('padding\0'), Buffer.alloc(paddingBytes, 65)]);
  const scanline = Buffer.from([0, 37, 99, 235]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('tEXt', text),
    chunk('IDAT', zlib.deflateSync(scanline)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};
const baseLength = build(0).length;
const png = build(targetBytes - baseLength);
if (png.length !== targetBytes) throw new Error(`size mismatch: ${png.length}`);
fs.writeFileSync(output, png);
console.log(`${output.pathname}: ${png.length} bytes; 1x1 RGB; no EXIF/ICC`);
