import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { traceGrounds } from '../../../shared/street/routeLandmarks.js';
import { planBuildings } from '../street/buildings.js';
import { createInfillBuildings, findFrontage } from '../street/frontages.js';
import { createLaneBuildings, overlaps } from '../street/laneScenery.js';
import { getCharacter } from './characters.js';
import { createOutlineIndex } from './outlineIndex.js';
import { createRoadCheck } from './roadCheck.js';

const SEED = 1947;
// How far behind the wall a building still counts as standing beside the road, and as close to it.
const SEEN_DEPTH = 22;
const SHOP_DEPTH = 13;
const SHOP_SETBACK = 2.6;
// Metres to try again further on where something is in the way, and to look for the next building.
const STEP = 2;
const PLOT_SAMPLES = 9;
const ROOM_BESIDE_ROAD = 1;
const NEARBY = 45;
// Buildings from the map may touch the wall.
const TOUCHING = -0.3;
const LEAST_PLOT_WIDTH = 7;
// The houses across an end that leads nowhere.
const END_PLOT = { setback: 4, depth: 12, sides: 4 };

const pickBetween = ([least, most], random) => lerp(least, most, random());

// Whether the walls of a building stay off every road.
function isOffRoads(outline, isRoadNear) {
  return outline.every(([x, z], i) => {
    const [nextX, nextZ] = outline[(i + 1) % outline.length];
    const count = Math.ceil(Math.hypot(nextX - x, nextZ - z)) || 1;
    return Array.from({ length: count }, (_, j) => j / count).every(
      (share) => !isRoadNear(lerp(x, nextX, share), lerp(z, nextZ, share), TOUCHING)
    );
  });
}

// The first building that is seen from the wall of a route, no further than `depth` behind it.
export function findBehindWall(index, { path, halfWidth }, side, along, depth) {
  const { x, z } = path.at(along, side * halfWidth);
  return findFrontage(
    index.near(x, z, depth + 1),
    path,
    side === 1 ? 'east' : 'west',
    along,
    { searchStart: halfWidth, searchEnd: halfWidth + depth }
  );
}

// Everything that the main road and its lanes already have, as in street/index.js.
function getMainRoadBuildings(map) {
  const front = [...map.buildings, ...createInfillBuildings(map)];
  return [...front, ...createLaneBuildings(map.lanes, front, map.network)];
}

// A plot beside a route, as four corners.
function createPlot({ path, halfWidth }, side, { from, to, setback, depth }) {
  const near = side * (halfWidth + setback);
  const far = near + side * depth;
  return [
    [from, near],
    [to, near],
    [to, far],
    [from, far]
  ].map(([along, offset]) => {
    const { x, z } = path.at(along, offset);
    return [x, z];
  });
}

// The buildings from the map that carry the name of a landmark, which have no shops.
function findNamedBuildings(index, routes) {
  return new Set(
    routes.flatMap((route) =>
      (route.landmarks ?? [])
        .filter(({ signWidth }) => signWidth)
        .map(({ side, along }) => findBehindWall(index, route, side, along, SEEN_DEPTH))
        .map((frontage) => frontage?.building)
    )
  );
}

// Gives the buildings from the map that stand beside a route shops or homes, by its character.
function markMappedBuildings(buildings, index, routes, random) {
  const characters = new Map();
  for (const route of routes) {
    for (const { side, from, to } of route.walls) {
      for (let along = from; along < to; along += STEP) {
        const frontage = findBehindWall(index, route, side, along, SHOP_DEPTH);
        if (!frontage || characters.has(frontage.building)) continue;
        characters.set(frontage.building, getCharacter(route, side, along));
      }
    }
  }
  const named = findNamedBuildings(index, routes);
  return buildings.map((building) => {
    const isShopping = random() < (characters.get(building)?.shopShare ?? 0);
    const hasShops = isShopping && !named.has(building);
    return { ...building, hasShops, isResidential: !hasShops };
  });
}

