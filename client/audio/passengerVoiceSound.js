import { VOICES } from '../../shared/config.js';
import { getAudioContext } from './audioContext.js';
import { createRecordings } from './recordings.js';

// Each speaker has one recording with most of their lines, one after the other, and one each with
// those about horns, smoke, gutka and the upper beam.
const WOMAN = 'passenger-woman';
const MAN = 'passenger-man';
const WOMAN_HORN = 'passenger-woman-horn';
const MAN_HORN = 'passenger-man-horn';
const WOMAN_SMOKE = 'passenger-woman-smoke';
const MAN_SMOKE = 'passenger-man-smoke';
const WOMAN_GUTKA = 'passenger-woman-gutka';
const MAN_GUTKA = 'passenger-man-gutka';
const WOMAN_BEAM = 'passenger-woman-beam';
const MAN_BEAM = 'passenger-man-beam';

// The lines by speaker and moment. Where a moment has several, they are numbered.
export const VOICE_LINES = {
  'man-fall': { file: MAN, from: 0, to: 5.2, volume: 1.2 },
  'man-crash': { file: MAN, from: 6.55, to: 9.4, volume: 1.2 },
  'man-bump': { file: MAN, from: 12.25, to: 15.2, volume: 1.5 },
  'man-runOver': { file: MAN, from: 16.45, to: 19.3, volume: 1.3 },
  'man-cough-1': { file: MAN, from: 19.75, to: 21.85, volume: 2 },
  'man-cough-2': { file: MAN_SMOKE, from: 0, to: 2.9, volume: 1.5 },
  'man-cough-3': { file: MAN_SMOKE, from: 3.9, to: 6.55, volume: 1.5 },
  'man-cough-4': { file: MAN_SMOKE, from: 7.4, to: 10.15, volume: 1.5 },
  'man-cough-5': { file: MAN_SMOKE, from: 10.95, to: 13.55, volume: 1.5 },
  'man-disgust-1': { file: MAN, from: 22.2, to: 23.65, volume: 1.2 },
  'man-disgust-2': { file: MAN_GUTKA, from: 0, to: 2.4, volume: 1.5 },
  'man-disgust-3': { file: MAN_GUTKA, from: 3.85, to: 6.35, volume: 1.5 },
  'man-disgust-4': { file: MAN_GUTKA, from: 7.45, to: 9.8, volume: 1.5 },
  'man-disgust-5': { file: MAN_GUTKA, from: 10.95, to: 13.4, volume: 1.5 },
  'man-dazzled-1': { file: MAN_BEAM, from: 0, to: 2.15, volume: 1.5 },
  'man-dazzled-2': { file: MAN_BEAM, from: 3.85, to: 5.25, volume: 1.5 },
  'man-dazzled-3': { file: MAN_BEAM, from: 6.75, to: 8.6, volume: 1.5 },
  'man-tooMuch': { file: MAN, from: 24.05, to: 27.4, volume: 2.2 },
  'man-decline': { file: MAN, from: 27.9, to: 29.45, volume: 1.4 },
  'man-happy': { file: MAN, from: 30.05, to: 33.15, volume: 1.6 },
  // The first words only, because the rest is about an auto.
  'man-runOver-bike': { file: MAN, from: 16.45, to: 17.65, volume: 1.3 },
  'man-tooMuch-bike': { file: MAN, from: 24.05, to: 26.15, volume: 2.2 },
  'man-ownHorn-1': { file: MAN_HORN, from: 0, to: 1.72, volume: 1.5 },
  'man-ownHorn-2': { file: MAN_HORN, from: 3.4, to: 5.7, volume: 1.5 },
  'man-ownHorn-3': { file: MAN_HORN, from: 7.05, to: 9, volume: 1.5 },
  'man-ownHorn-4': { file: MAN_HORN, from: 10.25, to: 11.9, volume: 1.5 },
  'man-rivalHorn-1': { file: MAN_HORN, from: 13.15, to: 15.4, volume: 1.5 },
  'man-rivalHorn-2': { file: MAN_HORN, from: 16.65, to: 18.4, volume: 1.5 },
  'man-rivalHorn-3': { file: MAN_HORN, from: 19.75, to: 21.6, volume: 1.5 },
  'man-rivalHorn-4': { file: MAN_HORN, from: 22.85, to: 24.6, volume: 1.5 },
  'man-getOff': { file: MAN_HORN, from: 25.65, to: 27.95, volume: 1.5 },
  'woman-fall': { file: WOMAN, from: 0, to: 4.3, volume: 1.2 },
  'woman-crash': { file: WOMAN, from: 5.3, to: 7.95, volume: 1.3 },
  'woman-bump': { file: WOMAN, from: 11.15, to: 13.85, volume: 1.3 },
  'woman-runOver': { file: WOMAN, from: 14.9, to: 17.9, volume: 1.2 },
  'woman-cough-1': { file: WOMAN, from: 19.05, to: 21.5, volume: 1.6 },
  'woman-cough-2': { file: WOMAN_SMOKE, from: 0, to: 3.55, volume: 1.5 },
  'woman-cough-3': { file: WOMAN_SMOKE, from: 4, to: 7.55, volume: 1.5 },
  'woman-cough-4': { file: WOMAN_SMOKE, from: 8.1, to: 11.15, volume: 1.5 },
  'woman-cough-5': { file: WOMAN_SMOKE, from: 11.6, to: 14.95, volume: 1.5 },
  'woman-disgust-1': { file: WOMAN, from: 22.55, to: 24.6, volume: 1.1 },
  'woman-disgust-2': { file: WOMAN_GUTKA, from: 0, to: 2.6, volume: 1.5 },
  'woman-disgust-3': { file: WOMAN_GUTKA, from: 3.95, to: 6.7, volume: 1.5 },
  'woman-disgust-4': { file: WOMAN_GUTKA, from: 7.85, to: 10.4, volume: 1.5 },
  'woman-disgust-5': { file: WOMAN_GUTKA, from: 11.65, to: 14.2, volume: 1.5 },
  'woman-dazzled-1': { file: WOMAN_BEAM, from: 0, to: 2.45, volume: 1.5 },
  'woman-dazzled-2': { file: WOMAN_BEAM, from: 4.15, to: 5.9, volume: 1.5 },
  'woman-dazzled-3': { file: WOMAN_BEAM, from: 7.15, to: 9.1, volume: 1.5 },
  'woman-tooMuch': { file: WOMAN, from: 25.5, to: 28.5, volume: 1.6 },
  'woman-decline': { file: WOMAN, from: 29.55, to: 31.9, volume: 1.5 },
  'woman-happy': { file: WOMAN, from: 32.85, to: 36.05, volume: 1.7 },
  'woman-ownHorn-1': { file: WOMAN_HORN, from: 0, to: 1.72, volume: 1.5 },
  'woman-ownHorn-2': { file: WOMAN_HORN, from: 3.05, to: 5.6, volume: 1.5 },
  'woman-ownHorn-3': { file: WOMAN_HORN, from: 6.8, to: 8.8, volume: 1.5 },
  'woman-ownHorn-4': { file: WOMAN_HORN, from: 9.95, to: 11.6, volume: 1.5 },
  'woman-rivalHorn-1': { file: WOMAN_HORN, from: 12.85, to: 15.25, volume: 1.5 },
  'woman-rivalHorn-2': { file: WOMAN_HORN, from: 16.55, to: 18.35, volume: 1.5 },
  'woman-rivalHorn-3': { file: WOMAN_HORN, from: 19.55, to: 21.45, volume: 1.5 },
  'woman-rivalHorn-4': { file: WOMAN_HORN, from: 22.65, to: 24.4, volume: 1.5 },
  'woman-getOff': { file: WOMAN_HORN, from: 25.6, to: 27.8, volume: 1.5 }
};

