import { clamp } from '../../../shared/math.js';

// Metres along a route from a junction within which its footpath can be cut by another road, and how closely
// that is looked at.
const NEAR_JUNCTION = { reach: 30, step: 1, exact: 0.02 };
const LEAST_RUN = 1;
// A shorter gap between them needs nothing.
const LEAST_CORNER = 0.5;
// Metres that a kerb or a wall may be off the one of the network and still be the same.
const SAME = 0.01;
// Following an edge: metres for each step, how the slope is measured, and when it has gone wrong.
const TRACE = {
  step: 0.25,
  slope: 0.005,
  corrections: 4,
  mostSteps: 600,
  lost: 0.1,
  exact: 0.002
};
// Metres that points may be off the line that is drawn without them.
const DETAIL = { kerb: 0.012, wall: 0.04, tar: 0.04 };
// How far the tar in front of a corner reaches under that of the roads.
const TAR_OVERLAP = 0.1;
// Metres beside a kerb in which the footpath of a lane or of the main road is looked for.
const BESIDE = 0.3;
// How far from the kerb along a lane that of a corner next to it can still be.
const SEAM_ROOM = 3;

const getDistance = ([x, z], [toX, toZ]) => Math.hypot(toX - x, toZ - z);

// How far a point is from the straight line between two others.
function getGapToLine([x, z], [fromX, fromZ], [toX, toZ]) {
  const [dx, dz] = [toX - fromX, toZ - fromZ];
  const share = ((x - fromX) * dx + (z - fromZ) * dz) / (dx * dx + dz * dz || 1);
  const along = clamp(share, 0, 1);
  return Math.hypot(x - fromX - dx * along, z - fromZ - dz * along);
}

// The same line with only as many points as it needs to stay within `detail` metres.
function simplify(points, detail) {
  if (points.length < 3) return points;
  const [first, last] = [points[0], points.at(-1)];
  let [furthest, most] = [0, detail];
  points.forEach((point, i) => {
    const gap = getGapToLine(point, first, last);
    if (gap > most) [furthest, most] = [i, gap];
  });
  if (furthest === 0) return [first, last];
  return [
    ...simplify(points.slice(0, furthest + 1), detail).slice(0, -1),
    ...simplify(points.slice(furthest), detail)
  ];
}

// The direction in which `getGap` grows, or null where there is nothing to measure.
function getSlope(getGap, [x, z]) {
  const { slope } = TRACE;
  const dx = getGap(x + slope, z) - getGap(x - slope, z);
  const dz = getGap(x, z + slope) - getGap(x, z - slope);
  const size = Math.hypot(dx, dz);
  return Number.isFinite(size) && size > 0 ? [dx / size, dz / size] : null;
}

// Follows the line where `getGap` is 0 from a point on it, with the greater side on the right if
// `direction` is 1. It ends at one of the `goals`, or where `isOver(x, z, slope)` says so. Returns its
// points and the index of the goal, which is -1 for none.
function traceEdge(getGap, start, direction, goals, isOver) {
  const points = [start];
  const findGoal = (place) =>
    goals.findIndex((goal) => getDistance(goal, place) < TRACE.step);
  if (findGoal(start) >= 0) {
    const goal = findGoal(start);
    return { points: [start, goals[goal]], goal };
  }
  let point = start;
  let slope = getSlope(getGap, point);
  for (let i = 0; i < TRACE.mostSteps && slope; i++) {
    let next = [
      point[0] + slope[1] * TRACE.step * direction,
      point[1] - slope[0] * TRACE.step * direction
    ];
    if (isOver(...next, slope)) break;
    let gap = getGap(...next);
    slope = getSlope(getGap, next);
    for (let j = 0; j < TRACE.corrections && slope && Math.abs(gap) > TRACE.exact; j++) {
      next = [next[0] - slope[0] * gap, next[1] - slope[1] * gap];
      gap = getGap(...next);
      slope = getSlope(getGap, next);
    }
    if (!(Math.abs(gap) < TRACE.lost)) break;
    const goal = findGoal(next);
    if (goal >= 0) return { points: [...points, goals[goal]], goal };
    points.push(next);
    point = next;
  }
  return { points, goal: -1 };
}

