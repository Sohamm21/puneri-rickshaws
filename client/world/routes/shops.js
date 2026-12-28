import { ORDINARY_SHOPS, SHOWROOMS } from '../../../shared/street/ordinaryShops.js';
import { createRandom } from '../../../shared/random.js';
import { MIN_FACING, placeOnWall } from '../street/frontages.js';
import { FRONT_DEPTH } from '../street/shopfronts.js';
import { getCharacter } from './characters.js';
import { createOutlineIndex } from './outlineIndex.js';
import { findBehindWall } from './plots.js';
import { createRoadCheck } from './roadCheck.js';

const SEED = 1960;
const SHOP_DEPTH = 13;
const LEAST_SHOWROOM = 7;
const DIFFERENT_NEIGHBOURS = 5;
// Shops look different by their distance, so those of two routes must not have the same ones.
const DISTANCE_APART = 3000;

// Fills the walls of every building with shops, side by side, wherever they face their route. Each
// shop also has its `route`, `wallSide` and `along`, its middle in metres along the route.
export function placeRouteShops(map, plans) {
  const random = createRandom(SEED);
  const isRoadNear = createRoadCheck(map);
  const index = createOutlineIndex();
  plans.forEach(index.add);
  const shops = [];

  function canStand({ x, z, yaw, width, wallLength, facing }) {
    if (wallLength < width || facing < MIN_FACING) return false;
    const isFree = shops.every(
      (shop) => Math.hypot(shop.x - x, shop.z - z) >= (shop.width + width) / 2 + 0.2
    );
    const reach = FRONT_DEPTH + 0.2;
    return isFree && !isRoadNear(x + Math.sin(yaw) * reach, z + Math.cos(yaw) * reach, 0);
  }

  function chooseSign(width) {
    const recent = shops.slice(-DIFFERENT_NEIGHBOURS).map(({ name }) => name);
    const signs = width > LEAST_SHOWROOM ? SHOWROOMS : ORDINARY_SHOPS;
    const choices = signs.filter(({ name }) => !recent.includes(name));
    return choices[Math.floor(random() * choices.length)];
  }

  map.network.routes.forEach((route, i) => {
    for (const { side, from, to } of route.walls) {
      let widths = null;
      for (let along = from; along < to; along++) {
        const { shopShare, shopWidths } = getCharacter(route, side, along);
        if (shopShare === 0) continue;
        const frontage = findBehindWall(index, route, side, along, SHOP_DEPTH);
        if (!frontage?.building.hasShops) continue;
        // The widest one that fits, but not always.
        widths ??= random() < 0.5 ? shopWidths : [...shopWidths].reverse();
        const place = widths
          .map((width) => placeOnWall(frontage, width))
          .find((candidate) => canStand(candidate));
        if (!place) continue;
        shops.push({
          ...chooseSign(place.width),
          ...place,
          side: side === 1 ? 'east' : 'west',
          distance: i * DISTANCE_APART + along,
          route,
          wallSide: side,
          along: route.path.nearest(place.x, place.z).distance
        });
        widths = null;
      }
    }
  });
  return shops;
}
