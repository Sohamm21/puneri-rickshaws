import { ROUTES, STREET } from '../config.js';
import { createRoadPath } from './roadPath.js';
import { lerp } from '../math.js';
import { createRouteEnds } from './routeEnds.js';
import { CORNER_REACH, getGapToCorner } from './roundCorner.js';

// Metres between two places where the edges of a route are looked at.
const EDGE_STEP = 1;
// Metres that an edge has to lie inside another road before it is left out.
const OVERLAP = 0.05;
// Metres between two places where the end of a route is looked at, and how far beyond the end.
const CAP_STEP = 0.4;
const CAP_PROBE = 0.3;
// Metres that a route reaches into the main road, so that no gap is left where they meet at an angle.
const LEAD = 1;
// An end of which more than this is open has a footpath across it.
const LEAST_CLOSED = 3;
// A bend is sharp if the cosine of its turn is less than this.
const SHARP_BEND = 0.7;
// How round the tar is at the corners of such an end.
const END_RADIUS = 1.4;
// Metres of a box around a stretch of route, so that far ones need no exact look.
const STRETCH = 60;
// Roads that meet at a smaller angle than this, as its sine, run along each other and do not cross.
const LEAST_CROSSING = 0.5;
// Openings in the kerbs that are closer together than this belong to one junction.
const JUNCTION_GAP = 3;
// Metres beyond the kerb in which the road that joins is looked for.
const JOIN_PROBE = 0.5;

const getLength = ([[fromX, fromZ], [toX, toZ]]) => Math.hypot(toX - fromX, toZ - fromZ);

// Boxes around the parts of a path, `reach` metres wider than it on each side.
function getStretches(path, reach) {
  const stretches = [];
  for (let from = 0; from < path.length; from += STRETCH) {
    const places = [];
    for (let along = 0; along <= STRETCH; along += 5) {
      places.push(path.at(Math.min(path.length, from + along)));
    }
    const [xs, zs] = [places.map(({ x }) => x), places.map(({ z }) => z)];
    stretches.push({
      minX: Math.min(...xs) - reach,
      maxX: Math.max(...xs) + reach,
      minZ: Math.min(...zs) - reach,
      maxZ: Math.max(...zs) + reach
    });
  }
  return stretches;
}

// The straight parts on both sides of each sharp bend in the `points` of a route, by the corner they lead
// away from.
function findLegs(points, index) {
  const leadTo = (corner, [toX, toZ]) => {
    const [dx, dz] = [toX - corner[0], toZ - corner[1]];
    const length = Math.hypot(dx, dz);
    return { index, corner, alongX: dx / length, alongZ: dz / length, length };
  };
  return points.slice(1, -1).flatMap((corner, i) => {
    const [before, after] = [leadTo(corner, points[i]), leadTo(corner, points[i + 2])];
    const straightness = -(before.alongX * after.alongX + before.alongZ * after.alongZ);
    return straightness < SHARP_BEND ? [before, after] : [];
  });
}

// Splits both edges of a route into the parts that `isOpen` leaves, as { side, from, to } along it.
function findRuns(path, offset, isOpen) {
  const runs = [];
  const count = Math.ceil(path.length / EDGE_STEP);
  for (const side of [-1, 1]) {
    let from = null;
    for (let i = 0; i <= count; i++) {
      const along = (i / count) * path.length;
      const { x, z } = path.at(along, side * offset);
      const isClosed = !isOpen(x, z);
      if (isClosed) from ??= along;
      if (from === null || (isClosed && i < count)) continue;
      const to = isClosed ? along : along - path.length / count;
      if (to - from >= EDGE_STEP) runs.push({ side, from, to });
      from = null;
    }
  }
  return runs;
}

