import { circle, clip, polygon, rectangle } from './paintBoard.js';

// An alloy wheel has five spokes, so one tenth of it is enough: from the middle of a spoke to the middle of a gap.
export const WHEEL_SPOKES = 5;
const HALF_SPOKE = Math.PI / WHEEL_SPOKES;
// Size of the metal of a painted wheel, and of the slice in the picture that stands for a tenth of a turn.
export const WHEEL_PICTURE = { radius: 0.21, slice: 0.057 };

const SILVER = { colour: [186, 190, 193], roughness: 0.3, metalness: 0.75 };
const DARK_METAL = { colour: [54, 57, 60], roughness: 0.45, metalness: 0.6 };
const DEEP = { colour: [7, 7, 8], roughness: 0.9 };

// Turns places [out along the spoke's side, along the spoke] of a shape into those of the slice.
const bendRound = ({ distance }) => ({
  bounds: null,
  distance(x, radius) {
    const angle = (x / WHEEL_PICTURE.slice) * HALF_SPOKE;
    return distance(Math.sin(angle) * radius, Math.cos(angle) * radius);
  }
});

// Half of a spoke, by its [half width, distance from the middle of the wheel], which goes on to the other side.
const spoke = (points) =>
  bendRound(polygon([...points, ...points.toReversed().map(([x, y]) => [-x, y])], 0.004));

// Paints a slice of an alloy wheel: the brake behind it, spokes with a groove, the rim, bolts and the cap.
export function paintWheel(area) {
  const { radius, slice } = WHEEL_PICTURE;
  const all = rectangle(-0.1, -0.1, slice + 0.1, radius + 0.1);
  const disc = (size) => ({ bounds: null, distance: (x, y) => y - size });
  area.paint(all, { ...DEEP, rise: -0.02 });
  area.paint(disc(0.125), { ...DARK_METAL, roughness: 0.35 });
  area.paint(disc(0.074), DEEP);
  const blade = spoke([
    [0.034, 0.02],
    [0.024, 0.09],
    [0.036, radius + 0.03]
  ]);
  area.paint(blade, { ...DARK_METAL, rise: 0.02, bevel: 0.008 });
  area.paint(clip(blade, blade, 0.0035), SILVER);
  area.paint(
    spoke([
      [0.005, 0.082],
      [0.013, radius - 0.03]
    ]),
    { ...DARK_METAL, colour: [30, 32, 34], rise: -0.008, bevel: 0.006 }
  );
  const rim = { bounds: null, distance: (x, y) => radius - 0.017 - y };
  area.paint(rim, { ...SILVER, rise: 0.02, bevel: 0.006 });
  area.paint(disc(0.052), { ...SILVER, rise: 0.004, bevel: 0.006 });
  area.paint(bendRound(circle(0, 0.041, 0.0065)), { ...DEEP, rise: -0.004 });
  area.paint(disc(0.027), { ...DARK_METAL, rise: 0.004 });
}
