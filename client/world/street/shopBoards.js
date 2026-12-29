import { UPSTAIRS_BOARDS } from '../../../shared/street/ordinaryShops.js';
import { createRandom } from '../../../shared/random.js';
import { box } from '../../geometry.js';
import { chooseBoardDesign } from './boardDesigns.js';
import { getBoardPlace, getSpotOffset } from './shopfronts.js';
import { SIGN_ASPECT } from './signs.js';
import { wallBox } from './wallBox.js';

const SEED = 77;
const PROJECTING = { width: 3.6, reach: 2.1, y: 5.5 };
const UPSTAIRS = { width: 3.8, y: 5.6, thickness: 0.42, chance: 0.45, minWallTop: 6.9 };

// The picture of a board, `forward` metres in front of the wall.
function placeSign(shop, sign, { width, y, forward }) {
  return {
    ...sign,
    isEnglishFirst: true,
    x: shop.x + Math.sin(shop.yaw) * forward,
    y,
    z: shop.z + Math.cos(shop.yaw) * forward,
    yaw: shop.yaw,
    width
  };
}

// The words over a shop's door.
export function placeShopSign(shop) {
  const { signWidth, y, thickness } = getBoardPlace(shop);
  const sign = { ...shop, spotOffset: getSpotOffset(shop) };
  return placeSign(shop, sign, { width: signWidth, y, forward: thickness + 0.012 });
}

// Boards sticking out from the wall, so drivers can read the famous names from down the road.
export function createProjectingFrame() {
  const height = PROJECTING.width / SIGN_ASPECT;
  const { reach, y, width } = PROJECTING;
  return {
    frame: [
      box(0.1, height + 0.1, width + 0.1, 0, y, reach),
      ...[-1, 1].map((side) =>
        box(0.06, 0.06, reach, 0, y + (side * height) / 2, reach / 2)
      )
    ]
  };
}

export function placeProjectingSign(shop) {
  // Drivers come from the south, so it faces them on both sides of the road.
  const yaw = shop.yaw + (shop.side === 'east' ? Math.PI / 2 : -Math.PI / 2);
  const { reach, y, width } = PROJECTING;
  return {
    ...shop,
    isEnglishFirst: true,
    x: shop.x + Math.sin(shop.yaw) * reach + Math.sin(yaw) * 0.07,
    y,
    z: shop.z + Math.cos(shop.yaw) * reach + Math.cos(yaw) * 0.07,
    yaw,
    width
  };
}

// Classes, clinics and tailors above the shops, but never invented ones above a real place.
export function chooseUpstairsBoards(shops) {
  const random = createRandom(SEED);
  return shops
    .filter(
      ({ isFamous, wallTop }) =>
        !isFamous && wallTop > UPSTAIRS.minWallTop && random() < UPSTAIRS.chance
    )
    .map((shop) => ({
      shop,
      sign: UPSTAIRS_BOARDS[Math.floor(random() * UPSTAIRS_BOARDS.length)]
    }));
}

export function createUpstairsFrame() {
  const { width, y, thickness } = UPSTAIRS;
  const height = width / SIGN_ASPECT;
  return {
    frame: [wallBox(width + 0.12, height + 0.12, thickness, 0, y, thickness / 2)]
  };
}

export function placeUpstairsSign({ shop, sign }) {
  const { width, y, thickness } = UPSTAIRS;
  const design = chooseBoardDesign(sign.name, 0);
  return placeSign(shop, { design }, { width, y, forward: thickness + 0.01 });
}
