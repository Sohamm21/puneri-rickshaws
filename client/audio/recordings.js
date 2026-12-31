import { getAudioContext, getAudioOutput } from './audioContext.js';

const FADE = 0.03;

// Plays recordings from `folder`. `parts` says for each name which part to play, as { from, to, volume } in seconds,
// and `file` if the file has another name. Each file is only fetched when it is first needed.
export function createRecordings(folder, parts) {
  const loading = new Map();

  async function fetchRecording(file) {
    const response = await fetch(`${folder}/${file}.mp3`);
    return getAudioContext().decodeAudioData(await response.arrayBuffer());
  }

  // Fetches a recording once. Later calls get the same one.
  function load(name) {
    const { file = name } = parts[name];
    if (!loading.has(file)) loading.set(file, fetchRecording(file));
    return loading.get(file);
  }

  // Starts a recording and returns a function that cuts it short. `share` is how loud it is, from
  // 0 to 1, `rate` how fast and high, and `output` where it goes instead of straight to the player.
  async function play(name, share = 1, { rate = 1, output = getAudioOutput() } = {}) {
    const recording = await load(name);
    const context = getAudioContext();
    const { from, to } = parts[name];
    const volume = parts[name].volume * share;
    const now = context.currentTime;
    const end = now + (to - from) / rate;
    const loudness = context.createGain();
    loudness.gain.setValueAtTime(volume, now);
    // The cut may fall in the middle of a sound, which would click.
    loudness.gain.setValueAtTime(volume, end - FADE);
    loudness.gain.linearRampToValueAtTime(0, end);
    loudness.connect(output);
    const source = context.createBufferSource();
    source.buffer = recording;
    source.playbackRate.value = rate;
    source.connect(loudness);
    source.start(now, from, to - from);
    return () => source.stop();
  }

  return { load, play };
}
