import { ACTION_BEAT, EXPLOSION } from '../../actionPlan.js';
import { FRAME_RATE } from '../../reel.js';

const SIDES = { right: 1, left: -1 };
// How long the picture of an explosion is only black and white, in seconds.
const INKED = 1.9 / FRAME_RATE;

// From 1 at the moment itself down to 0, and 0 before it.
const fade = (since, speed) => (since < -1e-6 ? 0 : Math.exp(-since * speed));

// How hard the last hit still shakes the picture, and how many seconds ago the last explosion was.
function feelHits(plan, time) {
  let hit = 0;
  let sinceExplosion = Infinity;
  for (const { at, force } of plan.flatMap(({ hits }) => hits)) {
    if (time < at - 1e-3) continue;
    hit = Math.max(hit, force * fade(time - at, 7));
    if (force >= EXPLOSION) sinceExplosion = Math.min(sinceExplosion, time - at);
  }
  return { hit, sinceExplosion };
}

// What painter.js does to the picture at a `time` of the action reel, which is in the cut `number` of the `plan`: pushes on
// the beat, blur at the cuts, and shaking, split colours and flashes at the hits. The last cut stays calm, as it is read.
export function getLook(plan, number, time) {
  const cut = plan[number];
  const next = plan[number + 1];
  const since = time - cut.start;
  const left = cut.end - time;
  const isLast = !next;
  const force = isLast ? 0.25 : 1;
  const comes = fade(since, 17);
  const goes = next ? fade(left, 22) : 0;
  const side = SIDES[cut.way] ?? 0;
  const nextSide = SIDES[next?.way] ?? 0;
  const { hit: shaken, sinceExplosion } = feelHits(plan, time);
  const hit = shaken * force;
  const pulse = isLast ? 0 : fade(time % (2 * ACTION_BEAT), 9);
  const progress = since / (cut.end - cut.start);
  const rush =
    ((cut.way === 'zoom' ? comes : 0) + (next?.way === 'zoom' ? goes : 0)) * force;
  const cutFlash = (cut.way === 'flash' ? 0.75 : 0.22) * fade(since, 24);
  const blast = sinceExplosion < 1 ? 0.55 * fade(sinceExplosion - 2 / FRAME_RATE, 14) : 0;
  const isFading = cut.way === 'fade';
  return {
    zoom:
      1.02 + (isLast ? 0.02 : 0.07) * progress + 0.022 * pulse + 0.07 * hit + 0.35 * rush,
    turn: side * comes * 0.05 + 0.012 * hit * Math.sin(time * 61),
    split: 0.004 * pulse + 0.022 * hit + 0.012 * (comes + goes) * force,
    rays: 0.09 * hit + 0.4 * rush,
    whip: [side * comes * 0.55 + nextSide * goes * 0.5, 0],
    shake: [0.012 * hit * Math.sin(time * 97), 0.01 * hit * Math.cos(time * 83)],
    flash: isFading || isLast ? 0 : Math.min(1, cutFlash + blast),
    ink: sinceExplosion < INKED ? 1 : 0,
    pulse: 0.1 * pulse,
    dark: Math.max(
      isFading ? 1 - Math.min(1, since / 0.5) : 0,
      isLast ? Math.max(0, 1 - left / 0.4) : 0
    )
  };
}
