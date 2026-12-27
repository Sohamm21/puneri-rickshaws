import { clamp, lerp } from '../../../shared/math.js';

// Turning by this much each time spreads points evenly over a disc.
const GOLDEN_ANGLE = 2.39996;
// Every so many clumps, one hangs lower, which gives the crown its layers.
const LOW_CLUMP_EVERY = 4;

function between(from, to, share) {
  return from.map((value, i) => lerp(value, to[i], share));
}

function nudge([x, y, z], amount, random) {
  const shift = () => (random() - 0.5) * 2 * amount;
  return [x + shift(), y + shift() * 0.6, z + shift()];
}

// Places the clumps of leaves over an umbrella that reaches further over the road, which is
// towards +x, than back to the houses.
function placeClumps({ clumps, road, wall, along, top, edge, drop }, random) {
  return Array.from({ length: clumps }, (_, i) => {
    const angle = i * GOLDEN_ANGLE + random() * 0.5;
    const out = Math.sqrt((i + 0.5) / clumps) * (0.86 + random() * 0.24);
    const lower = i % LOW_CLUMP_EVERY === 1 ? drop : 0;
    return {
      angle: Math.atan2(Math.sin(angle), Math.cos(angle)),
      out,
      place: [
        Math.cos(angle) * out * (Math.cos(angle) > 0 ? road : wall),
        Math.max(edge, lerp(top, edge, out ** 2) + (random() - 0.5) * 1.1 - lower),
        Math.sin(angle) * out * along
      ]
    };
  });
}

// The point `share` of the way along a limb of three points.
function pointOnLimb([start, elbow, end], share) {
  return share < 0.5
    ? between(start, elbow, share * 2)
    : between(elbow, end, share * 2 - 1);
}

// One big limb from the trunk to the middle of its clumps, steep at first and then flatter.
function growLimb(fork, clumps, { radius, rise }, random) {
  const middle = [0, 1, 2].map(
    (axis) => clumps.reduce((sum, { place }) => sum + place[axis], 0) / clumps.length
  );
  const end = [middle[0] * 1.15, middle[1] - 0.5, middle[2] * 1.15];
  const elbow = nudge(between(fork, end, 0.42), 0.55, random);
  elbow[1] = lerp(fork[1], end[1], rise);
  return {
    points: [fork, elbow, end],
    radii: [radius, radius * 0.62, radius * 0.24],
    reach: Math.hypot(end[0] - fork[0], end[2] - fork[2])
  };
}

// A thin crooked branch from a limb to a clump, with one offshoot.
function growTwigs(limb, fork, { place }, spread, random) {
  const reach = Math.hypot(place[0] - fork[0], place[2] - fork[2]);
  const start = pointOnLimb(limb.points, clamp((reach / limb.reach) * 0.6, 0.3, 0.92));
  const bend = nudge(between(start, place, 0.5), 0.4, random);
  return [
    { points: [start, bend, place], radii: [0.075, 0.045, 0.015] },
    { points: [bend, nudge(place, spread, random)], radii: [0.035, 0.01] }
  ];
}

// Grows the bare tree of one of the kinds in treeKinds.js, and says where its leaves go. Returns
// `trunk`, `limbs` and `twigs` as { points, radii }, and `clumps` as [x, y, z].
export function growTree({ trunk, limbs: limbKind, crown }, random) {
  const { height, lean, sway } = trunk;
  // Straight at the foot, so the trunk stands where its collider does, and leaning higher up.
  const trunkAt = (y) => [lean * (y / height) ** 2, y, sway * (y / height) ** 2];
  const clumps = placeClumps(crown, random);

  const { count } = limbKind;
  const limbs = [];
  const twigs = [];
  const turn = random() * Math.PI * 2;
  const groups = Array.from({ length: count }, () => []);
  for (const clump of clumps) {
    const share = ((clump.angle + turn + Math.PI * 2) / (Math.PI * 2)) % 1;
    groups[Math.floor(share * count)].push(clump);
  }
  for (const group of groups) {
    if (group.length === 0) continue;
    // Limbs leave the trunk at different heights, as they do on an old tree.
    const fork = trunkAt(height * lerp(limbKind.lowest, 1, random()));
    const limb = growLimb(fork, group, limbKind, random);
    limbs.push(limb);
    for (const clump of group) {
      twigs.push(...growTwigs(limb, fork, clump, crown.spread, random));
    }
  }
  return { trunkAt, limbs, twigs, clumps: clumps.map(({ place }) => place) };
}
