import { STREET } from '../../../shared/config.js';
import { CAMPUSES, ORDINARY_SHOPS, SHOPS } from '../../../shared/map/fcRoadPlaces.js';
import { invertRanges, signedOffset } from '../../../shared/map/streetLayout.js';
import { clamp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';

export const SEARCH_START = 9;
const MAX_FRONTAGE_OFFSET = 24;
const INFILL_OFFSET = 12.5;
const INFILL_DEPTH = 10;
const MIN_INFILL_WIDTH = 7;
const MAX_INFILL_WIDTH = 15;
const ORDINARY_SHOP_SEED = 1950;
const FAMOUS_SHOP_WIDTH = 8;
const ORDINARY_SHOP_WIDTH = 5.6;
const MIN_FACING = 0.75;

// Where a line from (x, z) in direction (dx, dz) crosses the wall from a to b, or null.
function hitWall(x, z, dx, dz, a, b) {
  const wallX = b[0] - a[0];
  const wallZ = b[1] - a[1];
  const cross = dx * wallZ - dz * wallX;
  if (Math.abs(cross) < 1e-6) return null;
  const along = ((a[0] - x) * wallZ - (a[1] - z) * wallX) / cross;
  const position = ((a[0] - x) * dz - (a[1] - z) * dx) / cross;
  if (along < 0 || position < 0 || position > 1) return null;
  return { along, position, a, b };
}

// The first building wall seen when looking sideways from the road.
export function findFrontage(buildings, road, side, distance) {
  const start = road.at(distance, signedOffset(side, SEARCH_START));
  const ahead = road.at(distance, signedOffset(side, SEARCH_START + 1));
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
  if (!nearest || SEARCH_START + nearest.along > MAX_FRONTAGE_OFFSET) return null;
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
export function createInfillBuildings(buildings, road, openings) {
  const infill = [];
  const from = -STREET.overrun;
  const to = road.length + STREET.overrun;
  for (const side of ['west', 'east']) {
    const covered = [];
    for (let distance = from; distance < to; distance++) {
      if (findFrontage(buildings, road, side, distance)) {
        covered.push({ from: distance - 1, to: distance + 1 });
      }
    }
    const campuses = CAMPUSES.filter((campus) => campus.side === side);
    const taken = [...covered, ...openings[side], ...campuses].sort(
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
  return infill;
}

// Fixes a shopfront to the wall that was found, facing the road.
function placeOnWall({ a, b, position, building, towardsRoadX, towardsRoadZ }, width) {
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
    wallTop: building.top,
    facing,
    isBoard: false
  };
}

// The famous places. Those set far back get a board beside the footpath instead.
export function placeFamousShops(buildings, road) {
  return SHOPS.map((place) => {
    const shop = { ...place, isFamous: true };
    const frontage = findFrontage(buildings, road, shop.side, shop.distance);
    if (frontage) return { ...shop, ...placeOnWall(frontage, FAMOUS_SHOP_WIDTH) };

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
export function placeOrdinaryShops(buildings, road, openings, famousShops) {
  const random = createRandom(ORDINARY_SHOP_SEED);
  const shops = [...famousShops];

  function hasRoom({ x, z, width }) {
    return shops.every(
      (shop) => Math.hypot(shop.x - x, shop.z - z) >= (shop.width + width) / 2 + 0.2
    );
  }

  for (const side of ['west', 'east']) {
    const blocked = [
      ...openings[side],
      ...CAMPUSES.filter((campus) => campus.side === side)
    ].sort((a, b) => a.from - b.from);
    for (const { from, to } of invertRanges(
      blocked,
      -STREET.overrun,
      road.length + STREET.overrun
    )) {
      for (let distance = from; distance < to; distance++) {
        const frontage = findFrontage(buildings, road, side, distance);
        if (!frontage) continue;
        const place = placeOnWall(frontage, ORDINARY_SHOP_WIDTH);
        const fits = place.wallLength >= ORDINARY_SHOP_WIDTH && place.facing > MIN_FACING;
        if (!fits || !hasRoom(place)) continue;
        const sign = ORDINARY_SHOPS[Math.floor(random() * ORDINARY_SHOPS.length)];
        shops.push({ ...sign, ...place, side, distance });
      }
    }
  }
  return shops.slice(famousShops.length);
}