// Fills one side of a stretch of route with buildings wherever none is seen from the road.
function fillWall(route, { side, from, to }, { index, canStand, add, random }) {
  const isSeen = (along) => findBehindWall(index, route, side, along, SEEN_DEPTH);
  let along = from + ROOM_BESIDE_ROAD;
  while (along + LEAST_PLOT_WIDTH < to) {
    const { plot, shopShare } = getCharacter(route, side, along);
    if (!plot || isSeen(along)) {
      along += STEP;
      continue;
    }
    const wanted = Math.min(pickBetween(plot.width, random), to - along);
    let free = STEP;
    while (free < wanted && !isSeen(along + free)) free += STEP;
    const hasShops = random() < shopShare;
    const setback = hasShops ? SHOP_SETBACK : pickBetween(plot.setback, random);
    const levels = Math.round(pickBetween(plot.levels, random));
    // Something smaller often fits beside a corner or in front of an old house.
    const sizes = [
      [Math.min(free, wanted), plot.depth],
      [LEAST_PLOT_WIDTH, plot.depth],
      [LEAST_PLOT_WIDTH, plot.depth / 2]
    ].filter(([width]) => width >= LEAST_PLOT_WIDTH && width <= free);
    const fitting = sizes
      .map(([width, depth]) => ({ from: along, to: along + width, setback, depth }))
      .find((size) => canStand(createPlot(route, side, size)));
    if (!fitting) {
      along += STEP;
      continue;
    }
    const outline = createPlot(route, side, fitting);
    add({ outline, levels, hasShops, isResidential: !hasShops });
    along = fitting.to + plot.gap + 0.05;
  }
}

// Houses across the end of a route that is closed there, so that it does not lead into nothing.
function fillEnds({ path, halfWidth, caps }, { canStand, add }) {
  for (const along of new Set(caps.map((cap) => cap.along))) {
    const outwards = along === 0 ? -1 : 1;
    const width = (halfWidth * 2) / (END_PLOT.sides / 2);
    for (let i = 0; i < END_PLOT.sides; i++) {
      const left = (i - END_PLOT.sides / 2) * width;
      const near = along + outwards * END_PLOT.setback;
      const far = near + outwards * END_PLOT.depth;
      const outline = [
        [near, left],
        [near, left + width],
        [far, left + width],
        [far, left]
      ].map(([distance, offset]) => {
        const { x, z } = path.at(distance, offset);
        return [x, z];
      });
      if (canStand(outline))
        add({ outline, levels: 3, hasShops: false, isResidential: true });
    }
  }
}

function plan(map) {
  const random = createRandom(SEED);
  const isRoadNear = createRoadCheck(map);
  const index = createOutlineIndex();
  getMainRoadBuildings(map).forEach(index.add);
  const mapped = map.routeBuildings.filter(({ outline }) =>
    isOffRoads(outline, isRoadNear)
  );
  mapped.forEach(index.add);
  const { routes } = map.network;
  const buildings = markMappedBuildings(mapped, index, routes, random);

  // Nothing else is built on the grounds of a landmark.
  for (const route of routes) {
    traceGrounds(route).forEach((outline) => index.add({ outline }));
  }

  const tools = {
    index,
    random,
    canStand(outline) {
      const [x, z] = outline[0];
      const others = index.near(x, z, NEARBY).map((other) => other.outline);
      if (overlaps(outline, others, PLOT_SAMPLES)) return false;
      return isOffRoads(outline, (wallX, wallZ) =>
        isRoadNear(wallX, wallZ, ROOM_BESIDE_ROAD)
      );
    },
    add(building) {
      index.add(building);
      buildings.push(building);
    }
  };
  for (const route of routes) {
    route.walls.forEach((wall) => fillWall(route, wall, tools));
    fillEnds(route, tools);
  }
  return planBuildings(buildings).map((building, i) => ({
    ...building,
    hasShops: buildings[i].hasShops
  }));
}

const plansByMap = new WeakMap();

// All buildings beside the routes of a map: those of OpenStreetMap, and others in the gaps between
// them. Each is a plan from street/buildings.js that also says whether it `hasShops`.
export function planRouteBuildings(map) {
  if (!plansByMap.has(map)) plansByMap.set(map, plan(map));
  return plansByMap.get(map);
}
