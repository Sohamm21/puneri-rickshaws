import { planAction } from '../../actionPlan.js';
import { readMp4, writeMp4 } from '../../mp4.js';
import { FRAME_RATE, HANDLES } from '../../reel.js';
import { createEncoder } from '../encoder.js';
import { readPictures } from '../readPictures.js';
import { getLook } from './look.js';
import { createPainter } from './painter.js';
import { makeActionSound } from './sound.js';

const [WIDTH, HEIGHT] = [1080, 1920];
// Makes the action reel from the films that `load(name)` gives. Returns a list with the bytes of the film.
export async function makeAction(load, bitrate) {
  const plan = planAction();
  const names = [...new Set(plan.map(({ film }) => film))];
  const [sound, ...loaded] = await Promise.all([
    makeActionSound(plan),
    ...names.map(async (name) => readMp4(await load(name)))
  ]);
  const films = Object.fromEntries(names.map((name, i) => [name, loaded[i]]));
  const painter = createPainter(WIDTH, HEIGHT);
  const encoder = createEncoder(painter.canvas, FRAME_RATE, bitrate);
  for (const [number, { film, from, speed, start, end }] of plan.entries()) {
    const first = Math.round(start * FRAME_RATE);
    const count = Math.round(end * FRAME_RATE) - first;
    const before = film === 'reel' ? 0 : HANDLES.before;
    const most = films[film].samples.length - 1;
    const wanted = Array.from({ length: count }, (_, i) => {
      const second = from + ((first + i) / FRAME_RATE - start) * speed;
      return Math.min(most, Math.floor(second * FRAME_RATE + before + 0.5));
    });
    await readPictures(films[film], wanted, async (frame, i) => {
      painter.paint(frame, getLook(plan, number, (first + i) / FRAME_RATE + 1e-4));
      await encoder.add();
    });
  }
  return [writeMp4(await encoder.finish(), sound)];
}