// The names of the lines for a moment of passengerVoices.js. Some of the man are about an auto, so a bike has its own.
export function findVoiceLines({ moment, isWoman, isOnBike }) {
  const line = `${isWoman ? 'woman' : 'man'}-${moment}`;
  const onBike = `${line}-bike`;
  if (isOnBike && onBike in VOICE_LINES) return [onBike];
  if (line in VOICE_LINES) return [line];
  return Object.keys(VOICE_LINES).filter((name) => name.startsWith(`${line}-`));
}

// A random number below `count`, but not `last`, so that nothing is said twice in a row.
function pickOther(count, last, random) {
  if (last === undefined || count === 1) return Math.floor(random() * count);
  const picked = Math.floor(random() * (count - 1));
  return picked < last ? picked : picked + 1;
}

// What passengers shout. One at a time, and only something worse cuts another one off.
export function createPassengerVoiceSound(
  recordings = createRecordings('/sounds/voices', VOICE_LINES),
  getTime = () => getAudioContext().currentTime,
  random = Math.random
) {
  // Which of its lines was the last for each moment, whoever said it.
  const lastLines = new Map();
  let busyUntil = -Infinity;
  let latest = 0;
  let stop = null;

  // Shouts what belongs to a { moment, isWoman, isOnBike }, as in passengerVoices.js.
  async function play({ isInterrupting = false, ...spoken }) {
    const names = findVoiceLines(spoken);
    const now = getTime();
    if (names.length === 0 || (!isInterrupting && now < busyUntil)) return;
    const picked = pickOther(names.length, lastLines.get(spoken.moment), random);
    lastLines.set(spoken.moment, picked);
    const name = names[picked];
    const line = VOICE_LINES[name];
    busyUntil = now + line.to - line.from + VOICES.pause;
    stop?.();
    stop = null;
    const turn = ++latest;
    try {
      const cut = await recordings.play(name);
      // Another one may have begun while this one was still loading.
      if (turn === latest) stop = cut;
      else cut();
    } catch (error) {
      console.warn('No voice:', error.message);
    }
  }

  // Fetches the voices ahead of time. A failure is reported by `play`.
  function prepare() {
    for (const line of Object.keys(VOICE_LINES)) recordings.load(line).catch(() => {});
  }

  return { play, prepare };
}
