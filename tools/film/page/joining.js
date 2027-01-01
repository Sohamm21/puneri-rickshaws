import { FRAME_RATE, HANDLES, planReel } from '../reel.js';
import { easeBetween } from '../../../shared/math.js';
import { GRADES, JOINS, LEFT_OUT, RUSH } from '../joins.js';
import { readMp4, writeMp4 } from '../mp4.js';
import { loadCaptionFont, paintCaption } from './captions.js';
import { createEncoder } from './encoder.js';
import { createFilmLook } from './filmLook.js';
import { createTransitions } from './transitions.js';

const [WIDTH, HEIGHT] = [1080, 1920];
const CAPTION_FONT = '/tools/film/page/fonts/teko.ttf';
// Its last picture is full of dust, out of which the smoke of a join is made.
const DUSTY = 'haggle';

const createCanvas = (width) => new OffscreenCanvas(width, HEIGHT);

// The pictures of a film of mp4.js one after the other. `next` gives a VideoFrame, which has to be closed, or null.
function createReader(film) {
  const [ready, wanted] = [[], []];
  const { description, samples } = film;
  let sent = 0;
  let isOver = false;
  function hand() {
    while (wanted.length > 0 && (ready.length > 0 || isOver))
      wanted.shift()(ready.shift() ?? null);
  }
  const decoder = new VideoDecoder({
    output(frame) {
      ready.push(frame);
      hand();
    },
    error(error) {
      throw error;
    }
  });
  const codec = [...description.subarray(1, 4)].map((byte) =>
    byte.toString(16).padStart(2, '0')
  );
  decoder.configure({ codec: `avc1.${codec.join('')}`, description });

  function send() {
    const { data, isKey } = samples[sent];
    const timestamp = Math.round((sent * 1e6) / film.frameRate);
    decoder.decode(
      new EncodedVideoChunk({ type: isKey ? 'key' : 'delta', timestamp, data })
    );
    if (++sent === samples.length)
      decoder.flush().then(
        () => {
          isOver = true;
          hand();
        },
        // Closed before all of it was needed.
        () => {}
      );
  }

  return {
    next: () =>
      new Promise((done) => {
        wanted.push(done);
        while (sent < samples.length && sent - ready.length < samples.length) {
          send();
          if (decoder.decodeQueueSize > 3) break;
        }
        hand();
      }),
    close() {
      for (const frame of ready) frame.close();
      if (decoder.state !== 'closed') decoder.close();
    }
  };
}

// Which pictures of a clip are seen in picture `k` of a shot of `count`, as [first, last] with parts of a picture. A rush
// at the beginning or the end takes more than one, and turns softly into the speed of the clip.
function createPace(count, { extra = 0, pictures = 1, isAtEnd = false } = {}) {
  const more = Array.from({ length: count }, (_, k) =>
    easeBetween(pictures, 0, (isAtEnd ? count - 1 - k : k) + 0.5)
  );
  const all = more.reduce((sum, value) => sum + value, 0);
  const ends = [0];
  for (const value of more) ends.push(ends.at(-1) + 1 + (value * extra) / all);
  return (k) => [ends[k], ends[k + 1] ?? ends[k] + 1];
}

// Draws the pictures from `first` to `last` of a clip on top of each other, each as long as it was seen.
function createShutter(reader) {
  let [frame, index] = [null, -1];
  return {
    async draw(context, first, last) {
      let seen = 0;
      let isDrawn = false;
      for (let i = Math.floor(first + 1e-6); i < last - 1e-6; i++) {
        while (index < i) {
          frame?.close();
          frame = await reader.next();
          index++;
        }
        if (!frame) return false;
        const share = Math.min(last, i + 1) - Math.max(first, i);
        seen += share;
        context.globalAlpha = isDrawn ? share / seen : 1;
        context.drawImage(frame, 0, 0, WIDTH, HEIGHT);
        isDrawn = true;
      }
      context.globalAlpha = 1;
      return true;
    },
    close() {
      frame?.close();
      reader.close();
    }
  };
}

