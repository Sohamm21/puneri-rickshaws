import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHOP_LIGHT } from '../../../shared/config.js';
import { createRandom } from '../../../shared/random.js';
import { box, groupByArea, mergeColoured } from '../../geometry.js';
import { lightFromDoor } from '../nightfall.js';
import { createBoardHalos } from './boardHalos.js';
import { createAwningArms, createAwningSheet } from './awnings.js';
import { hangGarments, mergeCloth, mergeGarments, stackGarments } from './garments.js';
import { createRoomMaterial } from './roomShader.js';
import {
  chooseUpstairsBoards,
  createProjectingFrame,
  createUpstairsFrame,
  placeProjectingSign,
  placeShopSign,
  placeUpstairsSign
} from './shopBoards.js';
import {
  createShopfront,
  createShopInside,
  FRONT_DEPTH,
  getFasciaColour,
  PILLAR,
  SHOP_COLOURS,
  STEP_HEIGHT
} from './shopfronts.js';
import { createShopSigns } from './shopSigns.js';
import { createShopGoods, GOODS_COLOURS } from './shopGoods.js';
import { planShop } from './shopPlan.js';
import { wallBox } from './wallBox.js';

// Small things at the door are only drawn from this close, in stretches this long.
const GOODS_DISTANCE = 55;
const GOODS_AREA = 25;
const DOOR_LIGHT = 0.45;
const CLOTHES_SPACING = 0.5;
const AWNING_COLOURS = {
  clothBlue: 0x44607c,
  clothGreen: 0x4b6b52,
  clothCream: 0xb5a684,
  clothMaroon: 0x7b3f3c,
  rustyTin: 0x857f76
};
const BENCH = { width: 1.5, height: 0.5, depth: 0.38 };

// Turns something built around the origin to where its shop is.
function turnPart(part, { x, z, yaw }) {
  for (const geometry of Object.values(part).flat()) {
    geometry.rotateY(yaw).translate(x, 0, z);
  }
  return part;
}

// Kurtas and shirts hung outside, leaving the middle open as the doorway, and piles on a bench.
function createHangingClothes(shop) {
  const random = createRandom(Math.floor(shop.distance));
  const count = Math.floor(shop.width / CLOTHES_SPACING);
  const places = Array.from({ length: count }, (_, i) => i - (count - 1) / 2)
    .filter((step) => Math.abs(step) >= 2)
    .map((step) => ({ x: (step * shop.width) / count, y: 2.4, z: 0.42 }));
  const piles = [-0.5, 0, 0.5].map((x) => ({
    x: getBenchX(shop) + x,
    y: STEP_HEIGHT + BENCH.height,
    z: FRONT_DEPTH - 0.2
  }));
  return [
    ...hangGarments(places, random, 'far'),
    ...stackGarments(piles, random, 'far')
  ].map((garment) => turnPart(garment, shop));
}

function getBenchX({ width, doorSide }) {
  return -doorSide * (width / 2 - 1.2);
}

function createBench(shop) {
  const { width, height, depth } = BENCH;
  const y = STEP_HEIGHT + height / 2;
  return { wood: [wallBox(width, height, depth, getBenchX(shop), y, FRONT_DEPTH - 0.2)] };
}

// A famous place without a wall beside the road gets a board on two posts.
function createBoard(shop) {
  const { width } = shop;
  const posts = [-1, 1].map((side) =>
    box(0.12, 3, 0.12, side * (width / 2 - 0.3), 1.5, 0)
  );
  const front = createShopfront(shop);
  return { frame: [...front.frame, ...posts] };
}

const isTrading = ({ isBoard, front }) => !isBoard && front !== 'closed';

// The light that falls out of an open shop, for shopLightMap.js.
function getGroundLight({ x, z, yaw, width, luck }) {
  const opening = width - PILLAR.width * 2;
  return {
    x,
    z,
    yaw,
    width: opening,
    power: opening * SHOP_LIGHT.shopPower,
    // The same bulbs and tubes as in roomShader.js.
    warmth: 1 - THREE.MathUtils.smoothstep(luck, 0.35, 0.75)
  };
}

