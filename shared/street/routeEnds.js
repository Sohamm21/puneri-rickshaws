import { easeBetween, lerp } from '../math.js';

// Two routes whose ends are this close carry on as one road, unless they turn by more than this, in radians.
const JOINT = { reach: 1, mostTurn: 1.2, arcStep: 2 };
// Where a route carries on a lane, the kerb runs from the width of one to that of the other over `length`
// metres of the lane. The wall of the lane is looked for in steps, up to `reach` metres from the middle.
// Between two routes it is no longer than `mostLength`.
const SEAM = { length: 6, mostLength: 12, step: 0.01, reach: 8 };
// Metres that the tar beside a seam reaches onto that of the lane.
const TAR_OVERLAP = 0.1;

// An end of a route as its place and the direction that leads out of it.
function describeEnd({ path, kerbHalfWidth, halfWidth }, index, along) {
  const { x, z, yaw } = path.at(along);
  const outwards = along === 0 ? 1 : -1;
  return {
    index,
    along,
    x,
    z,
    kerbHalfWidth,
    halfWidth,
    outX: Math.sin(yaw) * outwards,
    outZ: Math.cos(yaw) * outwards
  };
}

// How far a place is beyond an end, and to its side: positive on the right for somebody who leaves there.
function measureFrom({ x: endX, z: endZ, outX, outZ }, x, z) {
  const [dx, dz] = [x - endX, z - endZ];
  return { beyond: dx * outX + dz * outZ, across: dz * outX - dx * outZ };
}

// The pairs of ends where two routes carry on as one road.
function findJoints(ends) {
  return ends.flatMap((one, i) =>
    ends.slice(i + 1).flatMap((other) => {
      if (one.index === other.index) return [];
      if (Math.hypot(one.x - other.x, one.z - other.z) > JOINT.reach) return [];
      // 0 for two that lie in one line.
      const turn = Math.acos(
        Math.min(1, Math.max(-1, -(one.outX * other.outX + one.outZ * other.outZ)))
      );
      return turn < JOINT.mostTurn ? [{ one, other, turn }] : [];
    })
  );
}

// The seam in the inside of the bend between a wide and a narrow route: the kerb of the wide one goes
// straight on until it meets the other. If they hardly turn that is too far away.
function findJointSeam({ one, other, turn }) {
  const [wide, narrow] =
    one.kerbHalfWidth > other.kerbHalfWidth ? [one, other] : [other, one];
  const length =
    (wide.kerbHalfWidth - narrow.kerbHalfWidth / Math.cos(turn)) / Math.tan(turn);
  if (length <= 0 || length > SEAM.mostLength) return [];
  // The narrower one leads away from the joint, so its inner side is the one it turns to.
  const inside =
    Math.sign(measureFrom(wide, wide.x - narrow.outX, wide.z - narrow.outZ).across) || 1;
  return [{ end: wide, length, sides: { [inside]: { kerb: wide.kerbHalfWidth } } }];
}

// The seam where a route carries on a lane, whose walls are found with `isOnLane`.
function findLaneSeam(end, isOnLane, footpathWidth) {
  const measureWall = (side) => {
    for (let width = 0; width < SEAM.reach; width += SEAM.step) {
      const x = end.x + end.outX * SEAM.length - end.outZ * side * width;
      const z = end.z + end.outZ * SEAM.length + end.outX * side * width;
      if (!isOnLane(x, z)) return width;
    }
    return Infinity;
  };
  const walls = [-1, 1].map(measureWall);
  if (walls.some((wall) => wall === 0 || wall >= end.kerbHalfWidth)) return [];
  const [left, right] = walls.map((wall) => ({ wall, kerb: wall - footpathWidth }));
  // The kerb, the wall and the tar of the lane where the seam ends, as places [x, z] for each side,
  // with the direction of the lane.
  const findFarEnds = () =>
    [left, right].map(({ kerb, wall }, i) => {
      const side = i === 0 ? -1 : 1;
      const [farKerb, farWall, tar] = [kerb, wall, kerb - TAR_OVERLAP].map((width) => [
        end.x + end.outX * SEAM.length - end.outZ * side * width,
        end.z + end.outZ * SEAM.length + end.outX * side * width
      ]);
      return { kerb: farKerb, wall: farWall, tar, alongX: end.outX, alongZ: end.outZ };
    });
  return [
    {
      end,
      length: SEAM.length,
      sides: { '-1': left, 1: right },
      isLane: true,
      findFarEnds
    }
  ];
}

