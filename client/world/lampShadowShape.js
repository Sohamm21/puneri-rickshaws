import { clamp } from '../../shared/math.js';
import { getBrightness, LAMP_REACH } from './lampMap.js';

// Real shadows get endlessly long far from a lamp. These end after this many metres, and nothing
// casts one from higher than this share of the lamp's height, so that they keep a clear shape.
const LONGEST = 7;
const HIGHEST = 0.62;
// How much is left of a shadow at its far end. Real ones only get softer, but fading them out as
// well keeps the view of the road clear.
const LEFT_AT_END = 0.7;
// Light from everywhere else, compared with that right below a lamp. It hides shadows where the
// light of the lamps ends.
const OTHER_LIGHT = 0.004;
const TOO_FAINT = 0.02;

// How much of the light at a place comes from each lamp, from 0 to 1.
function getShares(heads, x, z, height) {
  const amounts = heads.map((head) =>
    getBrightness(Math.hypot(x - head.x, z - head.z), height)
  );
  const sum = amounts.reduce((total, amount) => total + amount, OTHER_LIGHT);
  return amounts.map((amount) => amount / sum);
}

// The shadows that a thing casts on the ground it stands on, one for each lamp that shines on it.
// `heads` are the { x, z } of the lamps, `lampHeight` above the road. The thing is a box with
// rounded corners { x, y, z, yaw, halfWidth, halfLength, bottom, top, strength }: `y` is the
// height of the ground, and `bottom` and `top` are measured from there. A shadow across a kerb is
// therefore up to 0.2 m off on the other side, but it always starts exactly at the feet.
//
// `low` and `high` are the shares of the way up to the lamp between which the thing is. `near` is
// how much of the light is gone beside the thing, and `far` how much at the end, where it is
// `length` metres further from the lamp. Light of the other lamps fills a shadow.
export function getLampShadows(heads, thing, lampHeight) {
  const { x, z, top, bottom = 0, strength = 1 } = thing;
  const height = lampHeight - thing.y;
  const lamps = heads.filter(
    (head) => Math.hypot(x - head.x, z - head.z) < 2 * LAMP_REACH
  );
  const nearShares = getShares(lamps, x, z, height);
  const shadows = [];
  lamps.forEach((lamp, i) => {
    const near = nearShares[i] * strength;
    if (near < TOO_FAINT) return;
    const away = Math.hypot(x - lamp.x, z - lamp.z);
    const low = bottom / height;
    const high = clamp(top / height, 0, Math.min(HIGHEST, LONGEST / (away + LONGEST)));
    if (low >= high) return;
    const stretch = 1 / (1 - high);
    const farShares = getShares(
      lamps,
      lamp.x + (x - lamp.x) * stretch,
      lamp.z + (z - lamp.z) * stretch,
      height
    );
    shadows.push({
      lamp,
      thing,
      low,
      high,
      length: away * (stretch - 1),
      near,
      far: farShares[i] * strength * LEFT_AT_END
    });
  });
  return shadows;
}