// The light and colour of a shot at a second, for filmLook.js.
function getGrade(name, seconds) {
  const { stretches = [], ...whole } = GRADES[name] ?? {};
  const stretch = stretches.find(({ from, to }) => seconds >= from && seconds < to);
  return { ...whole, ...stretch };
}

// Says how light and how warm the pictures of a shot are, to compare it with its neighbours.
function createMeter(source) {
  const small = new OffscreenCanvas(18, 32);
  const pen = small.getContext('2d', { willReadFrequently: true });
  let seen = [];
  return {
    read() {
      pen.drawImage(source, 0, 0, 18, 32);
      const { data } = pen.getImageData(0, 0, 18, 32);
      const [red, green, blue] = [0, 1, 2].map(
        (i) => data.reduce((sum, value, at) => sum + (at % 4 === i ? value : 0), 0) / 576
      );
      seen.push([Math.round(0.21 * red + 0.72 * green + 0.07 * blue), red / blue]);
    },
    report(name) {
      const warmth = seen.reduce((sum, [, ratio]) => sum + ratio, 0) / seen.length;
      console.log(name, seen.map(([light]) => light).join(' '), warmth.toFixed(2));
      seen = [];
    }
  };
}

// The last picture of a clip.
async function takeLastPicture(load, name) {
  const film = readMp4(await load(name));
  const shutter = createShutter(createReader(film));
  const picture = createCanvas(WIDTH);
  const { length } = film.samples;
  await shutter.draw(picture.getContext('2d'), length - 1, length);
  shutter.close();
  return picture;
}

// Puts the clips together, as they come from `load(name)`, with the titles in the `language` if there is one. Returns the bytes of the film.
export async function joinReel(load, { names, bitrate, language }) {
  const canvas = createCanvas(WIDTH);
  const context = canvas.getContext('2d', { alpha: false });
  const transitions = createTransitions();
  const look = createFilmLook(canvas);
  const meter = createMeter(look.canvas);
  const encoder = createEncoder(look.canvas, FRAME_RATE, bitrate);
  const plan = planReel().filter(({ name }) => !names || names.includes(name));
  if (language) await loadCaptionFont(CAPTION_FONT);
  transitions.keepDust(await takeLastPicture(load, DUSTY));
  // What is left of the shot before, for a veil.
  let last = null;
  for (const [i, { name, count }] of plan.entries()) {
    const shutter = createShutter(createReader(readMp4(await load(name))));
    const [comes, goes] = [
      i > 0 ? JOINS[name] : { kind: 'cut' },
      JOINS[plan[i + 1]?.name] ?? { kind: 'cut' }
    ];
    const start = HANDLES.before + (LEFT_OUT[name] ?? 0);
    const getSpan = createPace(count, RUSH[name]);
    for (let k = 0; k < count; k++) {
      const [from, to] = getSpan(k);
      if (!(await shutter.draw(context, start + from, start + to)))
        throw new Error(`${name} is ${count - k} pictures too short`);
      if (comes.kind === 'veil' && k < comes.after) {
        const share = (k + 1) / (comes.after + 1);
        await drawVeil(1 - share * share * (3 - 2 * share), last, k);
      }
      transitions.paint(context, k + 0.5, comes);
      transitions.paint(context, k - count + 0.5, goes);
      if (language)
        paintCaption(context, {
          language,
          name,
          time: (k + 0.5) / FRAME_RATE,
          length: count / FRAME_RATE
        });
      look.draw(getGrade(name, (k + 0.5) / FRAME_RATE));
      if (k % 12 === 6) meter.read();
      await encoder.add();
    }
    last?.shutter.close();
    last = { shutter, end: start + getSpan(count)[0] };
    meter.report(name);
  }
  last?.shutter.close();
  return writeMp4(await encoder.finish());

  // The shot before goes on for some pictures on top, as thick as `share`.
  async function drawVeil(share, { shutter, end }, k) {
    const veil = createCanvas(WIDTH);
    await shutter.draw(veil.getContext('2d'), end + k, end + k + 1);
    context.globalAlpha = share;
    context.drawImage(veil, 0, 0);
    context.globalAlpha = 1;
  }
}