// The place exactly `width` metres to one side of a path. In a bend `path.at` gives one that is some
// centimetres closer, where the kerb would not meet that of a corner.
export function placeBeside(path, along, side, width) {
  const { x, z } = path.at(along, side * width);
  const { distance } = path.nearest(x, z);
  const middle = path.at(distance);
  const share = width / (Math.hypot(x - middle.x, z - middle.z) || 1);
  return [middle.x + (x - middle.x) * share, middle.z + (z - middle.z) * share];
}

// Where the edge of a road through one place meets that of a lane through another, or null if both lead the
// same way. `kerb` is straight across the road from the first place.
function findBend(from, kerb, to, { alongX, alongZ }) {
  const [acrossX, acrossZ] = [from[0] - kerb[0], from[1] - kerb[1]];
  const turn = acrossX * alongX + acrossZ * alongZ;
  // They lie almost in one line, so there is no such place.
  if (Math.abs(turn) < Math.hypot(acrossX, acrossZ) / 2) return null;
  const share = ((from[0] - to[0]) * acrossX + (from[1] - to[1]) * acrossZ) / turn;
  return [to[0] + alongX * share, to[1] + alongZ * share];
}

// The stretches of a route where the footpath is as wide as it should be, from its own kerb to its own wall,
// as { index, side, from, to }.
function findWholeRuns(route, index, network) {
  const { path, junctions, kerbHalfWidth, halfWidth } = route;
  const isNear = (along) =>
    [{ from: 0, to: 0 }, { from: path.length, to: path.length }, ...junctions].some(
      ({ from, to }) =>
        along > from - NEAR_JUNCTION.reach && along < to + NEAR_JUNCTION.reach
    );
  const isOwn = (along, side, width, getGap) => {
    const [x, z] = placeBeside(path, along, side, width);
    return !network.isOnOthers(x, z, 'all') && Math.abs(getGap(x, z)) < SAME;
  };
  const isWhole = (along, side) =>
    !isNear(along) ||
    (isOwn(along, side, kerbHalfWidth, network.getKerbGap) &&
      isOwn(along, side, halfWidth, network.getWallGap));
  // The last whole place between one that is and one that is not.
  const findEdge = (whole, cut, side) => {
    if (Math.abs(whole - cut) < NEAR_JUNCTION.exact) return whole;
    const middle = (whole + cut) / 2;
    return isWhole(middle, side)
      ? findEdge(middle, cut, side)
      : findEdge(whole, middle, side);
  };
  const count = Math.ceil(path.length / NEAR_JUNCTION.step);
  return [-1, 1].flatMap((side) => {
    const runs = [];
    let from = null;
    let last = 0;
    for (let i = 0; i <= count; i++) {
      const along = clamp((i / count) * path.length, SAME, path.length - SAME);
      const isIn = isWhole(along, side);
      if (isIn && from === null) from = i === 0 ? 0 : findEdge(along, last, side);
      if (from !== null && (!isIn || i === count)) {
        const to = isIn ? path.length : findEdge(last, along, side);
        if (to - from > LEAST_RUN) runs.push({ index, side, from, to });
        from = null;
      }
      last = along;
    }
    return runs;
  });
}

