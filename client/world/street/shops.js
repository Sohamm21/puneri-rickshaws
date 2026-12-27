import * as THREE from 'three';
import { UPSTAIRS_BOARDS } from '../../../shared/map/fcRoadPlaces.js';
import { createRandom } from '../../../shared/random.js';
import { box, groupByArea, mergeParts } from '../../geometry.js';
import { glowAtNight } from '../nightfall.js';
import { hangGarments, mergeGarments } from './garments.js';
import { SIGN_ASPECT } from './signs.js';

const SEED = 77;
const SIGN_BOTTOM = 2.75;
// Thick enough to stand clear of the air conditioners on the wall behind.
const SIGN_THICKNESS = 0.42;
const PROJECTING = { width: 3.6, reach: 2.1, y: 5.5 };
const UPSTAIRS_WIDTH = 3.8;
const UPSTAIRS_Y = 5.6;
const UPSTAIRS_CHANCE = 0.45;
const MIN_UPSTAIRS_WALL_TOP = 6.9;
const CLOTHES_SPACING = 0.5;
const AWNINGS = ['awningBlue', 'awningGreen', 'awningCream', null];

function getSignY(width) {
  return SIGN_BOTTOM + width / SIGN_ASPECT / 2;
}

function createSignBox(width, y) {
  const height = width / SIGN_ASPECT;
  return box(width + 0.12, height + 0.12, SIGN_THICKNESS, 0, y, SIGN_THICKNESS / 2);
}

function turnPart(part, { x, z, yaw }) {
  for (const geometry of Object.values(part).flat()) {
    geometry.rotateY(yaw).translate(x, 0, z);
  }
  return part;
}

// Kurtas and shirts hung outside, leaving the middle open as the doorway.
function createHangingClothes(shop) {
  const count = Math.floor(shop.width / CLOTHES_SPACING);
  const places = Array.from({ length: count }, (_, i) => i - (count - 1) / 2)
    .filter((step) => Math.abs(step) >= 2)
    .map((step) => ({ x: (step * shop.width) / count, y: 2.4, z: 0.3 }));
  const random = createRandom(Math.floor(shop.distance));
  return hangGarments(places, random, 'far').map((garment) => turnPart(garment, shop));
}

// Built facing +z around the origin, then turned to face the road.
function createShopfront(shop, index) {
  const { width } = shop;
  const front = {
    frame: [
      createSignBox(width, getSignY(width)),
      box(width, 0.18, 0.4, 0, 0.09, 0.2),
      ...[-1, 1].map((side) => box(0.14, 2.7, 0.2, (side * width) / 2, 1.4, 0.1))
    ],
    interior: [box(width, 2.6, 0.06, 0, 1.4, 0.05)],
    light: [box(width - 0.8, 0.07, 0.05, 0, 2.58, 0.1)]
  };
  const awning = AWNINGS[index % AWNINGS.length];
  if (awning) {
    front[awning] = [
      new THREE.BoxGeometry(width, 0.05, 1.5).rotateX(0.3).translate(0, 2.5, 0.8)
    ];
  }
  return turnPart(front, shop);
}

function createBoard(shop) {
  const { width } = shop;
  const posts = [-1, 1].map((side) =>
    box(0.12, 3, 0.12, side * (width / 2 - 0.3), 1.5, 0)
  );
  return turnPart({ frame: [createSignBox(width, getSignY(width)), ...posts] }, shop);
}

function placeSign(shop, sign, width, y) {
  const forward = SIGN_THICKNESS + 0.01;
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

// Boards sticking out from the wall, so drivers can read the famous names from down the road.
function createProjectingFrame(shop) {
  const height = PROJECTING.width / SIGN_ASPECT;
  const { reach, y, width } = PROJECTING;
  return turnPart(
    {
      frame: [
        box(0.1, height + 0.1, width + 0.1, 0, y, reach),
        ...[-1, 1].map((side) =>
          box(0.06, 0.06, reach, 0, y + (side * height) / 2, reach / 2)
        )
      ]
    },
    shop
  );
}

function placeProjectingSign(shop) {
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
function chooseUpstairsBoards(shops) {
  const random = createRandom(SEED);
  return shops
    .filter(
      ({ isFamous, wallTop }) =>
        !isFamous && wallTop > MIN_UPSTAIRS_WALL_TOP && random() < UPSTAIRS_CHANCE
    )
    .map((shop) => ({
      shop,
      sign: UPSTAIRS_BOARDS[Math.floor(random() * UPSTAIRS_BOARDS.length)]
    }));
}

function createMaterials() {
  const surface = (color, options) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
  return {
    frame: surface(0x3d3a37),
    interior: glowAtNight(surface(0x4d3d2c, { emissive: 0x2e2110 }), 7),
    light: glowAtNight(surface(0xffffff, { emissive: 0xffe2a8 }), 2.5),
    awningBlue: surface(0x35618c),
    awningGreen: surface(0x3c6a4a),
    awningCream: surface(0xc9b78e)
  };
}

// Returns the shopfronts and the list of signs to paint on them.
export function createShops(shops) {
  const materials = createMaterials();
  const upstairs = chooseUpstairsBoards(shops);
  const group = new THREE.Group();
  for (const nearby of groupByArea(shops)) {
    const parts = nearby.map((shop) =>
      shop.isBoard ? createBoard(shop) : createShopfront(shop, Math.floor(shop.distance))
    );
    group.add(mergeParts(materials, parts));
    const clothes = nearby
      .filter(({ hangsClothes }) => hangsClothes)
      .flatMap(createHangingClothes);
    if (clothes.length > 0) group.add(mergeGarments(clothes));
  }
  const backs = upstairs.map(({ shop }) =>
    turnPart({ frame: [createSignBox(UPSTAIRS_WIDTH, UPSTAIRS_Y)] }, shop)
  );
  group.add(mergeParts(materials, backs));

  const projecting = shops.filter(({ isFamous, isBoard }) => isFamous && !isBoard);
  group.add(mergeParts(materials, projecting.map(createProjectingFrame)));

  const signs = [
    ...projecting.map(placeProjectingSign),
    ...shops.map((shop) => placeSign(shop, shop, shop.width, getSignY(shop.width))),
    ...upstairs.map(({ shop, sign }) => placeSign(shop, sign, UPSTAIRS_WIDTH, UPSTAIRS_Y))
  ];
  return { group, signs };
}
