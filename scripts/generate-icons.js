/**
 * 간단한 PNG 아이콘 생성 스크립트 (외부 라이브러리 없이)
 * Node.js 내장 zlib 사용
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPng(size) {
  // PNG 시그니처
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR 청크 (이미지 헤더)
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);   // width
  ihdrData.writeUInt32BE(size, 4);   // height
  ihdrData[8] = 8;  // bit depth
  ihdrData[9] = 2;  // color type (RGB)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  // 이미지 데이터 (amber 그라디언트 느낌의 단색: #f59e0b)
  const rawData = Buffer.alloc(size * (1 + size * 3)); // filter byte + RGB per pixel
  for (let y = 0; y < size; y++) {
    rawData[y * (1 + size * 3)] = 0; // filter type: None
    for (let x = 0; x < size; x++) {
      const offset = y * (1 + size * 3) + 1 + x * 3;
      // 원형 마스크로 둥근 아이콘 느낌
      const cx = x - size / 2 + 0.5;
      const cy = y - size / 2 + 0.5;
      const dist = Math.sqrt(cx * cx + cy * cy) / (size / 2);
      if (dist <= 1) {
        // amber #f59e0b → rose #f43f5e 그라디언트
        rawData[offset] = Math.round(245 - dist * 30);     // R
        rawData[offset + 1] = Math.round(158 - dist * 100); // G
        rawData[offset + 2] = Math.round(11 + dist * 70);   // B
      } else {
        // 배경: 투명 처리 대신 흰색
        rawData[offset] = 255;
        rawData[offset + 1] = 255;
        rawData[offset + 2] = 255;
      }
    }
  }

  const compressed = zlib.deflateSync(rawData);

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const typeBuffer = Buffer.from(type, 'ascii');
    const crcInput = Buffer.concat([typeBuffer, data]);
    const crc = crc32(crcInput);
    const crcBuffer = Buffer.alloc(4);
    crcBuffer.writeInt32BE(crc);
    return Buffer.concat([len, typeBuffer, data, crcBuffer]);
  }

  // CRC32 구현
  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      t[i] = c;
    }
    return t;
  })();

  function crc32(buf) {
    let crc = 0xffffffff;
    for (const b of buf) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) | 0;
  }

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdrData),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const iconsDir = path.join(__dirname, '../public/icons');
fs.mkdirSync(iconsDir, { recursive: true });

for (const size of [16, 48, 128]) {
  const png = createPng(size);
  fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), png);
  console.log(`icon${size}.png 생성 완료`);
}
