import { planAction } from '../../actionPlan.js';
import { readMp4, writeMp4 } from '../../mp4.js';
import { FRAME_RATE, HANDLES } from '../../reel.js';
import { createEncoder } from '../encoder.js';
import { getLook } from './look.js';
import { createPainter } from './painter.js';
import { makeActionSound } from './sound.js';

const [WIDTH, HEIGHT] = [1080, 1920];
// How many pictures the decoder may need beyond the last one that is wanted.
const AHEAD = 4;

// Hands the pictures `wanted` of a film, as rising numbers, to `use(frame, i)` one after the other.
async function readPictures({ samples, description }, wanted, use) {
  let sent = wanted[0];
  while (!samples[sent].isKey) sent--;
  const last = Math.min(samples.length - 1, wanted.at(-1) + AHEAD);
  const ready = [];
  let failure = null;
  const decoder = new VideoDecoder({
    output: (frame) => ready.push(frame),
    error: (error) => (failure = error)
  });
  const codec = [...description.subarray(1, 4)].map((byte) =>
    byte.toString(16).padStart(2, '0')
  );
  decoder.configure({ codec: `avc1.${codec.join('')}`, description });
  let i = 0;
  while (i < wanted.length) {
    if (failure) throw failure;
    if (sent <= last && decoder.decodeQueueSize < 4 && ready.length < 6) {
      const { data, isKey } = samples[sent];
      const type = isKey ? 'key' : 'delta';
      decoder.decode(new EncodedVideoChunk({ type, timestamp: sent * 1000, data }));
      // Closing it before all of it was needed is no mistake.
      if (sent++ === last) decoder.flush().catch(() => {});
    } else if (ready.length === 0) await new Promise((done) => setTimeout(done, 1));
    while (ready.length > 0 && i < wanted.length) {
      const frame = ready.shift();
      const number = Math.round(frame.timestamp / 1000);
      for (; i < wanted.length && wanted[i] <= number; i++) await use(frame, i);
      frame.close();
    }
  }
  for (const frame of ready) frame.close();
  decoder.close();
}

// Makes the action reel from the films that `load(name)` gives. Returns the bytes of the film.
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
  return writeMp4(await encoder.finish(), sound);
}
