import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';
import { ORDINARY_SHOPS, SHOPS } from '../shared/map/fcRoadPlaces.js';
import { isNearLane } from '../shared/map/lanes.js';
import { planBuildings } from '../client/world/street/buildings.js';
import {
  createInfillBuildings,
  placeFamousShops,
  placeOrdinaryShops
} from '../client/world/street/frontages.js';
import { createAwningSheet } from '../client/world/street/awnings.js';
import { createShopfront, createShopInside } from '../client/world/street/shopfronts.js';
import { createShopGoods, GOODS_COLOURS } from '../client/world/street/shopGoods.js';
import { planShop } from '../client/world/street/shopPlan.js';
import { STOCKS } from '../client/world/street/shopPictures.js';
import { createShops } from '../client/world/street/shops.js';

// Awnings may hang over people's heads, but nothing lower may reach the edge of the footpath.
const LOW = 1.95;

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

describe('shops', () => {
  const map = loadFcRoad();
  const { road, lanes, layout } = map;
  const plans = planBuildings([
    ...map.buildings,
    ...createInfillBuildings(map.buildings, road, layout.openings, lanes)
  ]);
  const famous = placeFamousShops(plans, road);
  const ordinary = placeOrdinaryShops(plans, road, layout.openings, famous);
  const shops = [...famous.filter((shop) => !shop.hasOwnBuilding), ...ordinary];

  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('all have a picture of what they sell', () => {
    const places = [...SHOPS.filter((shop) => !shop.hasOwnBuilding), ...ORDINARY_SHOPS];
    for (const { stock } of places) expect(STOCKS).toContain(stock);
  });

  it('look the same every time, but not like each other', () => {
    const looks = ordinary.map(planShop);
    expect(ordinary.map(planShop)).toEqual(looks);
    for (const part of ['front', 'board', 'awning', 'pillars']) {
      expect(new Set(looks.map((look) => look[part])).size).toBeGreaterThan(2);
    }
  });

  it('are closed now and then, but never the famous ones', () => {
    const closed = ordinary.map(planShop).filter(({ front }) => front === 'closed');
    expect(closed.length).toBeGreaterThan(0);
    expect(closed.length).toBeLessThan(ordinary.length / 5);
    for (const shop of famous) expect(planShop(shop).front).not.toBe('closed');
  });

  it('show their own stock inside, or a shutter', () => {
    const place = { ...ordinary[0], stock: 'books', depth: 3, luck: 0.5 };
    const pictureOf = (front) =>
      createShopInside({ ...place, front }).attributes.room.getW(0);
    expect(pictureOf('open')).toBe(STOCKS.indexOf('books'));
    expect(pictureOf('closed')).toBe(STOCKS.indexOf('closed'));
  });

  it('sell something else than the shops next door', () => {
    const names = ordinary.map(({ name }) => name);
    names.slice(1).forEach((name, i) => expect(name).not.toBe(names[i]));
  });

  it('only use colours that are known', () => {
    for (const shop of shops.map(planShop)) {
      for (const name of Object.keys(createShopGoods(shop))) {
        expect(GOODS_COLOURS).toHaveProperty(name);
      }
    }
  });

  it('leave the road, the footpath and the lanes free', () => {
    const onStreet = shops.filter(
      ({ isBoard, distance }) =>
        !isBoard && distance > STREET.startDistance && distance < STREET.endDistance
    );
    for (const shop of onStreet.map(planShop)) {
      const parts = [
        createShopfront(shop),
        createAwningSheet(shop),
        createShopGoods(shop)
      ];
      for (const geometry of parts.flatMap((part) => Object.values(part).flat())) {
        const { position } = geometry.rotateY(shop.yaw).attributes;
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i) + shop.x;
          const z = position.getZ(i) + shop.z;
          const offset = Math.abs(road.nearest(x, z).offset);
          const isLow = position.getY(i) < LOW;
          expect(offset).toBeGreaterThan(isLow ? STREET.boundaryOffset : 7.5);
          if (isLow) expect(isNearLane(lanes, x, z, 0)).toBe(false);
        }
      }
    }
  });

  it('only draw the small things at the door from nearby', () => {
    const { group } = createShops(shops);
    const details = group.children.filter(({ isLOD }) => isLOD);
    expect(details.length).toBeGreaterThan(10);
    for (const { levels } of details) {
      expect(levels.at(-1).object.children).toHaveLength(0);
    }
  });
});
