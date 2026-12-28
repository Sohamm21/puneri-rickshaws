import { STREET } from '../../../shared/config.js';
import { ORDINARY_SHOPS } from '../../../shared/street/ordinaryShops.js';
import { invertRanges, signedOffset } from '../../../shared/street/streetLayout.js';
import { clamp } from '../../../shared/math.js';
import { isNearLane } from '../../../shared/street/lanes.js';
import { createRandom } from '../../../shared/random.js';
import { hitWall, samplePlot } from '../../../shared/street/outlines.js';

export const SEARCH_START = 9;
const MAX_FRONTAGE_OFFSET = 24;
const INFILL_OFFSET = 12.5;
const INFILL_DEPTH = 10;
const MIN_INFILL_WIDTH = 7;
const MAX_INFILL_WIDTH = 15;
const ORDINARY_SHOP_SEED = 1950;
const FAMOUS_SHOP_WIDTH = 8;
const ORDINARY_SHOP_WIDTH = 5.6;
export const MIN_FACING = 0.75;
// How many shops in a row have to sell different things.
const DIFFERENT_NEIGHBOURS = 4;

// The first building wall seen when looking sideways from the road, between two distances from its middle.
export function findFrontage(
  buildings,
  road,
  side,
  distance,
  { searchStart = SEARCH_START, searchEnd = MAX_FRONTAGE_OFFSET } = {}
) {
  const start = road.at(distance, signedOffset(side, searchStart));
  const ahead = road.at(distance, signedOffset(side, searchStart + 1));
  const dx = ahead.x - start.x;
  const dz = ahead.z - start.z;

  let nearest = null;
  for (const building of buildings) {
    const { outline } = building;
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const hit = hitWall(start.x, start.z, dx, dz, a, b);
      if (hit && (!nearest || hit.along < nearest.along)) nearest = { ...hit, building };
    });
  }
  if (!nearest || searchStart + nearest.along > searchEnd) return null;
  return { ...nearest, towardsRoadX: -dx, towardsRoadZ: -dz };
}

function splitEvenly({ from, to }) {
  const count = Math.max(1, Math.round((to - from) / MAX_INFILL_WIDTH));
  const width = (to - from) / count;
  return Array.from({ length: count }, (_, i) => ({
    from: from + i * width,
    to: from + (i + 1) * width
  }));
}

// OpenStreetMap is missing some buildings. Fills those gaps, except along campus walls.
export function createInfillBuildings({
  buildings,
  road,
  layout,
  lanes,
  places,
  network
}) {
  const infill = [];
  const from = road.drawnFrom;
  const to = road.drawnTo;
  for (const side of ['west', 'east']) {
    const covered = [];
    for (let distance = from; distance < to; distance++) {
      if (findFrontage(buildings, road, side, distance)) {
        covered.push({ from: distance - 1, to: distance + 1 });
      }
    }
    const campuses = places.campuses.filter((campus) => campus.side === side);
    const taken = [...covered, ...layout.openings[side], ...campuses].sort(
      (a, b) => a.from - b.from
    );
    const plots = invertRanges(taken, from, to)
      .filter((plot) => plot.to - plot.from >= MIN_INFILL_WIDTH)
      .flatMap(splitEvenly);
    for (const plot of plots) {
      const corners = [
        [plot.from, INFILL_OFFSET],
        [plot.to, INFILL_OFFSET],
        [plot.to, INFILL_OFFSET + INFILL_DEPTH],
        [plot.from, INFILL_OFFSET + INFILL_DEPTH]
      ];
      infill.push({
        levels: null,
        outline: corners.map(([distance, offset]) => {
          const { x, z } = road.at(distance, signedOffset(side, offset));
          return [x, z];
        })
      });
    }
  }
  // Slanted lanes can cut across a plot behind the footpath.
  return infill.filter(({ outline }) =>
    samplePlot(outline).every(
      ([x, z]) => !isNearLane(lanes, x, z, 1) && !network.isNearRoute(x, z, 0.5)
    )
  );
}

// Fixes a shopfront to the wall that was found, facing the road.
export function placeOnWall(
  { a, b, position, building, towardsRoadX, towardsRoadZ },
  width
) {
  const wallLength = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const margin = Math.min(0.5, width / 2 / wallLength);
  const spot = clamp(position, margin, 1 - margin);
  let normalX = (b[1] - a[1]) / wallLength;
  let normalZ = -(b[0] - a[0]) / wallLength;
  let facing = normalX * towardsRoadX + normalZ * towardsRoadZ;
  if (facing < 0) {
    normalX = -normalX;
    normalZ = -normalZ;
    facing = -facing;
  }
  return {
    x: a[0] + (b[0] - a[0]) * spot,
    z: a[1] + (b[1] - a[1]) * spot,
    yaw: Math.atan2(normalX, normalZ),
    width,
    wallLength,
    wallMiddle: { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 },
    building,
    wallTop: building.top,
    facing,
    isBoard: false
  };
}

// The famous places. Those set far back, or without a wide wall
// facing the road, get a board beside the footpath instead.
export function placeFamousShops(buildings, { road, places }) {
  return places.shops.map((place) => {
    const shop = { ...place, isFamous: true };
    const frontage = findFrontage(buildings, road, shop.side, shop.distance);
    const shopfront = frontage && placeOnWall(frontage, FAMOUS_SHOP_WIDTH);
    if (shopfront?.wallLength >= FAMOUS_SHOP_WIDTH && shopfront.facing >= MIN_FACING) {
      return { ...shop, ...shopfront };
    }

    const offset = signedOffset(shop.side, STREET.boundaryOffset + 1);
    const { x, z } = road.at(shop.distance, offset);
    const { x: roadX, z: roadZ } = road.at(shop.distance);
    return {
      ...shop,
      x,
      z,
      yaw: Math.atan2(roadX - x, roadZ - z),
      width: ORDINARY_SHOP_WIDTH,
      isBoard: true
    };
  });
}

// Fills every other wall along the road with shops, side by side.
export function placeOrdinaryShops(buildings, { road, layout, places }, famousShops) {
  const random = createRandom(ORDINARY_SHOP_SEED);
  const shops = [...famousShops];

  function hasRoom({ x, z, width }) {
    return shops.every(
      (shop) => Math.hypot(shop.x - x, shop.z - z) >= (shop.width + width) / 2 + 0.2
    );
  }

  for (const side of ['west', 'east']) {
    const blocked = [
      ...layout.openings[side],
      ...places.campuses.filter((campus) => campus.side === side)
    ].sort((a, b) => a.from - b.from);
    for (const { from, to } of invertRanges(blocked, road.drawnFrom, road.drawnTo)) {
      for (let distance = from; distance < to; distance++) {
        const frontage = findFrontage(buildings, road, side, distance);
        if (!frontage) continue;
        const place = placeOnWall(frontage, ORDINARY_SHOP_WIDTH);
        const fits = place.wallLength >= ORDINARY_SHOP_WIDTH && place.facing > MIN_FACING;
        if (!fits || !hasRoom(place)) continue;
        const recent = shops.slice(-DIFFERENT_NEIGHBOURS).map(({ name }) => name);
        const choices = ORDINARY_SHOPS.filter(({ name }) => !recent.includes(name));
        const sign = choices[Math.floor(random() * choices.length)];
        shops.push({ ...sign, ...place, side, distance });
      }
    }
  }
  return shops.slice(famousShops.length);
}