// Where other roads meet a route, as { from, to, others } in metres along it. `others` are the ids of the
// routes that join there, and it is empty where only the main road or a lane does.
function findJunctions({ path, kerbs, kerbHalfWidth }, findRoutesAt) {
  const openings = [-1, 1].flatMap((side) => {
    const closed = kerbs.filter((kerb) => kerb.side === side);
    const starts = [0, ...closed.map(({ to }) => to)];
    const ends = [...closed.map(({ from }) => from), path.length];
    return starts.map((from, i) => ({ from, to: ends[i] }));
  });
  const junctions = [];
  for (const { from, to } of openings.sort((a, b) => a.from - b.from)) {
    const last = junctions.at(-1);
    if (last && from - last.to < JUNCTION_GAP) last.to = Math.max(last.to, to);
    else junctions.push({ from, to });
  }
  return junctions.map(({ from, to }) => {
    const others = new Set();
    for (let along = from; along <= to; along += EDGE_STEP) {
      for (const offset of [-kerbHalfWidth - JOIN_PROBE, 0, kerbHalfWidth + JOIN_PROBE]) {
        const { x, z } = path.at(along, offset);
        for (const id of findRoutesAt(x, z)) others.add(id);
      }
    }
    return { from, to, others: [...others] };
  });
}

