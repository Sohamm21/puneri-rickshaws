import { QUALITY, RIVALS } from '../../../shared/config.js';
import { writeMp4 } from '../mp4.js';
import { FRAME_RATE, HANDLES, planReel } from '../reel.js';
import { createClock } from './clock.js';
import { createEncoder } from './encoder.js';
import { DAYLIGHT } from '../../../client/world/daylight.js';

// How many looks at the street make one picture, and how much of the time of a picture the shutter is open.
const LOOKS = 16;
const SHUTTER = 0.5;
// The longest step of the game while nothing is drawn, in seconds.
const LONGEST_STEP = 1 / 240;
const HERO = {
  plate: 'आमची १२',
  look: { auto: 'classic', bike: 'classic', text: 'पुणे तिथे काय उणे', textStyle: 'arch' }
};
const ALL_LOOKS = [
  { auto: 'royal', bike: 'night' },
  { auto: 'old', bike: 'college' },
  { auto: 'night', bike: 'royal' }
];

const clock = createClock();
const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

// Rivals are drawn a moment late in the game, which would only be in the way here.
RIVALS.showDelay = 0;
RIVALS.lead.lineDelay = 0;

// Everything that a player can listen to in the game, and nobody does here.
const listeners = new Proxy({}, { get: () => () => false });

// Loads the street for a shot, with its `vehicle` for the hero, and hands the game, the camera and the actors over to the film.
async function openStudio({ timeOfDay, vehicle = 'auto' }) {
  const [{ createGame }, { getNumbers }] = await Promise.all([
    import('../../../client/game.js'),
    import('../../../client/quality.js')
  ]);
  const quality = getNumbers(QUALITY.presets.high);
  const game = await createGame(
    document.getElementById('app'),
    { timeOfDay, ...HERO, quality },
    listeners
  );
  while (!window.inspect) await wait(0.1);
  await game.prepare({
    vehicle,
    hasRivals: true,
    hasBikes: true,
    looks: ALL_LOOKS
  });
  const { createStudio } = await import('./studio.js');
  await clock.takeOver();
  return createStudio({ game, clock, stage: window.inspect.stage, map: game.map });
}

let studio = null;
let direction = null;
let isUsed = false;

// Loads the street for a shot, once for each page.
async function prepare(name, isDraft) {
  // People are sculpted more coarsely for a first look: see field.js.
  window.isFilmDraft = isDraft;
  // Only this one, so that a mistake in another shot stops nobody.
  const { [name]: shot } = await import(/* @vite-ignore */ `./shots/${name}.js`);
  if (isUsed) throw new Error('Every shot needs a new page');
  isUsed = true;
  shot.changeGame?.();
  // A shot may move the sun a little, as a film crew waits for the right minute.
  for (const [part, changes] of Object.entries(shot.daylight ?? {}))
    Object.assign(DAYLIGHT[shot.timeOfDay][part], changes);
  await Promise.all([
    document.fonts.load('700 100px Khand', 'आम्ही'),
    document.fonts.load('600 100px Teko', 'FC एफ')
  ]);
  window.filmClears = shot.clears;
  studio = await openStudio(shot);
  // A shot that is not in the reel, such as a poster, says itself how long it is.
  const planned = planReel().find((other) => other.name === name);
  const seconds = planned ? planned.count / FRAME_RATE : shot.seconds;
  direction = { ...shot, ...shot.direct(studio.kit), seconds };
  studio.begin(direction, HANDLES.before / FRAME_RATE);
  if (shot.isSwept) window.inspect.stage.street.showDecoration(false);
  return direction.seconds;
}

// Draws the picture at each of these `times` of the shot, in order, and returns them as JPEG in base64.
async function takeStills(times, looks) {
  const pictures = [];
  let number = -HANDLES.before;
  for (const time of times) {
    for (; number < Math.round(time * FRAME_RATE); number++)
      studio.skip(1 / FRAME_RATE, LONGEST_STEP);
    studio.expose(number++, 1 / FRAME_RATE, { looks, shutter: SHUTTER });
    pictures.push(studio.canvas.toDataURL('image/jpeg', 0.93).split(',')[1]);
  }
  return pictures;
}

// Runs through the shot without drawing it. Returns what studio.js measures at each picture.
function measure() {
  const { before, after } = HANDLES;
  const count = before + Math.round(direction.seconds * FRAME_RATE) + after;
  return Array.from({ length: count }, () => {
    studio.skip(1 / FRAME_RATE, LONGEST_STEP);
    return studio.measure();
  });
}

// Films the whole shot. The number of looks, or a function that gives it at a time, can be lower for a quick version. Returns the size of the film, which `readPart` hands
// over bit by bit.
let film = null;
async function record(wanted = direction.looks ?? LOOKS) {
  const encoder = createEncoder(studio.canvas, FRAME_RATE);
  const { before, after } = HANDLES;
  const count = before + Math.round(direction.seconds * FRAME_RATE) + after;
  for (let number = 0; number < count; number++) {
    const time = (number - before) / FRAME_RATE;
    studio.expose(number, 1 / FRAME_RATE, {
      looks: typeof wanted === 'function' ? wanted(time) : wanted,
      shutter: direction.shutter ?? SHUTTER
    });
    await encoder.add();
    window.film.progress = (number + 1) / count;
  }
  film = writeMp4(await encoder.finish());
  return film.length;
}

function readPart(from, to) {
  let letters = '';
  const step = 32768;
  for (let at = from; at < Math.min(to, film.length); at += step)
    letters += String.fromCharCode(...film.subarray(at, Math.min(at + step, to)));
  return btoa(letters);
}

window.film = {
  prepare,
  takeStills,
  measure,
  record,
  readPart,
  progress: 0
};
