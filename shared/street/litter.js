import { GARBAGE, LITTER, PAAN_STALL, STREET } from '../config.js';
import { lerp } from '../math.js';
import { createRandom } from '../random.js';
import { createLitterRules } from './cleanPlaces.js';
import { isNearLane } from './lanes.js';
import { signedOffset } from './streetLayout.js';

const SIDES = ['west', 'east'];
// How often each kind of litter turns up in a place, compared with the others there.
const MIXES = {
  gutter: {
    leaves: 3,
    butts: 3,
    wrapper: 3,
    paper: 2,
    crumpled: 2,
    cup: 2,
    newspaper: 1,
    bag: 0.8,
    bottle: 0.6,
    cardboard: 0.5,
    petals: 0.4
  },
  edge: {
    leaves: 5,
    wrapper: 2,
    paper: 2,
    newspaper: 0.8,
    cup: 0.7,
    bag: 0.6,
    cardboard: 0.5,
    petals: 0.5
  },
  wall: {
    leaves: 3,
    wrapper: 2,
    paper: 1.5,
    crumpled: 1.5,
    cup: 1,
    newspaper: 1,
    bottle: 0.7,
    bag: 0.6,
    cardboard: 0.4
  },
  tree: { leaves: 12, petals: 0.6, wrapper: 0.8, cup: 0.4 },
  stall: { wrapper: 3, paper: 2, bag: 1.4, cardboard: 1.2, crumpled: 1, cup: 1 },
  snackShop: {
    cup: 5,
    butts: 3,
    paper: 2,
    crumpled: 2,
    wrapper: 2,
    coconut: 0.8,
    bottle: 0.6
  },
  parked: { wrapper: 2, butts: 2, cup: 1.5, paper: 1.5, leaves: 1, bottle: 0.4 },
  heap: {
    wrapper: 3,
    paper: 2,
    crumpled: 2,
    bag: 2,
    cup: 1.5,
    newspaper: 1,
    bottle: 1,
    coconut: 0.7,
    cardboard: 0.7
  },
  road: { leaves: 2, paper: 1, wrapper: 1, butts: 1 }
};
// The tar ends in a slope here, on which nothing flat can lie.
const TAR_SLOPE = { from: 4.3, to: 4.95 };
// The top of the kerb is higher than the footpath behind it.
const KERB = { from: 6.32, to: 6.75 };
const LANE_START = STREET.boundaryOffset + 2;

// A number between the two in `pair`.
function pickBetween([least, most], random) {
  return lerp(least, most, random());
}

function pickCount([least, most], random) {
  return least + Math.floor(random() * (most - least + 1));
}

// One kind of litter from a mix.
function pickKind(mix, random) {
  const kinds = Object.entries(mix);
  let left = random() * kinds.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [kind, weight] of kinds) {
    left -= weight;
    if (left < 0) return kind;
  }
  return kinds[0][0];
}

// Positions along something at uneven gaps.
function walkAlong(from, to, gap, random) {
  const places = [];
  let along = from + random() * gap[1];
  while (along < to) {
    places.push(along);
    along += pickBetween(gap, random);
  }
  return places;
}

// Whether something flat would lie on the slope of the tar or across the kerb.
function isOnEdge(road, x, z) {
  const outward = Math.abs(road.nearest(x, z).offset);
  return [TAR_SLOPE, KERB].some(({ from, to }) => outward > from && outward < to);
}

// What stands on the main road and its lanes. The roads around them have no litter.
const isOffRoutes = ({ routeId }) => routeId === undefined;