// The network of roads around the main road, from definitions with { id, kind, name, marathi, path }. Each
// route becomes { ...definition, path, halfWidth, kerbHalfWidth, kerbs, walls, caps, junctions }. `kerbs` and
// `walls` are the parts of its edges, as { side, from, to } in metres along its path, that no other road
// crosses.
// `isOnOthers(x, z, part)` says whether a place lies on the main road or a lane, where `part` is 'tar' or
// 'all' for its footpaths too.
export function createRoutes(definitions, isOnOthers) {
  const routes = definitions.map((definition) => {
    const sizes = ROUTES.kinds[definition.kind];
    const path = createRoadPath(definition.path);
    return { ...definition, ...sizes, path };
  });
  const legs = definitions.flatMap(({ path }, index) => findLegs(path, index));
  const stretches = routes.map(({ path, halfWidth }) =>
    getStretches(path, halfWidth + ROUTES.boxRoom)
  );

  // Whether a place can be near a route, which is quick to tell.
  const isInStretch = (index, x, z) =>
    stretches[index].some(
      ({ minX, maxX, minZ, maxZ }) => x > minX && x < maxX && z > minZ && z < maxZ
    );

  // Where a place lies as somebody on the route sees it, or null if it is nowhere near: how far along it, how
  // far to the right, how far past the nearest end and how far before it. `right` and `out` are the directions of those.
  function measure(index, x, z) {
    if (!isInStretch(index, x, z)) return null;
    const { path } = routes[index];
    const { distance, offset } = path.nearest(x, z);
    const { x: middleX, z: middleZ, yaw } = path.at(distance);
    const right = [Math.cos(yaw), -Math.sin(yaw)];
    const nearEnd = distance < path.length / 2 ? 0 : 1;
    const outwards = nearEnd === 0 ? 1 : -1;
    const out = [Math.sin(yaw) * outwards, Math.cos(yaw) * outwards];
    const toEnd = nearEnd === 0 ? distance : path.length - distance;
    if (toEnd > 0) {
      const size = Math.abs(offset);
      // `yaw` is rounded off in a bend, but the kerb is as straight as the path.
      const straight =
        size > 0.1 ? [(x - middleX) / offset, (z - middleZ) / offset] : right;
      return {
        distance,
        across: offset,
        beyond: 0,
        toEnd,
        right: straight,
        out,
        nearEnd,
        end: null
      };
    }
    const [dx, dz] = [x - middleX, z - middleZ];
    return {
      distance,
      across: dx * right[0] + dz * right[1],
      beyond: Math.max(0, dx * out[0] + dz * out[1]),
      toEnd,
      right,
      out,
      nearEnd,
      end: ends[index][nearEnd]
    };
  }

  // How each end of a route goes on, first for its start. `lead` is how far it carries on in a straight line
  // into the main road, `isClosed` that a footpath and a wall lie across it, and `isContinued` that
  // another route or a lane carries it on.
  const ends = routes.map(() => [{ lead: 0 }, { lead: 0 }]);
  const closedEnds = [];

  // Where a place is along a route and how far from its middle, or null if it is not on it.
  function locate(index, x, z) {
    const place = measure(index, x, z);
    if (!place) return null;
    if (place.end && (place.beyond === 0 || place.beyond > place.end.lead)) return null;
    return { distance: place.distance, outward: Math.abs(place.across) };
  }

  // How far a place is from the middle of a route, or Infinity if it is nowhere near.
  const getOutward = (index, x, z) => locate(index, x, z)?.outward ?? Infinity;

  const routeEnds = createRouteEnds(
    routes,
    (x, z) => isOnOthers(x, z, 'all'),
    STREET.laneFootpathWidth
  );
  const { joints, seams, getGapToBend, describeSeam, getGapToSeam, findBendWalls } =
    routeEnds;
  const continued = [
    ...joints.flatMap(({ one, other }) => [one, other]),
    ...seams.filter(({ isLane }) => isLane).map(({ end }) => end)
  ];
  for (const { index, along } of continued)
    ends[index][along === 0 ? 0 : 1].isContinued = true;

  // The same as describeKerb close to a closed end, where the kerb goes round two corners of the tar.
  function describeClosedEnd({ across, beyond, toEnd, right, out }, past) {
    const side = Math.sign(across) || 1;
    const pastEnd = beyond - toEnd;
    const [sideways, outwards] = [past, pastEnd].map((gap) =>
      Math.max(0, gap + END_RADIUS)
    );
    const size = Math.hypot(sideways, outwards);
    const gap = size + Math.min(0, Math.max(past, pastEnd) + END_RADIUS) - END_RADIUS;
    // Well inside there is only the nearest of the edges.
    const isBesideSide = past > pastEnd;
    const [x, z] =
      size > 0 ? [sideways / size, outwards / size] : isBesideSide ? [1, 0] : [0, 1];
    return {
      gap,
      x: right[0] * side * x + out[0] * z,
      z: right[1] * side * x + out[1] * z
    };
  }

  // Metres from a place to the kerb of a route, less than 0 on its tar, with what getGapToCorner needs.
  // It is null if the route is not there. Its ends are edges too.
  function describeKerb(index, x, z) {
    const place = measure(index, x, z);
    if (!place) return null;
    const { kerbHalfWidth, halfWidth } = routes[index];
    const { across, beyond, right, out, end } = place;
    const side = Math.sign(across) || 1;
    const room = halfWidth - kerbHalfWidth;
    const past = Math.abs(across) - kerbHalfWidth;
    if (
      end?.isClosed ||
      (place.toEnd < END_RADIUS && ends[index][place.nearEnd].isClosed)
    ) {
      return { ...describeClosedEnd(place, past), room };
    }
    if (end && !(beyond > 0 && beyond <= end.lead)) {
      const pastEnd = beyond - end.lead;
      const pastSide = Math.max(0, past);
      const gap = Math.hypot(pastSide, pastEnd);
      const [sideways, outwards] = gap > 0 ? [pastSide / gap, pastEnd / gap] : [0, 1];
      return {
        gap,
        room,
        x: right[0] * side * sideways + out[0] * outwards,
        z: right[1] * side * sideways + out[1] * outwards,
        isContinued: end.isContinued
      };
    }
    return { gap: past, room, x: right[0] * side, z: right[1] * side };
  }

  // The kerbs of both roads that meet in a sharp bend of a route, for a place beside them. describeKerb only
  // knows the nearest, but another route can have a corner with either.
  function describeSharpBends(x, z) {
    return legs.flatMap(({ index, corner, alongX, alongZ, length }) => {
      const [dx, dz] = [x - corner[0], z - corner[1]];
      const along = dx * alongX + dz * alongZ;
      if (along < 0 || along > length) return [];
      const across = dx * alongZ - dz * alongX;
      const { kerbHalfWidth, halfWidth } = routes[index];
      const gap = Math.abs(across) - kerbHalfWidth;
      if (gap > CORNER_REACH) return [];
      const side = Math.sign(across) || 1;
      const room = halfWidth - kerbHalfWidth;
      return [{ gap, room, x: alongZ * side, z: -alongX * side }];
    });
  }

  // Metres from a place to the kerb of the routes, round their corners. It is less than 0 on their tar.
  function getKerbGap(x, z) {
    const seam = describeSeam(x, z);
    let gap = Math.min(seam?.gap ?? Infinity, getGapToBend(x, z, 'kerbHalfWidth'));
    const near = [...(seam?.isLane ? [seam] : []), ...describeSharpBends(x, z)];
    for (let i = 0; i < routes.length; i++) {
      const kerb = describeKerb(i, x, z);
      if (!kerb) continue;
      gap = Math.min(gap, kerb.gap);
      if (kerb.gap > CORNER_REACH || kerb.isContinued) continue;
      for (const other of near) gap = Math.min(gap, getGapToCorner(kerb, other));
      near.push(kerb);
    }
    return gap;
  }

  // The same without the corners, for the tar that is drawn from kerb to kerb.
  const getStraightGap = (x, z) =>
    Math.min(...routes.map((_, i) => describeKerb(i, x, z)?.gap ?? Infinity));

  // Metres from a place to the wall round the footpath across a closed end, or Infinity away from there.
  function getGapToEndWall(x, z) {
    let gap = Infinity;
    for (const { index, isStart } of closedEnds) {
      const place = measure(index, x, z);
      if (!place?.end || place.beyond === 0 || place.distance <= 0 !== isStart) continue;
      const { halfWidth, kerbHalfWidth } = routes[index];
      const depth = halfWidth - kerbHalfWidth;
      gap = Math.min(
        gap,
        Math.max(Math.abs(place.across) - halfWidth, place.beyond - depth)
      );
    }
    return gap;
  }

  // Metres from a place to the nearest wall of the routes. It is less than 0 between them.
  const getWallGap = (x, z) =>
    Math.min(
      getGapToBend(x, z, 'halfWidth'),
      getGapToEndWall(x, z),
      ...routes.map(({ halfWidth }, i) => getOutward(i, x, z) - halfWidth)
    );

  // Whether a place is between the walls of a route, or up to `margin` metres outside them.
  const isNearRoute = (x, z, margin = 0) =>
    routes.some(({ halfWidth }, i) => getOutward(i, x, z) < halfWidth + margin) ||
    getGapToBend(x, z, 'halfWidth') < margin ||
    getGapToEndWall(x, z) < margin;

  // Whether it is the 'tar' of a route, on its 'footpath', or neither, which is null.
  function getRouteGround(x, z) {
    if (getKerbGap(x, z) < 0) return 'tar';
    return isNearRoute(x, z) ? 'footpath' : null;
  }

  // Whether a place is on the tar of any road: a route, the main road or a lane.
  const isOnTar = (x, z) => getRouteGround(x, z) === 'tar' || isOnOthers(x, z, 'tar');

  // Whether a place on the route with this index is also on the tar of the main road, of a lane or of a
  // route that crosses it. One that runs along it before it turns off only counts if it is wider, so that
  // one of the two has the lines on the tar they share.
  function isOnCrossingTar(index, x, z) {
    if (isOnOthers(x, z, 'tar')) return true;
    const { path } = routes[index];
    const { yaw } = path.at(path.nearest(x, z).distance);
    return routes.some((other, i) => {
      const place = i === index ? null : locate(i, x, z);
      if (!place || place.outward >= other.kerbHalfWidth) return false;
      if (other.kerbHalfWidth > routes[index].kerbHalfWidth) return true;
      const turn = Math.sin(other.path.at(place.distance).yaw - yaw);
      return Math.abs(turn) >= LEAST_CROSSING;
    });
  }

  const findRoutesAt = (index) => (x, z) =>
    routes
      .filter(
        ({ kerbHalfWidth }, i) => i !== index && getOutward(i, x, z) < kerbHalfWidth
      )
      .map(({ id }) => id);

  function findEdges(route, index, width, part) {
    return findRuns(route.path, route[width], (x, z) => {
      if (isOnOthers(x, z, part)) return true;
      return routes.some(
        (other, i) => i !== index && getOutward(i, x, z) < other[width] - OVERLAP
      );
    });
  }

  // Whether a place just outside a route is part of any other road.
  const isElsewhere = (index, x, z) =>
    isOnOthers(x, z, 'all') ||
    getGapToBend(x, z, 'halfWidth') < 0 ||
    routes.some((other, j) => j !== index && getOutward(j, x, z) < other.halfWidth);

  // The parts of a line between two places [x, z] that no other road crosses, as lines too. `probe` is the
  // way [x, z] from the line to where the other roads are looked for.
  function findOpenLines(index, [start, end], probe) {
    const lines = [];
    let from = null;
    const count = Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / CAP_STEP);
    const place = (i) => start.map((value, axis) => lerp(value, end[axis], i / count));
    for (let i = 0; i <= count; i++) {
      const [x, z] = place(i);
      const isOpen = !isElsewhere(index, x + probe[0], z + probe[1]);
      if (isOpen) from ??= i;
      if (from === null || (isOpen && i < count)) continue;
      // A little longer than what is open, so that nobody slips through beside it.
      lines.push({
        line: [place(Math.max(0, from - 1)), place(i)],
        isWhole: from === 0 && i === count && isOpen
      });
      from = null;
    }
    return lines;
  }

  // The walls across an end of a route where it does not run into anything, `depth` metres beyond it.
  function findCaps(index, isStart, depth = 0) {
    const { path, halfWidth } = routes[index];
    const along = isStart ? 0 : path.length;
    const outwards = isStart ? -1 : 1;
    const corner = (side, beyond) => {
      const { x, z } = path.at(along + outwards * beyond, side * halfWidth);
      return [x, z];
    };
    const { yaw } = path.at(along);
    const out = [
      -Math.sin(yaw) * outwards * CAP_PROBE,
      -Math.cos(yaw) * outwards * CAP_PROBE
    ];
    const right = [Math.cos(yaw) * CAP_PROBE, -Math.sin(yaw) * CAP_PROBE];
    const across = findOpenLines(index, [corner(-1, depth), corner(1, depth)], out);
    const beside =
      depth === 0
        ? []
        : [-1, 1].flatMap((side) =>
            findOpenLines(
              index,
              [corner(side, 0), corner(side, depth)],
              right.map((value) => value * side)
            )
          );
    return [...across, ...beside].map((cap) => ({ ...cap, along }));
  }

  // Whether the middle of a wall round a bend is not on a route that joins there.
  const isOffRoutes = ([[fromX, fromZ], [toX, toZ]]) => {
    const [x, z] = [(fromX + toX) / 2, (fromZ + toZ) / 2];
    return routes.every(
      ({ halfWidth }, i) => getOutward(i, x, z) > halfWidth - CAP_PROBE
    );
  };

  const caps = routes.map(({ path, halfWidth, kerbHalfWidth }, index) =>
    [true, false].flatMap((isStart) => {
      const end = ends[index][isStart ? 0 : 1];
      const isLane = seams.some((seam) => seam.isLane && seam.end.index === index);
      const along = isStart ? -CAP_PROBE : path.length + CAP_PROBE;
      const { x, z } = path.at(along);
      if (isOnOthers(x, z, 'tar') && !(isLane && isStart)) end.lead = LEAD;
      if (end.lead > 0) return [];
      const found = findCaps(index, isStart);
      if (end.isContinued || !found.some(({ line }) => getLength(line) > LEAST_CLOSED))
        return found;
      end.isClosed = true;
      closedEnds.push({ index, isStart });
      return findCaps(index, isStart, halfWidth - kerbHalfWidth);
    })
  );

  return {
    routes: routes.map((route, i) => {
      const kerbs = findEdges(route, i, 'kerbHalfWidth', 'tar');
      return {
        ...route,
        caps: [...caps[i], ...findBendWalls(i).filter(({ line }) => isOffRoutes(line))],
        kerbs,
        // Places along it, outside of its ends, up to which its tar reaches into the main road.
        leads: ends[i].flatMap(({ lead }, j) =>
          lead > 0 ? [j === 0 ? -lead : route.path.length + lead] : []
        ),
        walls: findEdges(route, i, 'halfWidth', 'all'),
        junctions: findJunctions({ ...route, kerbs }, findRoutesAt(i))
      };
    }),
    isNearRoute,
    getRouteGround,
    isOnTar,
    isOnCrossingTar,
    isOnOthers,
    getKerbGap,
    getStraightGap,
    getWallGap,
    getGapToSeam,
    joints,
    seams
  };
}