// The edges of the footpaths of the routes: `runs`, where they are plain strips as in findWholeRuns, and
// the `corners` between those. A corner has the runs it leads from and to, of which one can be null, and
// lines of [x, z]: its `kerb`, the `wall` behind it, and the edge of the straight `tar` in front of it. The
// footpath is always on the right of them.
export function createEdgeLines(network) {
  const { routes, joints, seams, isOnOthers, getKerbGap, getWallGap, getStraightGap } =
    network;
  const runs = routes.flatMap((route, index) => findWholeRuns(route, index, network));
  // Where a run begins and ends for somebody with the footpath on their right.
  const locate = ({ index, side, from, to }, isStart, inside = 0) => {
    const { path, kerbHalfWidth, halfWidth } = routes[index];
    const along = isStart === (side === 1) ? from : to;
    return [kerbHalfWidth, halfWidth, kerbHalfWidth - inside].map((width) =>
      placeBeside(path, along, side, width)
    );
  };
  const starts = runs.map((run) => locate(run, true, TAR_OVERLAP));
  const ends = runs.map((run) => locate(run, false, TAR_OVERLAP));
  const getTarGap = (x, z) => getStraightGap(x, z) + TAR_OVERLAP;
  const isPastKerb = (x, z, [awayX, awayZ]) =>
    isOnOthers(x + awayX * BESIDE, z + awayZ * BESIDE, 'all') &&
    network.getGapToSeam(x, z) > SEAM_ROOM;
  const isPast = (x, z) => isOnOthers(x, z, 'all');

  // Where the wall and the tar of a lane lie at the far end of the seam that a kerb ran along, if any.
  const finishAtLane = (place) => {
    for (const seam of seams.filter(({ isLane }) => isLane)) {
      for (const lines of seam.findFarEnds()) {
        if (getDistance(lines.kerb, place) < 2 * TRACE.step) return lines;
      }
    }
    return null;
  };

  function createCorner(from, to, direction) {
    const [origin, targets] = direction === 1 ? [ends[from], starts] : [starts[to], ends];
    const kerb = traceEdge(
      getKerbGap,
      origin[0],
      direction,
      targets.map((target) => target[0]),
      isPastKerb
    );
    const other = kerb.goal;
    const wall = traceEdge(
      getWallGap,
      origin[1],
      direction,
      other < 0 ? [] : [targets[other][1]],
      isPast
    );
    const lane = other < 0 ? finishAtLane(kerb.points.at(-1)) : null;
    // Two roads that go on as one have a gap between their ends, down to where their middles meet.
    const pair = other < 0 ? [] : [runs[from ?? to].index, runs[other].index];
    const joint = joints.find(({ one, other: next }) =>
      [one, next].every(({ index }) => pair.includes(index))
    );
    let tar = [];
    if (lane) {
      kerb.points.push(lane.kerb);
      const [, wallStart, tarStart] = origin;
      const wallBend = findBend(wallStart, origin[0], lane.wall, lane);
      wall.points = [wallStart, ...(wallBend ? [wallBend] : []), lane.wall];
      // In front of a kerb that only gets closer, the tar begins at the end of the lane.
      const back =
        (tarStart[0] - lane.tar[0]) * lane.alongX +
        (tarStart[1] - lane.tar[1]) * lane.alongZ;
      const tarBend = findBend(tarStart, origin[0], lane.tar, lane) ?? [
        lane.tar[0] + lane.alongX * back,
        lane.tar[1] + lane.alongZ * back
      ];
      tar = [tarStart, tarBend, lane.tar];
    } else if (joint) {
      tar = [origin[2], [joint.one.x, joint.one.z], targets[other][2]];
    } else if (other >= 0) {
      const traced = traceEdge(
        getTarGap,
        origin[2],
        direction,
        [targets[other][2]],
        () => false
      );
      if (traced.goal === 0) tar = traced.points;
    }
    const isOpen = !lane && (other < 0 || wall.goal < 0);
    const lines = {
      kerb: simplify(kerb.points, DETAIL.kerb),
      wall: simplify(wall.points, DETAIL.wall),
      tar: simplify(tar, DETAIL.tar)
    };
    if (direction === -1) Object.values(lines).forEach((line) => line.reverse());
    return {
      ...lines,
      from: (direction === 1 ? runs[from] : runs[other]) ?? null,
      to: (direction === 1 ? runs[other] : runs[to]) ?? null,
      isOpen
    };
  }

  const corners = runs.map((_, i) => createCorner(i, null, 1));
  const reached = new Set(corners.map(({ to }) => to));
  runs.forEach((run, i) => {
    if (!reached.has(run)) corners.push(createCorner(null, i, -1));
  });
  // Where a route goes straight on into the main road there is next to nothing in between.
  const isLong = ({ kerb }) => getDistance(kerb[0], kerb.at(-1)) > LEAST_CORNER;
  return { runs, corners: corners.filter(isLong) };
}
