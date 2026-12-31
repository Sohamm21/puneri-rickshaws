import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../../world/scans.js';
import { lightFromDoor } from '../../world/nightfall.js';
import { getRoomMaterials, mergeLit } from '../../world/street/litRooms/litSurface.js';
import { createNearbyOnly } from '../../world/street/nearbyOnly.js';
import { CAFE_LIGHT } from './goodluck/cafeLight.js';
import { createCafePeople } from './goodluck/cafePeople.js';
import { createCounterLamps, createFurniture, createShell } from './goodluck/cafeRoom.js';
import { createGroundFloor } from './goodluck/groundFloor.js';
import { createSign } from './goodluck/sign.js';
import { createTower } from './goodluck/tower.js';
import { createWing, LIT_WINDOW } from './goodluck/wing.js';

// Metres from which chairs, tables and people can be seen through the doors.
const LOOK_IN = 24;
const SIGN_LIGHT = 0.1;

// The old house above the sign.
const COLOURS = {
  plaster: 0xc9c0a8,
  trim: 0xb9b09a,
  wood: 0x57402f,
  slat: 0x493427,
  hole: 0x14100d,
  iron: 0x1d1c1c,
  tin: 0x7d8283,
  post: 0x3d2c21,
  pipe: 0x8b857a,
  tile: 0x8a4a33,
  ridge: 0x6d3a2a,
  board: 0x33261d,
  beam: 0x3b2a1f,
  sheet: 0x1d7f70
};

// The window of whoever lives above the cafe: a lamp behind a curtain in folds, and the bars of the window.
function createLitWindow() {
  const { x, y, z, width, height } = LIT_WINDOW;
  const curtain = new THREE.PlaneGeometry(width, height, 24, 3);
  const { position } = curtain.attributes;
  const glow = Array.from({ length: position.count }, (_, i) => {
    const [across, up] = [position.getX(i), position.getY(i)];
    const fold = 0.72 + 0.28 * Math.sin(across * 46 + Math.sin(across * 13) * 2);
    const lamp = 0.35 + 0.65 * Math.exp(-((across - 0.1) ** 2 + (up - 0.3) ** 2) * 2.2);
    return [0.95, 0.55, 0.24].map((channel) => channel * fold * lamp);
  });
  curtain.setAttribute('glow', new THREE.Float32BufferAttribute(glow.flat(), 3));
  return {
    curtain: [curtain.translate(x, y, z)],
    darkWood: [
      box(0.05, height, 0.04, x, y, z + 0.03),
      ...[-0.25, 0.3].map((up) => box(width, 0.04, 0.03, x, y + up, z + 0.03))
    ]
  };
}

// Cafe Goodluck on its corner: a round tower with a balustrade and a balcony beside a wing under clay tiles, a red sign
// box that runs round the bend, folded red doors and the lit room behind them. `place` is the middle of its front along
// FC Road. The proportions follow photos of the real house; the lettering is our own.
export function createGoodluck({ x, z, yaw }) {
  const upstairs = [createTower(), createWing()];
  const stucco = mergeColoured(
    COLOURS,
    upstairs.flatMap((part) => part.stucco)
  );
  for (const { material } of stucco.children) chooseScan(material, 'plaster');
  const fittings = mergeColoured(
    COLOURS,
    upstairs.flatMap((part) => part.fittings)
  );

  // The lit sign and the lamps below it throw some light on the house above.
  for (const { material } of [...stucco.children, ...fittings.children]) {
    lightFromDoor(material, SIGN_LIGHT);
  }

  const materials = getRoomMaterials();
  const cafe = mergeLit(
    materials.shell,
    [
      createSign(),
      ...createGroundFloor(),
      createShell(),
      createCounterLamps(),
      createLitWindow()
    ],
    CAFE_LIGHT
  );
  const inside = mergeLit(
    materials.inside,
    [...createFurniture(), createCafePeople()],
    CAFE_LIGHT
  );

  const building = new THREE.Group();
  building.add(stucco, fittings, cafe, createNearbyOnly([inside], LOOK_IN));
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}
