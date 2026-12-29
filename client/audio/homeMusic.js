import { getAudioContext, getAudioOutput } from './audioContext.js';

// 40 seconds of "Dhol And Neon" by kaazoom from Pixabay, from 1:25.6 on: a drop with dhol and bass, and then
// the singing that leads to the next drop. The song is number 564698 on https://pixabay.com/music/
const SONG = '/sounds/home-music.mp3';
// The part that goes round, in seconds. The file goes on a little on both sides, because an MP3 never starts
// or ends exactly where it should.
const LOOP = { from: 0.3, to: 40.3 };
// Quiet enough to talk over, and to hear a horn that is being chosen.
const VOLUME = 0.4;
// How fast it comes and goes, in seconds.
const FADE_IN = 0.3;
const FADE_OUT = 0.25;
// Most browsers keep every sound back until one of these.
const FIRST_TOUCHES = ['mousedown', 'pointerup', 'keydown'];

// Gets the song ready to play. This also works before the first touch, when no sound is allowed yet.
async function loadSong() {
  const response = await fetch(SONG);
  const decoder = new OfflineAudioContext(2, 1, 44_100);
  return decoder.decodeAudioData(await response.arrayBuffer());
}

// The music of the landing page, round and round. It starts at once where the browser allows that, and
// otherwise with the first touch of the page.
export function createHomeMusic() {
  let isWanted = false;
  let song = null;
  // What sounds now, as { source, fade }.
  let playing = null;

  async function start() {
    const buffer = await song;
    // The player may have gone on meanwhile, or touched twice.
    if (!buffer || !isWanted || playing) return;
    const context = getAudioContext();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP.from;
    source.loopEnd = LOOP.to;
    const fade = context.createGain();
    fade.gain.setValueAtTime(0, context.currentTime);
    fade.gain.linearRampToValueAtTime(VOLUME, context.currentTime + FADE_IN);
    source.connect(fade).connect(getAudioOutput());
    source.start(0, LOOP.from);
    playing = { source, fade };
  }

  function stop() {
    if (!playing) return;
    const { source, fade } = playing;
    const now = getAudioContext().currentTime;
    playing = null;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setTargetAtTime(0, now, FADE_OUT / 3);
    source.stop(now + 2 * FADE_OUT);
  }

  // Lets go what the browser has kept back. The song then begins at its start.
  function wakeUp() {
    // The end of a swipe does not count for the browser.
    if (navigator.userActivation?.hasBeenActive === false) return;
    for (const type of FIRST_TOUCHES) window.removeEventListener(type, wakeUp);
    if (isWanted) getAudioContext();
  }
  for (const type of FIRST_TOUCHES) window.addEventListener(type, wakeUp);

  return {
    setPlaying(isOn) {
      isWanted = isOn;
      if (!isOn) {
        stop();
        return;
      }
      // The game goes on without music if it cannot be loaded.
      song ??= loadSong().catch((error) => {
        console.warn('No music:', error.message);
        return null;
      });
      start();
    }
  };
}