// All the small litter as { kind, x, z, yaw, size, shape }, where `size` and `shape` are numbers
// from 0 to 1. `garbage` comes from garbage.js and `snackShops` are places { x, z, yaw } of shops
// that sell tea and snacks.
export function placeLitter(map, garbage, snackShops = []) {
  const random = createRandom(LITTER.seed);
  const { road, lanes, layout } = map;
  const mayLieAt = createLitterRules(map);
  const pieces = [];

  function isBesideBin(x, z) {
    return garbage.bins.some(
      (bin) => Math.hypot(bin.x - x, bin.z - z) < GARBAGE.cleanAroundBin
    );
  }

  function drop(mix, { x, z }) {
    // Always the same number of random ones, so one piece less does not change all the others.
    const piece = {
      kind: pickKind(MIXES[mix], random),
      x,
      z,
      yaw: random() * Math.PI * 2,
      size: random(),
      shape: random()
    };
    if (mayLieAt(x, z) && !isOnEdge(road, x, z) && !isBesideBin(x, z)) pieces.push(piece);
  }

  // Drops a few pieces around a point, up to a distance within `reach` from it.
  function dropAround(mix, { x, z }, count, reach) {
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const away = pickBetween(reach, random);
      drop(mix, { x: x + Math.cos(angle) * away, z: z + Math.sin(angle) * away });
    }
  }

  for (const side of SIDES) {
    for (const [mix, strip] of [
      ['gutter', LITTER.gutter],
      ['edge', LITTER.roadEdge],
      ['wall', LITTER.footpathWall]
    ]) {
      const { gap, pieces: count, offset, spread } = strip;
      for (const along of walkAlong(road.start, road.end, gap, random)) {
        for (let i = pickCount(count, random); i > 0; i--) {
          const distance = along + (random() - 0.5) * 2 * spread;
          drop(mix, road.at(distance, signedOffset(side, pickBetween(offset, random))));
        }
      }
    }
    const { gap, offset } = LITTER.roadMiddle;
    for (const along of walkAlong(road.start, road.end, gap, random)) {
      drop('road', road.at(along, signedOffset(side, pickBetween(offset, random))));
    }
  }

  for (const lane of lanes) {
    const { path, kerbHalfWidth } = lane;
    const others = lanes.filter((other) => other !== lane);
    for (const { gap, pieces: count, fromKerb, spread } of [
      LITTER.laneGutter,
      LITTER.laneWall
    ]) {
      for (const direction of [-1, 1]) {
        for (const along of walkAlong(0, path.length - 2, gap, random)) {
          for (let i = pickCount(count, random); i > 0; i--) {
            const offset = direction * (kerbHalfWidth - pickBetween(fromKerb, random));
            const place = path.at(along + (random() - 0.5) * 2 * spread, offset);
            const isOut = Math.abs(road.nearest(place.x, place.z).offset) < LANE_START;
            if (!isOut && !isNearLane(others, place.x, place.z, 0)) drop('wall', place);
          }
        }
      }
    }
  }

  for (const tree of layout.trees.filter(isOffRoutes)) {
    dropAround('tree', tree, pickCount(LITTER.treePieces, random), LITTER.treeReach);
  }
  for (const stall of layout.stalls) {
    dropAround('stall', stall, pickCount(LITTER.stallPieces, random), [0.8, 1.7]);
  }
  for (const { x, z, yaw } of snackShops) {
    const door = { x: x + Math.sin(yaw) * 1.8, z: z + Math.cos(yaw) * 1.8 };
    dropAround('snackShop', door, pickCount(LITTER.snackShopPieces, random), [0.2, 2]);
  }
  const parked = [...layout.parkedScooters, ...layout.parkedCars];
  for (const vehicle of parked.filter(isOffRoutes)) {
    if (random() < LITTER.parkedShare) dropAround('parked', vehicle, 1, [0.4, 1.1]);
  }
  for (const heap of garbage.heaps) {
    dropAround('heap', heap, LITTER.heapPieces, LITTER.heapReach);
  }
  return pieces;
}

// Gutka stains low on kerbs, lamp posts, lane walls and around paan stalls, as { surface, x, z, yaw, size, shape }.
// `yaw` is where the stained side faces.
export function placeStains(map) {
  const random = createRandom(LITTER.seed + 1);
  const { road, lanes, layout } = map;
  const mayLieAt = createLitterRules(map);
  const stains = [];
  const { kerbGap, wallGap, lampShare } = LITTER.stains;

  function add(surface, { x, z }, yaw) {
    const stain = { surface, x, z, yaw, size: random(), shape: random() };
    if (mayLieAt(x, z)) stains.push(stain);
  }

  for (const side of SIDES) {
    const towardsRoad = side === 'east' ? -Math.PI / 2 : Math.PI / 2;
    for (const along of walkAlong(road.start, road.end, kerbGap, random)) {
      const place = road.at(along, signedOffset(side, STREET.roadHalfWidth));
      add('kerb', place, place.yaw + towardsRoad);
    }
  }
  for (const lamp of layout.lamps.filter(isOffRoutes)) {
    const towardsRoad = lamp.side === 'east' ? -Math.PI / 2 : Math.PI / 2;
    if (random() < lampShare) add('lamp', lamp, lamp.yaw + towardsRoad);
  }
  for (const { edges, path } of lanes) {
    for (const points of edges) {
      for (const along of walkAlong(1, points.length - 2, wallGap, random)) {
        const index = Math.floor(along);
        const [x, z] = points[index];
        const [nextX, nextZ] = points[index + 1];
        const { offset } = path.nearest(x, z);
        const inward = offset > 0 ? -Math.PI / 2 : Math.PI / 2;
        // Paths face the way they go, and so do their edges.
        const yaw = Math.atan2(x - nextX, z - nextZ) + inward;
        const middle = { x: (x + nextX) / 2, z: (z + nextZ) / 2 };
        add('wall', middle, yaw);
      }
    }
  }
  // Customers of a paan stall do not walk far: its side, the footpath beside it and the kerb in front.
  const beside = PAAN_STALL.halfLength;
  for (const { side, distance } of layout.paanStalls) {
    const towardsRoad = side === 'east' ? -Math.PI / 2 : Math.PI / 2;
    for (const [surface, along, offset] of [
      ['board', -beside + 0.04, PAAN_STALL.offset - 0.1],
      ['ground', -beside - 0.45, PAAN_STALL.offset - 0.2],
      ['ground', -beside - 0.75, PAAN_STALL.offset + 0.35],
      ['ground', beside + 0.4, PAAN_STALL.offset - 0.6],
      ['kerb', -0.9, STREET.roadHalfWidth],
      ['kerb', 0.35, STREET.roadHalfWidth]
    ]) {
      const place = road.at(distance + along, signedOffset(side, offset));
      add(surface, place, place.yaw + (surface === 'kerb' ? towardsRoad : 0));
    }
  }
  return stains;
}
