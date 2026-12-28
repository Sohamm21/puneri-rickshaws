import { ROUTES } from '../config.js';
import { createRoadPath } from './roadPath.js';

// Metres between two places where the edges of a route are looked at.
const EDGE_STEP = 1;
// Metres that an edge has to lie inside another road before it is left out.
const OVERLAP = 0.05;
// Metres between two places where the end of a route is looked at, and how far beyond the end.
const CAP_STEP = 0.4;
const CAP_PROBE = 0.3;
// Metres of a box around a stretch of route, so that far ones need no exact look.
const STRETCH = 60;
// The corner between two roads is a curve, as wide as the narrower footpath leaves room for. Roads that
// run almost the same way have no corner: this is the least sine of the angle between them.
const CORNER = { radiusPerWidth: 2.4, mostRadius: 5, leastTurn: 0.5 };
// Openings in the kerbs that are closer together than this belong to one junction.
const JUNCTION_GAP = 3;
// Metres beyond the kerb in which the road that joins is looked for.
const JOIN_PROBE = 0.5;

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
  const stretches = routes.map(({ path, halfWidth }) =>
    getStretches(path, halfWidth + ROUTES.boxRoom)
  );

  // Where a place is along a route and how far from its middle, or null if it is nowhere near.
  function locate(index, x, z) {
    const isNear = stretches[index].some(
      ({ minX, maxX, minZ, maxZ }) => x > minX && x < maxX && z > minZ && z < maxZ
    );
    if (!isNear) return null;
    const { path } = routes[index];
    const { distance, offset } = path.nearest(x, z);
    // Past its ends there is no road any more.
    const isBeyond = distance <= 0 || distance >= path.length;
    return isBeyond ? null : { distance, outward: Math.abs(offset) };
  }

  // How far a place is from the middle of a route, or Infinity if it is nowhere near.
  const getOutward = (index, x, z) => locate(index, x, z)?.outward ?? Infinity;

  // Whether a place on the footpath is cut off by the curve between two routes that meet.
  function isInCorner(x, z) {
    const near = routes.flatMap(({ path, halfWidth, kerbHalfWidth }, i) => {
      const place = locate(i, x, z);
      if (!place || place.outward > kerbHalfWidth + CORNER.mostRadius) return [];
      const { yaw } = path.at(place.distance);
      return [
        { yaw, gap: place.outward - kerbHalfWidth, room: halfWidth - kerbHalfWidth }
      ];
    });
    return near.some((one, i) =>
      near.slice(i + 1).some((other) => {
        if (Math.abs(Math.sin(one.yaw - other.yaw)) < CORNER.leastTurn) return false;
        const radius = Math.min(
          CORNER.mostRadius,
          CORNER.radiusPerWidth * Math.min(one.room, other.room)
        );
        const [across, along] = [radius - one.gap, radius - other.gap];
        return across > 0 && along > 0 && Math.hypot(across, along) > radius;
      })
    );
  }

  // Whether a place is between the walls of a route, or up to `margin` metres outside them.
  const isNearRoute = (x, z, margin = 0) =>
    routes.some(({ halfWidth }, i) => getOutward(i, x, z) < halfWidth + margin);

  // Whether it is the 'tar' of a route, on its 'footpath', or neither, which is null.
  function getRouteGround(x, z) {
    let ground = null;
    for (const [i, { halfWidth, kerbHalfWidth }] of routes.entries()) {
      const outward = getOutward(i, x, z);
      if (outward < kerbHalfWidth) return 'tar';
      if (outward < halfWidth) ground = 'footpath';
    }
    return ground === 'footpath' && isInCorner(x, z) ? 'tar' : ground;
  }

  // Whether a place is on the tar of any road: a route, the main road or a lane.
  const isOnTar = (x, z) => getRouteGround(x, z) === 'tar' || isOnOthers(x, z, 'tar');

  // Whether a place on the route with this index is also on the tar of the main road, of a lane or of a
  // route that crosses it. One that runs along it before it turns off does not count.
  function isOnCrossingTar(index, x, z) {
    if (isOnOthers(x, z, 'tar')) return true;
    const { path } = routes[index];
    const { yaw } = path.at(path.nearest(x, z).distance);
    return routes.some((other, i) => {
      const place = i === index ? null : locate(i, x, z);
      if (!place || place.outward >= other.kerbHalfWidth) return false;
      const turn = Math.sin(other.path.at(place.distance).yaw - yaw);
      return Math.abs(turn) >= CORNER.leastTurn;
    });
  }

  // Whether no other route has its kerb closer to a place than the route with this index.
  function isOwnKerb(index, x, z) {
    const gapTo = (i) => getOutward(i, x, z) - routes[i].kerbHalfWidth;
    const gap = gapTo(index);
    return routes.every((_, i) => i === index || gapTo(i) >= gap);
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

  // What closes the ends of a route where it does not run into anything: walls across it, as lines from
  // one [x, z] to another.
  function findCaps({ path, halfWidth }, index) {
    const ends = [
      { along: 0, probe: -CAP_PROBE },
      { along: path.length, probe: path.length + CAP_PROBE }
    ];
    return ends.flatMap(({ along, probe }) => {
      const caps = [];
      let from = null;
      const count = Math.ceil((2 * halfWidth) / CAP_STEP);
      const place = (i, distance) => {
        const { x, z } = path.at(distance, -halfWidth + (i / count) * 2 * halfWidth);
        return [x, z];
      };
      for (let i = 0; i <= count; i++) {
        const [x, z] = place(i, probe);
        const isOpen =
          isOnOthers(x, z, 'all') ||
          routes.some((other, j) => j !== index && getOutward(j, x, z) < other.halfWidth);
        if (!isOpen) from ??= i;
        if (from === null || (!isOpen && i < count)) continue;
        // A little longer than what is open, so that nobody slips through beside it.
        const line = [Math.max(0, from - 1), i].map((step) => place(step, along));
        caps.push({ line, isWhole: from === 0 && i === count && !isOpen, along });
        from = null;
      }
      return caps;
    });
  }

  return {
    routes: routes.map((route, i) => {
      const kerbs = findEdges(route, i, 'kerbHalfWidth', 'tar');
      return {
        ...route,
        caps: findCaps(route, i),
        kerbs,
        walls: findEdges(route, i, 'halfWidth', 'all'),
        junctions: findJunctions({ ...route, kerbs }, findRoutesAt(i))
      };
    }),
    isNearRoute,
    getRouteGround,
    isOnTar,
    isOnCrossingTar,
    isOwnKerb
  };
}