function createGoods(shops) {
  const group = new THREE.Group();
  const fronts = shops.filter(({ isBoard }) => !isBoard);
  if (fronts.length === 0) return group;
  const clothing = fronts.filter((shop) => shop.hangsClothes && isTrading(shop));
  const parts = [
    ...fronts.map((shop) => turnPart(createShopGoods(shop), shop)),
    ...fronts.map((shop) => turnPart({ rust: createAwningArms(shop) }, shop)),
    ...clothing.map((shop) => turnPart(createBench(shop), shop))
  ];
  const goods = mergeColoured(GOODS_COLOURS, parts);
  // Someone dusts them every morning.
  for (const { material } of goods.children) material.userData.staysClean = true;
  group.add(goods);
  if (clothing.length > 0)
    group.add(mergeGarments(clothing.flatMap(createHangingClothes)));
  group.traverse(({ material }) => material && lightFromDoor(material, DOOR_LIGHT));
  return group;
}

// Goods that disappear when the camera is far away.
function createNearbyGoods(shops) {
  const { x, z } = shops[0];
  const goods = createGoods(shops);
  goods.position.set(-x, 0, -z);
  const detail = new THREE.LOD();
  detail.position.set(x, 0, z);
  detail.addLevel(new THREE.Group().add(goods), 0);
  detail.addLevel(new THREE.Group(), GOODS_DISTANCE, 0.1);
  return detail;
}

// The fronts, awnings and insides of the shops in one stretch of the street.
function createStretch(shops, upstairs, insideMaterial) {
  const group = new THREE.Group();
  const boardColours = Object.fromEntries(
    shops.map(({ colour }) => {
      const shade = getFasciaColour(colour);
      return [shade, shade];
    })
  );
  group.add(
    mergeColoured({ ...SHOP_COLOURS, ...boardColours }, [
      ...shops.map((shop) =>
        turnPart(shop.isBoard ? createBoard(shop) : createShopfront(shop), shop)
      ),
      ...shops
        .filter(hasProjectingBoard)
        .map((shop) => turnPart(createProjectingFrame(), shop)),
      ...upstairs.map(({ shop }) => turnPart(createUpstairsFrame(), shop))
    ])
  );
  const awnings = shops
    .filter(({ isBoard, awning }) => !isBoard && awning !== 'none')
    .map((shop) => turnPart(createAwningSheet(shop), shop));
  if (awnings.length > 0) group.add(mergeCloth(AWNING_COLOURS, awnings));
  const insides = shops
    .filter(({ isBoard }) => !isBoard)
    .flatMap((shop) => turnPart({ inside: [createShopInside(shop)] }, shop).inside);
  if (insides.length > 0) {
    group.add(new THREE.Mesh(mergeGeometries(insides), insideMaterial));
  }
  return group;
}

const hasProjectingBoard = ({ isFamous, isBoard }) => isFamous && !isBoard;

// Returns the shopfronts with their boards, and the signs of the famous ones for signs.js.
export function createShops(places) {
  const shops = places.map(planShop);
  const upstairs = chooseUpstairsBoards(shops);
  const insideMaterial = createRoomMaterial();
  const group = new THREE.Group();
  for (const nearby of groupByArea(shops)) {
    const above = upstairs.filter(({ shop }) => nearby.includes(shop));
    group.add(createStretch(nearby, above, insideMaterial));
  }
  group.add(...groupByArea(shops, GOODS_AREA).map(createNearbyGoods));

  const boards = [...shops.map(placeShopSign), ...upstairs.map(placeUpstairsSign)];
  group.add(createBoardHalos(boards));
  group.userData.groundLights = shops.filter(isTrading).map(getGroundLight);
  const ordinary = boards.filter(({ design }) => design);
  if (ordinary.length > 0) group.add(createShopSigns(ordinary));
  const signs = [
    ...shops.filter(hasProjectingBoard).map(placeProjectingSign),
    ...boards.filter(({ design }) => !design)
  ];
  return { group, signs };
}
