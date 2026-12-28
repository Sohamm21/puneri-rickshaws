// Makes a small copy of an HDR picture of real surroundings for the game's light and reflections:
//   node tools/shrinkSurroundings.js <picture.hdr> <small.hdr>
// It is halved in size, and very bright spots are capped. The sun is one of them, because the
// game has a sun of its own, and a tiny one would sparkle in every reflection.
import { readFile, writeFile } from 'node:fs/promises';
import { DataUtils } from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const SHRINK = 2;
// Times as bright as the whole picture on average.
const BRIGHTEST = 12;

// The average colour of the block of pixels that becomes one.
function averageBlock({ data, width }, column, row) {
  const sum = [0, 0, 0];
  for (let y = 0; y < SHRINK; y++) {
    for (let x = 0; x < SHRINK; x++) {
      const at = ((row * SHRINK + y) * width + column * SHRINK + x) * 4;
      for (let i = 0; i < 3; i++) sum[i] += DataUtils.fromHalfFloat(data[at + i]);
    }
  }
  return sum.map((value) => value / SHRINK ** 2);
}

// Three colours that share one exponent, which is how .hdr files store light.
function toSharedExponent(colour) {
  const most = Math.max(...colour);
  if (most < 1e-32) return [0, 0, 0, 0];
  const exponent = Math.floor(Math.log2(most)) + 1;
  return [
    ...colour.map((value) => Math.min(255, Math.floor((value * 256) / 2 ** exponent))),
    exponent + 128
  ];
}

// Shortens runs of equal bytes, in the way that .hdr files do.
function compress(bytes) {
  const packed = [];
  let i = 0;
  while (i < bytes.length) {
    let run = 1;
    while (run < 127 && bytes[i + run] === bytes[i]) run++;
    if (run > 3) {
      packed.push(128 + run, bytes[i]);
      i += run;
      continue;
    }
    const start = i;
    while (i < bytes.length && i - start < 128) {
      if (bytes[i] === bytes[i + 1] && bytes[i] === bytes[i + 2]) {
        if (bytes[i] === bytes[i + 3]) break;
      }
      i++;
    }
    packed.push(i - start, ...bytes.slice(start, i));
  }
  return packed;
}

const [source, target] = process.argv.slice(2);
const file = await readFile(source);
const picture = new RGBELoader().parse(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
);
const width = picture.width / SHRINK;
const height = picture.height / SHRINK;
const colours = Array.from({ length: width * height }, (_, i) =>
  averageBlock(picture, i % width, Math.floor(i / width))
);
const average =
  colours.reduce((sum, colour) => sum + Math.max(...colour), 0) / colours.length;
const limit = average * BRIGHTEST;
const output = [];
for (let row = 0; row < height; row++) {
  const line = colours.slice(row * width, (row + 1) * width).map((colour) => {
    const share = Math.min(1, limit / Math.max(...colour, 1e-9));
    return toSharedExponent(colour.map((value) => value * share));
  });
  output.push(2, 2, width >> 8, width & 255);
  for (let i = 0; i < 4; i++) output.push(...compress(line.map((pixel) => pixel[i])));
}
const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`;
await writeFile(target, Buffer.concat([Buffer.from(header), Buffer.from(output)]));
console.log(`${target}: ${width} x ${height}, average brightness ${average.toFixed(3)}`);
