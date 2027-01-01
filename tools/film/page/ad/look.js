import { FRAME_RATE } from '../../reel.js';

const SIDES = { right: 1, left: -1 };

// From 1 at the moment itself down to 0, and 0 before it.
const fade = (since, speed) => (since < -1e-3 ? 0 : Math.exp(-since * speed));

// What action/painter.js does to the picture at a `time` of the advertisement, which is in the cut `number` of the `plan`.
// Calmer than the action reel: nothing pulses on the beat, and the picture only turns white where the high beam did that in
// the shot before. So there are never several flashes within a second. The last cut is read, stays still and does not go dark,
// because Instagram starts again at once.
export function getAdLook(plan, number, time) {
  const cut = plan[number];
  const next = plan[number + 1];
  // The first picture of a cut may be a little before its beat.
  const since = Math.max(0, time - cut.start);
  const left = cut.end - time;
  const comes = fade(since, 19);
  const goes = next ? fade(left, 24) : 0;
  const side = SIDES[cut.way] ?? 0;
  const nextSide = SIDES[next?.way] ?? 0;
  const calm = next ? 1 : 0.3;
  const hit =
    calm *
    Math.max(0, ...cut.hits.map(({ at, force }) => force * fade(time - at + 1e-3, 8)));
  const rush = (cut.way === 'zoom' ? comes : 0) + (next?.way === 'zoom' ? goes : 0);
  const progress = since / (cut.end - cut.start);
  return {
    zoom: 1.02 + (next ? 0.045 : 0.015) * progress + 0.05 * hit + 0.28 * calm * rush,
    turn: side * comes * 0.04 + 0.01 * hit * Math.sin(time * 61),
    split: 0.014 * hit + 0.006 * calm * (comes + goes),
    rays: 0.07 * hit + 0.35 * calm * rush,
    whip: [side * comes * 0.5 + nextSide * goes * 0.5, 0],
    shake: [0.01 * hit * Math.sin(time * 97), 0.009 * hit * Math.cos(time * 83)],
    // Full white up to the cut, and softly out of it.
    flash: Math.max(
      cut.way === 'glare' ? fade(since, 15) : 0,
      next?.way === 'glare' ? Math.min(1, Math.exp(-(left - 2 / FRAME_RATE) * 14)) : 0
    ),
    ink: 0,
    pulse: 0,
    dark: 0
  };
}
