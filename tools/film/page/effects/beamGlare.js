import { Vector3 } from 'three';
import { UPPER_BEAM } from '../../../../shared/config.js';
import { clamp, easeBetween, lerp } from '../../../../shared/math.js';

// The light of client/ui/glare.css around the lamps, as [share of its size, how solid].
const CORE = [
  [0, 1],
  [0.22, 0.97],
  [0.42, 0.74],
  [0.68, 0.34],
  [1, 0]
];
const VEIL = [
  [0, 0.84],
  [0.45, 0.66],
  [1, 0.44]
];
// The streak that a lamp draws across an eye or a lens.
const STREAK = [
  [0, 0.6],
  [0.45, 0.26],
  [1, 0]
];
const COLOUR = '255, 250, 234';
// As in client/world/upperBeamFlash.js.
const FADE = 0.15;

// The head lamp of the player gets a soft edge on the road: in the game its near end is a clear line, which only a camera
// this low sees.
export function softenLamp(root) {
  root.traverse((object) => {
    if (!object.isSpotLight) return;
    Object.assign(object, { angle: 0.95, penumbra: 1 });
    // The tar would burn out so close to the lens.
    object.color.multiplyScalar(0.55);
  });
}

// How bright an upper beam is that was switched on so many seconds ago, from 0 to 1.
export const getBeam = (since) =>
  since < 0 ? 0 : clamp(1 - (since - UPPER_BEAM.time) / FADE, 0, 1);

// Where in the full picture, in pixels, the middle between the lamps of a driving state is.
export function findLamps(camera, { x, z, yaw, halfLength }, height = 0.85) {
  const place = new Vector3(
    x - Math.sin(yaw) * halfLength,
    height,
    z - Math.cos(yaw) * halfLength
  );
  place.project(camera);
  return { x: (place.x * 0.5 + 0.5) * 1080, y: (0.5 - place.y * 0.5) * 1920 };
}

// One soft light in the shape of an egg, with its `stops` from the middle to the edge.
function fillGlow(context, { x, y, wide, high, stops, share }) {
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, solid] of stops)
    glow.addColorStop(at, `rgba(${COLOUR}, ${solid * share})`);
  context.save();
  context.translate(x, y);
  context.scale(wide, high);
  context.fillStyle = glow;
  context.fillRect(-25, -25, 50, 50);
  context.restore();
}

// Paints the glare of an upper beam round its lamps at { x, y }: `share` is how strong it is, from 0 to 1, and `drowned`
// how far it has filled the whole picture. `veil` is how much of it lies over the rest of the street.
export function paintGlare(context, { x, y }, share, { drowned = 0, veil = 0.8 } = {}) {
  if (share <= 0) return;
  const size = lerp(1, 2.6, drowned);
  fillGlow(context, { x, y, wide: 1900, high: 1500, stops: VEIL, share: share * veil });
  fillGlow(context, { x, y, wide: 1750, high: 90 * size, stops: STREAK, share });
  fillGlow(context, { x, y, wide: 560 * size, high: 500 * size, stops: CORE, share });
  const white = easeBetween(0.55, 1, drowned) * share;
  context.fillStyle = `rgba(${COLOUR}, ${white})`;
  context.fillRect(0, 0, 1080, 1920);
}
