import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { box, createDetailedInstances, loft, mergeColoured } from '../../geometry.js';
import { hangGarments, mergeCloth, mergeGarments, stackGarments } from './garments.js';
import { pole } from './pole.js';
import { createVariants } from './variants.js';

const CANOPY_COLOURS = [0x2f62a0, 0xa83a48, 0x3f7a52, 0xc9a45c];
const CANOPY = {
  y: 2.35,
  halfWidth: 0.9,
  halfLength: 1.3,
  slope: 0.14,
  sag: 0.09,
  flap: 0.2
};
const CANOPY_DETAIL = { near: { across: 6, along: 10 }, far: { across: 1, along: 2 } };
// Stalls stand close together, so they turn simple sooner than most things.
const DETAIL_DISTANCE = 15;
const POST_X = 0.6;
const RAIL = { x: -POST_X, y: 2.12 };
const TABLE_TOP = 0.7;
const GARMENTS_ON_RAIL = 5;
const PILES_ALONG = 4;

// Evenly spaced positions from -length / 2 to length / 2.
function spaceOut(count, length) {
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * length);
}

// Cloth roof that sags between the poles, with a loose flap along the front.
function createCanopy(colour, detailName) {
  const { across, along } = CANOPY_DETAIL[detailName];
  const { halfWidth, halfLength, slope, sag, flap } = CANOPY;
  const heightAt = (x, z) => {
    const middle = (1 - (x / halfWidth) ** 2) * (1 - (z / halfLength) ** 2);
    return CANOPY.y + x * slope - sag * middle;
  };
  const steps = (count, size) =>
    Array.from({ length: count + 1 }, (_, i) => lerp(-size, size, i / count));
  const roof = loft(
    steps(along, halfLength).map((z) =>
      steps(across, halfWidth).map((x) => [x, heightAt(x, z), z])
    )
  );
  const top = steps(along * 2, halfLength).map((z) => [
    halfWidth,
    heightAt(halfWidth, z),
    z
  ]);
  const hem = top.map(([x, y, z], i) => [x + (i % 2) * 0.05, y - flap, z]);
  return mergeCloth({ canopy: colour }, [{ canopy: [roof, loft([top, hem])] }]);
}

// Bamboo frame and table.
function createFrame() {
  const posts = [-1, 1].flatMap((x) =>
    [-1, 1].map((z) => {
      const top = CANOPY.y + x * POST_X * CANOPY.slope;
      return pole([x * POST_X, 0, z * 1.05], [x * POST_X, top, z * 1.05], 0.025);
    })
  );
  const rail = pole([RAIL.x, RAIL.y, -1.15], [RAIL.x, RAIL.y, 1.15], 0.014);
  const table = box(1, TABLE_TOP, 2, 0.05, TABLE_TOP / 2, 0);
  return mergeColoured({ wood: 0x6a5138 }, [{ wood: [...posts, rail, table] }]);
}

// Clothes on the rail behind the table, and two rows of folded ones on it.
function createStock(seed, detailName) {
  const random = createRandom(seed);
  const hanging = spaceOut(GARMENTS_ON_RAIL, 2.15).map((z) => ({
    x: RAIL.x,
    y: RAIL.y - 0.07,
    z,
    yaw: Math.PI / 2
  }));
  const piles = [-0.17, 0.27].flatMap((x) =>
    spaceOut(PILES_ALONG, 1.9).map((z) => ({ x, y: TABLE_TOP, z }))
  );
  return mergeGarments([
    ...hangGarments(hanging, random, detailName),
    ...stackGarments(piles, random, detailName)
  ]);
}

// One stall as a frame that gets dirty and cloth that does not.
function createStall(colour, detailName) {
  const stall = new THREE.Group();
  stall.add(
    ...createFrame().children,
    ...createCanopy(colour, detailName).children,
    // The canopy colour doubles as the seed, so each kind of stall sells its own clothes.
    ...createStock(colour, detailName).children
  );
  return stall;
}

// Clothes stalls along the footpath, all facing the road.
export function createStalls(stalls) {
  const placements = stalls.map((stall) => ({
    ...stall,
    y: STREET.footpathHeight,
    yaw: stall.side === 'east' ? stall.yaw + Math.PI : stall.yaw
  }));
  const group = new THREE.Group();
  group.add(
    ...createVariants(CANOPY_COLOURS, placements, (colour, sameColour) =>
      createDetailedInstances(
        { near: createStall(colour, 'near'), far: createStall(colour, 'far') },
        sameColour,
        { detailDistance: DETAIL_DISTANCE }
      )
    )
  );
  return group;
}
