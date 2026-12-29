import * as THREE from 'three';
import { groupByArea, mergeColoured } from '../../geometry.js';
import { createNearbyOnly } from './nearbyOnly.js';

// Metres from which washing, plants and cables are drawn, and the length of street in one mesh.
const RANGE = 45;
const AREA_SIZE = 60;

const COLOURS = {
  washWhite: 0xd9d6cc,
  washRed: 0x9c2f2b,
  washBlue: 0x34558a,
  washYellow: 0xc99a35,
  washGreen: 0x3f7a5a,
  leaves: 0x3f6b2c,
  pots: 0x9a5233,
  dishes: 0xa9adae,
  pipes: 0x8b877d,
  cables: 0x1c1c1e
};
const WASHING = ['washWhite', 'washRed', 'washBlue', 'washYellow', 'washGreen'];
const CHANCE = { washing: 0.22, plants: 0.4, dish: 0.35, pipe: 0.7, cable: 0.6 };
const CABLE_STEPS = 4;
const BOARD_ROOM = 2.9;
const LEAVES = 6;

// A line with clothes, `width` metres long and `out` from the wall. Trousers, sheets and shirts
// differ in size.
function addWashing(details, put, { along, y, out, width }, random) {
  details.cables.push(put(new THREE.PlaneGeometry(width, 0.02), along, y, out));
  let from = -width / 2 + 0.1;
  while (from < width / 2 - 0.4) {
    const size = 0.3 + random() * 0.45;
    const drop = 0.45 + random() * 0.5;
    const name = WASHING[Math.floor(random() * WASHING.length)];
    const cloth = new THREE.PlaneGeometry(size, drop).rotateX(-0.06);
    details[name].push(put(cloth, along + from + size / 2, y - drop / 2, out));
    from += size + 0.06 + random() * 0.25;
  }
}

// A tuft of `LEAVES` pointed leaves that grow out of one spot, `size` metres long.
function createTuft(size, random) {
  const corners = [];
  for (let leaf = 0; leaf < LEAVES; leaf++) {
    const angle = (leaf / LEAVES) * Math.PI * 2 + random();
    const [outX, outZ] = [Math.cos(angle), Math.sin(angle)];
    const lean = size * (0.35 + random() * 0.6);
    const width = size * 0.28;
    corners.push(-outZ * width, size * 0.45, outX * width);
    corners.push(outZ * width, size * 0.3, -outX * width);
    corners.push(outX * lean, size * (0.8 + random() * 0.6), outZ * lean);
    corners.push(outZ * width, size * 0.3, -outX * width);
    corners.push(-outZ * width, size * 0.45, outX * width);
    corners.push(0, 0, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// A row of flower pots.
function addPlants(details, { put, place }, { along, y, out }, random) {
  const count = 1 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const size = 0.28 + random() * 0.25;
    const spot = along - 0.75 + i * 0.5 + random() * 0.15;
    details.pots.push(place(0.2, 0.18, 0.2, spot, y + 0.09, out));
    details.leaves.push(put(createTuft(size, random), spot, y + 0.16, out));
  }
}

// A cable that somebody let down from the roof and never fixed to the wall.
function addCable(details, put, along, top, bottom, random) {
  const cable = new THREE.PlaneGeometry(0.035, top - bottom, 1, CABLE_STEPS);
  const { position } = cable.attributes;
  const swing = (random() - 0.5) * 1.6;
  for (let i = 0; i < position.count; i++) {
    const down = 0.5 - position.getY(i) / (top - bottom);
    position.setX(i, position.getX(i) + Math.sin(down * Math.PI) * swing);
  }
  details.cables.push(put(cable, along, (top + bottom) / 2, 0.54));
}

// Everything that people have hung up, put down or screwed to one wall. `balconies` are the places
// of { along, floorY, width } where they can stand outside.
export function createLivedInDetails(placer, { balconies, bottom, top, random }) {
  const { length, put, place } = placer;
  const details = Object.fromEntries(Object.keys(COLOURS).map((name) => [name, []]));
  for (const { along, floorY, width } of balconies) {
    const roll = random();
    if (roll < CHANCE.washing) {
      const washing = { along, y: floorY + 2.05, out: 0.86, width: width - 0.2 };
      addWashing(details, put, washing, random);
    } else if (roll < CHANCE.washing + CHANCE.plants) {
      addPlants(details, placer, { along, y: floorY + 0.88, out: 0.9 }, random);
    }
  }
  if (random() < CHANCE.pipe && top > bottom) {
    const height = top - bottom;
    details.pipes.push(place(0.11, height, 0.11, 0.4, bottom + height / 2, 0.1));
  }
  // It ends above the boards of the shops, which would be crossed out by it.
  const cableEnd = bottom + BOARD_ROOM;
  if (random() < CHANCE.cable && top > cableEnd) {
    addCable(details, put, length * (0.2 + random() * 0.6), top, cableEnd, random);
  }
  if (random() < CHANCE.dish) {
    const along = length * (0.15 + random() * 0.7);
    const dish = new THREE.ConeGeometry(0.4, 0.13, 9, 1, true).rotateX(
      -Math.PI / 2 + 0.6
    );
    details.dishes.push(put(dish, along, top + 1.35, 0));
    details.pipes.push(place(0.05, 0.45, 0.05, along, top + 1.1, -0.08));
  }
  return details;
}

let material = null;

// The material of all these small things. They are too small for a shadow that one would miss.
function getMaterial() {
  if (material) return material;
  material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  material.userData.castsNoShadow = true;
  return material;
}

// Draws what createLivedInDetails returned, and only close to the camera. Each of the `walls` has an
// x, a z and `details`.
export function createLivedInView(walls) {
  const meshes = groupByArea(walls, AREA_SIZE)
    .map((nearby) => nearby.map(({ details }) => details))
    .filter((parts) =>
      parts.some((part) => Object.values(part).some((list) => list.length))
    )
    .map((parts) => {
      const [mesh] = mergeColoured(COLOURS, parts).children;
      mesh.material = getMaterial();
      return mesh;
    });
  return createNearbyOnly(meshes, RANGE);
}
