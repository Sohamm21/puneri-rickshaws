import { lerp } from '../../../shared/math.js';

// The half-ring of the college gate, in metres. Both edges are flattened half circles, and the
// lower one is flatter, which makes the ring thickest at the top.
export const ARCH = {
  inner: { halfWidth: 3.2, rise: 1.95 },
  outer: { halfWidth: 4.7, rise: 3.7 },
  depth: 0.6
};
const CURVE_STEPS = 240;

// A point on the ring. `turn` goes from 0 at the left foot to 1 at the right one, and `share` from 0
// at the inner edge to 1 at the outer one.
export function getArchPoint(turn, share) {
  const angle = Math.PI * (1 - turn);
  const halfWidth = lerp(ARCH.inner.halfWidth, ARCH.outer.halfWidth, share);
  const rise = lerp(ARCH.inner.rise, ARCH.outer.rise, share);
  return { x: halfWidth * Math.cos(angle), y: rise * Math.sin(angle) };
}

// Follows the ring at one `share` of its thickness. The function it returns gives the place that is
// so many metres to the right of the crown, and how far the ring leans there.
export function createArchPath(share) {
  const points = Array.from({ length: CURVE_STEPS + 1 }, (_, i) =>
    getArchPoint(i / CURVE_STEPS, share)
  );
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const step = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(lengths[i - 1] + step);
  }
  const crown = lengths.at(-1) / 2;

  return (distance) => {
    let i = 0;
    while (i < points.length - 2 && lengths[i + 1] < crown + distance) i++;
    const from = points[i];
    const to = points[i + 1];
    const progress = (crown + distance - lengths[i]) / (lengths[i + 1] - lengths[i]);
    return {
      x: lerp(from.x, to.x, progress),
      y: lerp(from.y, to.y, progress),
      angle: Math.atan2(to.y - from.y, to.x - from.x)
    };
  };
}
