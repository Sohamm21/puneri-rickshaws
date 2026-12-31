// Paints the pictures that would take a phone too long, and saves them in public/painted/. Run with
// `npm run paint-pictures` after a change to a road, a lane, the potholes, or to how the ground, the parked cars or
// the tempo are painted.
import { mkdir, writeFile } from 'node:fs/promises';
import { getPicturePath, packPicture, PICTURE_FILES } from './pictureFiles.js';

let total = 0;
for (const { name, mark, paint } of PICTURE_FILES) {
  const path = getPicturePath(name);
  const file = packPicture(paint(), mark);
  await mkdir(new URL('.', path), { recursive: true });
  await writeFile(path, file);
  total += file.length;
  console.log(`${name}: ${Math.round(file.length / 1024)} kB`);
}
console.log(`Together: ${Math.round(total / 1024)} kB`);
