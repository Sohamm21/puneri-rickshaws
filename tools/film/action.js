// Makes the action reel: node tools/film/action.js --reel <reel-silent.mp4> --clips <folder with poster.mp4 and leap.mp4> --out <film.mp4> [--rate 40]
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cutFilms } from './cuttingRoom.js';

const { values } = parseArgs({
  options: {
    reel: { type: 'string' },
    clips: { type: 'string' },
    out: { type: 'string' },
    // Megabits a second.
    rate: { type: 'string', default: '40' },
    port: { type: 'string', default: '5398' }
  }
});
await cutFilms({
  films: {
    reel: resolve(values.reel),
    poster: resolve(values.clips, 'poster.mp4'),
    leap: resolve(values.clips, 'leap.mp4')
  },
  cut: { file: 'action/index.js', name: 'makeAction' },
  rate: Number(values.rate),
  outs: [resolve(values.out)],
  port: Number(values.port)
});
process.exit();
