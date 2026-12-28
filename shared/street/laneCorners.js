import { STREET } from '../config.js';
import { isInsideOutline } from './outlines.js';

const TRACE_STEP = 0.25;
const RADIUS_STEP = 0.25;
const ARC_PIECES = 8;
// Enough for lines that meet at 25 degrees.
const MEET_STEPS = 80;

// The main road and the lanes in one form: `kerb` and `wall` are how far those are from the middle.
function createRegions(road, lanes) {
  const main = {
    path: road,
    lane: null,
    kerb: STREET.roadHalfWidth,
    wall: STREET.boundaryOffset
  };
  return [
    main,
    ...lanes.map((lane) => ({
      path: lane.path,
      lane,
      kerb: lane.kerbHalfWidth,
      wall: lane.halfWidth
    }))
  ];
}

function isInside({ path, kerb }, { x, z }) {
  return Math.abs(path.nearest(x, z).offset) < kerb - 0.01;
}

// Stretches of { from, to } where one kerb of a road is not cut by another road. `cutFrom` and
// `cutTo` are the roads that end it, or null at the end of the road itself.
function traceKerb(region, side, regions) {
  const others = regions.filter((other) => other !== region);
  const { path, kerb } = region;
  const runs = [];
  let run = null;
  let lastCut = null;
  for (let distance = 0; distance <= path.length; distance += TRACE_STEP) {
    const point = path.at(distance, side * kerb);
    const cut = others.find((other) => isInside(other, point)) ?? null;
    if (!cut) {
      run ??= { region, side, from: distance, to: path.length, cutFrom: lastCut };
    } else if (run) {
      runs.push({ ...run, to: distance, cutTo: cut });
      run = null;
    }
    lastCut = cut;
  }
  if (run) runs.push({ ...run, cutTo: null });
  return runs;
}

// Moves a place straight towards or away from a road, until it is `offset` metres from the middle.
// `path.at` does not give quite the same place in a bend, where it rounds the edges off.
function shiftTo(path, { x, z }, offset) {
  const { distance, offset: before } = path.nearest(x, z);
  const foot = path.at(distance);
  const gap = Math.hypot(x - foot.x, z - foot.z);
  if (gap < 0.5) return path.at(distance, offset);
  const share = (offset * Math.sign(before)) / gap;
  return { x: foot.x + (x - foot.x) * share, z: foot.z + (z - foot.z) * share };
}

// The place near `start` that lies at `first.offset` from one road and `second.offset` from another.
export function findMeeting(first, second, start) {
  let point = start;
  for (let i = 0; i < MEET_STEPS; i++) {
    for (const { path, offset } of [first, second]) {
      point = shiftTo(path, point, offset);
    }
  }
  return point;
}

// One of the two kerbs that meet at a corner. `direction` is 1 if the kerb leads away from the
// corner along its road, and -1 if it leads back. A kerb with a corner at its other end too shares
// its length with that one.
function describeKerb(run, isStart) {
  const length = run.to - run.from;
  return {
    run,
    isStart,
    ...run.region,
    side: run.side,
    direction: isStart ? 1 : -1,
    start: isStart ? run.from : run.to,
    room: run.cutFrom && run.cutTo ? length / 2 : length
  };
}

const lineAt = ({ path, side }, offset) => ({ path, offset: side * offset });

// How far along its road a place is, counted from the corner.
function getReach({ path, direction, start }, { x, z }) {
  return direction * (path.nearest(x, z).distance - start);
}

const pointAt = ({ path, side, direction, start }, reach, offset) =>
  path.at(start + direction * reach, side * offset);

// Points of the arc from one place to another around `centre`, the short way.
function createArc(centre, from, to, radius) {
  const start = Math.atan2(from.z - centre.z, from.x - centre.x);
  const end = Math.atan2(to.z - centre.z, to.x - centre.x);
  const turn = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  return Array.from({ length: ARC_PIECES + 1 }, (_, i) => {
    const angle = start + (turn * i) / ARC_PIECES;
    return [centre.x + Math.cos(angle) * radius, centre.z + Math.sin(angle) * radius];
  });
}

const toPair = ({ x, z }) => [x, z];

function roundOff(kerbs, tip, wallCorner, radius) {
  const [first, second] = kerbs;
  const centre = findMeeting(
    lineAt(first, first.kerb + radius),
    lineAt(second, second.kerb + radius),
    tip
  );
  const reaches = kerbs.map((kerb) => getReach(kerb, centre));
  const [from, to] = kerbs.map(({ path, side, kerb }) =>
    shiftTo(path, centre, side * kerb)
  );
  const kite = [centre, from, tip, to].map(toPair);
  const isWallInFront =
    isInsideOutline(kite, wallCorner.x, wallCorner.z) &&
    Math.hypot(wallCorner.x - centre.x, wallCorner.z - centre.z) >
      radius - STREET.corner.wallRoom;
  const fits = !isWallInFront && kerbs.every(({ room }, i) => reaches[i] <= room);
  return {
    radius,
    centre,
    kite,
    reaches,
    arc: createArc(centre, from, to, radius),
    fits
  };
}

