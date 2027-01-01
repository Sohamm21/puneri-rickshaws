// Makes the advertisement of the high beam: node tools/film/ad.js --clips <folder> --out <film.mp4> [--rate 40]
// Beside it, it writes the same film without sound, with -silent in its name.
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { planAd } from './adPlan.js';
import { cutFilms } from './cuttingRoom.js';

const { values } = parseArgs({
  options: {
    clips: { type: 'string' },
    out: { type: 'string' },
    // Megabits a second.
    rate: { type: 'string', default: '40' },
    port: { type: 'string', default: '5388' }
  }
});
const names = [...new Set(planAd().map(({ film }) => film))];
const out = resolve(values.out);
await cutFilms({
  films: Object.fromEntries(
    names.map((name) => [name, join(resolve(values.clips), `${name}.mp4`)])
  ),
  cut: { file: 'ad/index.js', name: 'makeAd' },
  rate: Number(values.rate),
  outs: [out, out.replace(/\.mp4$/, '-silent.mp4')],
  port: Number(values.port)
});
process.exit();
