import { planAd } from '../../adPlan.js';
import { readMp4, writeMp4 } from '../../mp4.js';
import { FRAME_RATE, HANDLES } from '../../reel.js';
import { createPainter } from '../action/painter.js';
import { loadCaptionFont, paintPhrases } from '../captions.js';
import { createEncoder } from '../encoder.js';
import { readPictures } from '../readPictures.js';
import { getAdLook } from './look.js';
import { makeAdSound } from './sound.js';

const [WIDTH, HEIGHT] = [1080, 1920];
const FONT = '/tools/film/page/fonts/teko.ttf';

// Makes the advertisement from the clips that `load(name)` gives. Returns a list with the bytes of the film with sound, and
// of the same film without it.
export async function makeAd(load, bitrate) {
  const plan = planAd();
  await loadCaptionFont(FONT);
  const sound = await makeAdSound(plan);
  const painter = createPainter(WIDTH, HEIGHT);
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext('2d', { alpha: false });
  const encoder = createEncoder(canvas, FRAME_RATE, bitrate);
  for (const [number, { film, from, start, end, phrases }] of plan.entries()) {
    const clip = readMp4(await load(film));
    const first = Math.round(start * FRAME_RATE);
    const count = Math.round(end * FRAME_RATE) - first;
    const begins = Math.round(from * FRAME_RATE) + HANDLES.before;
    const most = clip.samples.length - 1;
    const wanted = Array.from({ length: count }, (_, i) => Math.min(most, begins + i));
    await readPictures(clip, wanted, async (frame, i) => {
      const time = (first + i) / FRAME_RATE + 1e-4;
      painter.paint(frame, getAdLook(plan, number, time));
      context.drawImage(painter.canvas, 0, 0);
      paintPhrases(context, phrases, time - start, end - start);
      await encoder.add();
    });
  }
  const video = await encoder.finish();
  return [writeMp4(video, sound), writeMp4(video)];
}
