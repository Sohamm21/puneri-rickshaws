import { clamp, easeBetween, lerp } from '../../../shared/math.js';

// How the letters of a title come and go. A pose is { x, y, scale, angle, alpha, blur, spread, seen }: moved by pixels, turned
// in radians, `spread` pixels wider apart, and `seen` as the part of the line that is uncovered, from the left.
const REST = { x: 0, y: 0, scale: 1, angle: 0, alpha: 1, blur: 0, spread: 0, seen: 1 };

// How long before it lands a line sets off, in seconds.
const COMING = 0.14;
export const LEAVING = 0.13;

// A push that swings out after a landing: 1 at `time` 0 and almost nothing after `seconds`.
const swing = (time, seconds, turns) =>
  Math.exp((-4 * time) / seconds) * Math.cos((time / seconds) * turns * 2 * Math.PI);

// Slides in from one side (-1 is the left), shoots a little too far and comes back.
function slideFrom(side) {
  return (time) => {
    if (time < 0) return { x: side * 1150 * (-time / COMING) - side * 34 };
    return { x: -side * 34 * swing(time, 0.32, 1) };
  };
}

// Each move gives the pose `time` seconds after the landing, for letter `i` of `count`.
const MOVES = {
  fromLeft: slideFrom(-1),
  fromRight: slideFrom(1),
  // Falls out of the lens onto the street.
  slam(time) {
    if (time < 0) {
      const left = -time / COMING;
      return { scale: 1 + 2.6 * left * left, alpha: 1 - left * 0.8 };
    }
    return {
      scale: 1 - 0.07 * swing(time, 0.25, 1),
      x: 11 * swing(time, 0.24, 3),
      y: 8 * swing(time, 0.2, 4)
    };
  },
  // Comes from above, one letter after the other.
  drop(time, i) {
    const own = time - i * 0.045;
    if (own < 0) return { y: -1300 * (-own / COMING), alpha: own > -COMING ? 1 : 0 };
    return {
      y: -46 * Math.abs(swing(own, 0.36, 1)) * easeBetween(0, 0.05, own),
      angle: 0.05 * swing(own, 0.4, 2) * (i % 2 ? 1 : -1)
    };
  },
  // The wheels go over the breaker, and the letters with them.
  bounce(time, i) {
    const own = time - i * 0.035;
    if (own < 0)
      return { x: -260 * (-own / COMING), alpha: clamp(1 + own / COMING, 0, 1) };
    const hop = own < 0.34 ? Math.sin((own / 0.34) * Math.PI) : 0;
    return { y: -95 * hop, angle: -0.12 * hop };
  },
  // Lands, then one side goes down into the hole.
  sink(time, i, count) {
    const pose = MOVES.slam(time);
    const depth =
      easeBetween(0.12, 0.3, time) + 0.12 * swing(Math.max(0, time - 0.3), 0.3, 1);
    const place = i / Math.max(1, count - 1);
    if (time < 0.12) return pose;
    return {
      ...pose,
      y: pose.y + 62 * depth * place * place,
      angle: 0.17 * depth * place
    };
  },
  // Out of the silencer.
  blast(time) {
    if (time < 0) return { alpha: 0 };
    const grown = easeBetween(0, 0.07, time);
    return {
      scale: lerp(0.25, 1.16, grown) - 0.16 * easeBetween(0.07, 0.24, time),
      x: 26 * swing(time, 0.42, 5),
      y: 18 * swing(time, 0.42, 6),
      angle: 0.03 * swing(time, 0.4, 3)
    };
  },
  // Becomes clear slowly, as through smoke.
  haze(time) {
    const clear = easeBetween(-COMING, 0.42, time);
    return { blur: 34 * (1 - clear), alpha: clear, spread: 46 * (1 - clear) };
  },
  // Uncovered by the hand that wipes.
  wipe: (time) => ({
    seen: easeBetween(-COMING, 0.2, time),
    x: 14 * swing(Math.max(0, time), 0.3, 1)
  })
};

// Each way to go gives the pose `share` (0 to 1) of the way out.
const LEAVES = {
  none: () => ({}),
  whip: (share) => ({ x: -1250 * share * share }),
  rush: (share) => ({ scale: 1 + 2.4 * share * share, alpha: 1 - share }),
  haze: (share) => ({ blur: 34 * share, alpha: 1 - share, spread: 40 * share }),
  // The cut itself is made by captions.js, which draws the two halves apart.
  cut: (share) => ({ alpha: 1 - share * share })
};

// Whether anything of a line is to be seen `time` seconds after its landing.
export const hasSetOff = (time) => time > -COMING;

// The pose of letter `i` of `count`, `time` seconds after its line landed and `left` seconds before its phrase is gone.
export function getPose({ move, leave }, { time, left }, i, count) {
  const come = { ...REST, ...MOVES[move](time, i, count) };
  const go = { ...REST, ...LEAVES[leave](clamp(1 - left / LEAVING, 0, 1)) };
  return {
    x: come.x + go.x,
    y: come.y + go.y,
    scale: come.scale * go.scale,
    angle: come.angle + go.angle,
    alpha: come.alpha * go.alpha,
    blur: come.blur + go.blur,
    spread: come.spread + go.spread,
    seen: come.seen
  };
}