// What lies just beyond the ends of the routes: the outside of a bend between two that carry on as one road,
// and the kerb where a road changes its width. `isOnLane(x, z)` says whether a place is between the walls of
// a lane, and `footpathWidth` is that of the lanes.
export function createRouteEnds(routes, isOnLane, footpathWidth) {
  const ends = routes.flatMap((route, index) =>
    [0, route.path.length].map((along) => describeEnd(route, index, along))
  );
  const joints = findJoints(ends);
  const seams = [
    ...joints.flatMap(findJointSeam),
    ...ends.flatMap((end) => findLaneSeam(end, isOnLane, footpathWidth))
  ];

  // Metres from a place in the outside of a bend to the edge of the road there, or Infinity elsewhere.
  // `width` is the 'kerbHalfWidth' or the 'halfWidth'.
  function getGapToBend(x, z, width) {
    for (const { one, other } of joints) {
      const [first, second] = [one, other].map((end) => measureFrom(end, x, z).beyond);
      if (first < 0 || second < 0) continue;
      const share = easeBetween(0, 1, first / (first + second || 1));
      return Math.hypot(x - one.x, z - one.z) - lerp(one[width], other[width], share);
    }
    return Infinity;
  }

  // The kerb between two widths of a road, as getGapToCorner needs it, or null if there is none.
  function describeSeam(x, z) {
    let nearest = null;
    for (const { end, length, sides, isLane = false } of seams) {
      const { beyond, across } = measureFrom(end, x, z);
      const sign = across < 0 ? -1 : 1;
      const side = sides[sign];
      if (!side || beyond < 0 || beyond > length) continue;
      const share = easeBetween(0, length, beyond);
      const gap = Math.abs(across) - lerp(end.kerbHalfWidth, side.kerb, share);
      if (nearest && nearest.gap < gap) continue;
      nearest = {
        gap,
        isLane,
        room: footpathWidth,
        x: -end.outZ * sign,
        z: end.outX * sign
      };
    }
    return nearest;
  }

  const getGapToSeam = (x, z) => describeSeam(x, z)?.gap ?? Infinity;

  // The wall round the outside of the bends that begin at the end of a route, as lines from one [x, z] to
  // the next.
  function findBendWalls(index) {
    return joints
      .filter(({ one }) => one.index === index)
      .flatMap(({ one, other, turn }) => {
        const count = Math.ceil((turn * one.halfWidth) / JOINT.arcStep);
        const side = Math.sign(
          measureFrom(one, one.x - other.outX, one.z - other.outZ).across
        );
        const points = Array.from({ length: count + 1 }, (_, i) => {
          // From straight beside the first end to straight beside the second one.
          const angle = (turn * i) / count;
          const sideX = one.outZ * side;
          const sideZ = -one.outX * side;
          const x = sideX * Math.cos(angle) + one.outX * Math.sin(angle);
          const z = sideZ * Math.cos(angle) + one.outZ * Math.sin(angle);
          const [first, second] = [Math.sin(angle), Math.sin(turn - angle)];
          const share = easeBetween(0, 1, first / (first + second));
          const radius = lerp(one.halfWidth, other.halfWidth, share);
          return [one.x + x * radius, one.z + z * radius];
        });
        return points.slice(1).map((point, i) => ({
          line: [points[i], point],
          isWhole: false,
          along: one.along
        }));
      });
  }

  return { joints, seams, getGapToBend, describeSeam, getGapToSeam, findBendWalls };
}
