import { clamp, easeBetween, lerp } from '../../../shared/math.js';

// How deep the bodywork steps back above the rear bumper, how high that step is, and how far up it evens out.
const LEDGE = { depth: 0.03, height: 0.012, fade: 0.32 };
// How far a fold in the doors is felt above and below it, and the scoop under the lower one.
const FOLD = { above: 0.1, below: 0.2 };
const SCOOP = { depth: 0.008, height: 0.16 };
// The doors turn in towards the road below this height above the sill.
const TUCK = { depth: 0.012, height: 0.1 };

// Edges and steps that carSurface.js is too smooth for, as metres outwards. The mesh of the car close by follows
// them, and its picture slopes by them, so they catch the light from any distance.
export function createCarRelief({ axles, sill, sides }, { bumperTop }) {
  const [frontAxle, rearAxle] = axles;
  const highest = Math.max(...sides.crease) + 0.1 + FOLD.above;
  const getAlong = (z) => clamp((z - frontAxle) / (rearAxle - frontAxle), -0.3, 1.3);
  const getStep = (y) => {
    const up = (y - bumperTop) / LEDGE.height;
    if (up <= 0) return 0;
    const left = 1 - easeBetween(0, LEDGE.fade, y - bumperTop);
    return -LEDGE.depth * Math.min(1, up) * left;
  };

  // On the tail, at a height.
  const getRear = (x, y) => getStep(y);

  // On the side, at `z` metres along the car.
  function getSide(z, y) {
    // Nothing reaches up to the windows.
    if (y > highest) return 0;
    const along = getAlong(z);
    const crease = lerp(...sides.crease, along);
    const lower = lerp(...sides.lower, along);
    // The folds run out before the lamps.
    const strength = easeBetween(-1.62, -0.95, z) * (1 - easeBetween(1.3, 1.62, z));
    const away = y - crease;
    const reach = away > 0 ? FOLD.above : FOLD.below;
    const fold = sides.depth * Math.max(0, 1 - Math.abs(away) / reach) ** 2;
    const under = lower - y;
    const isUnder = under > 0 && under < SCOOP.height;
    const scoop = isUnder ? SCOOP.depth * Math.sin((under / SCOOP.height) * Math.PI) : 0;
    const tuck = TUCK.depth * clamp(1 - (y - sill) / TUCK.height, 0, 1) ** 2;
    const step = getStep(y) * easeBetween(rearAxle + 0.32, rearAxle + 0.42, z);
    return (fold - scoop) * strength - tuck + step;
  }

  // At a column of carSurface.js, whose point is [x, y, z].
  function getAt(column, [x, y, z]) {
    const at = Math.abs(column);
    if (at < 0.7) return 0;
    return at > 2.3 ? getRear(x, y) : getSide(z, y);
  }

  return { getSide, getRear, getAt };
}