// How far the drawn corner reaches along a kerb: past the arc and the corner of the wall, and in a
// lane as far as its kerb is painted.
function getEndReach(kerb, reach, wallCorner) {
  const least = Math.max(reach, getReach(kerb, wallCorner));
  const wanted = kerb.lane ? least + STREET.corner.paintedKerb : least;
  return Math.max(Math.min(wanted, kerb.room), least);
}

function createCorner(kerbs) {
  const [first, second] = kerbs;
  const tip = findMeeting(
    lineAt(first, first.kerb),
    lineAt(second, second.kerb),
    pointAt(first, 0, first.kerb)
  );
  const wallCorner = findMeeting(
    lineAt(first, first.wall),
    lineAt(second, second.wall),
    tip
  );
  const { mostRadius, leastRadius } = STREET.corner;
  let shape = roundOff(kerbs, tip, wallCorner, mostRadius);
  while (!shape.fits && shape.radius > leastRadius) {
    shape = roundOff(kerbs, tip, wallCorner, shape.radius - RADIUS_STEP);
  }
  const { radius, centre, kite, reaches, arc } = shape;
  const ends = kerbs.map((kerb, i) => {
    const endReach = getEndReach(kerb, reaches[i], wallCorner);
    return {
      ...kerb,
      // Metres along its road where the arc begins, and where the corner as a whole ends.
      arcStart: kerb.start + kerb.direction * reaches[i],
      end: kerb.start + kerb.direction * endReach,
      kerbPoint: toPair(pointAt(kerb, endReach, kerb.kerb)),
      wallPoint: toPair(pointAt(kerb, endReach, kerb.wall))
    };
  });
  return {
    radius,
    centre,
    ends,
    // The tar between the arc and where the two kerbs would have met.
    kite,
    arc,
    tip: toPair(tip),
    kerbLine: [ends[0].kerbPoint, ...arc, ends[1].kerbPoint],
    wallLine: [ends[0].wallPoint, toPair(wallCorner), ends[1].wallPoint]
  };
}

// The kerb that a lane's kerb runs into, out of all `runs`.
function findOtherKerb(kerb, other, runs) {
  const { x, z } = pointAt(kerb, 0, kerb.kerb);
  const { distance, offset } = other.path.nearest(x, z);
  const candidates = runs
    .filter((run) => run.region === other && run.side === Math.sign(offset))
    .flatMap((run) => [
      ...(run.cutFrom === kerb.run.region ? [describeKerb(run, true)] : []),
      ...(run.cutTo === kerb.run.region ? [describeKerb(run, false)] : [])
    ])
    .filter(({ start }) => Math.abs(start - distance) < 4);
  return candidates.sort(
    (one, two) => Math.abs(one.start - distance) - Math.abs(two.start - distance)
  )[0];
}

// The rounded corners between the main road, the lanes, and lanes that meet, and the `straights` between
// them: { path, lane, side, kerb, wall, from, to }, with `arcFrom` and `arcTo` where the arcs begin.
export function createLaneCorners(road, lanes) {
  const regions = createRegions(road, lanes);
  const runs = regions.flatMap((region) =>
    [-1, 1].flatMap((side) => traceKerb(region, side, regions))
  );
  const corners = [];
  for (const run of runs.filter(({ region }) => region.lane)) {
    for (const [isStart, other] of [
      [true, run.cutFrom],
      [false, run.cutTo]
    ]) {
      // Where two lanes meet, only the first of them makes the corner.
      const isTaken = other?.lane && regions.indexOf(other) < regions.indexOf(run.region);
      if (!other || isTaken) continue;
      const kerb = describeKerb(run, isStart);
      const otherKerb = findOtherKerb(kerb, other, runs);
      if (otherKerb) corners.push(createCorner([kerb, otherKerb]));
    }
  }
  const ends = corners.flatMap((corner) => corner.ends);
  const straights = runs.map((run) => {
    const start = ends.find((end) => end.run === run && end.isStart);
    const finish = ends.find((end) => end.run === run && !end.isStart);
    return {
      ...run.region,
      side: run.side,
      from: start?.end ?? run.from,
      to: finish?.end ?? run.to,
      arcFrom: start?.arcStart ?? run.from,
      arcTo: finish?.arcStart ?? run.to
    };
  });
  return { corners, straights };
}
