import * as THREE from 'three';
import { getTarHeight } from '../../../shared/map/roadSurface.js';
import { createRandom } from '../../../shared/random.js';
import { groupByArea, loft, mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { HEIGHTS } from './surfaces.js';

const CORNERS = 22;
// Just above the painted lines, so that those stop at the edge of a hole as well.
const RIM_LIFT = 0.018;
const STONES = 9;
const DUST_REACH = 1.7;
// From the broken edge to the bottom: share of the size, share of the depth, and colour.
const RINGS = [
  { size: 1, depth: 0, colour: 0x191817 },
  { size: 0.93, depth: 0.55, colour: 0x24211e },
  { size: 0.74, depth: 0.95, colour: 0x4b4238 },
  { size: 0.4, depth: 1, colour: 0x5b5043 },
  { size: 0.01, depth: 0.9, colour: 0x64584a }
];

// Points round a ragged edge, `size` times as far out as the edge itself, as
// { along, across } in metres. The last one is the first again, to close the ring.
function getOutline({ shape, halfWidth, halfLength }, size) {
  const turn = shape * Math.PI * 2;
  return Array.from({ length: CORNERS + 1 }, (_, i) => {
    const angle = ((i % CORNERS) / CORNERS) * Math.PI * 2;
    const reach =
      size *
      (0.9 +
        0.1 * Math.sin(angle * 2 + turn) +
        0.07 * Math.sin(angle * 3 + turn * 5) +
        0.06 * Math.sin(angle * 7 + turn * 3));
    return {
      along: Math.cos(angle) * reach * halfLength,
      across: Math.sin(angle) * reach * halfWidth
    };
  });
}

// Joins rings of { size, drop, colour, opacity } into one surface that follows the road.
function createRings(road, pothole, rings) {
  const geometry = loft(
    rings.map(({ size, drop }) =>
      getOutline(pothole, size).map(({ along, across }) => {
        const offset = pothole.offset + across;
        const { x, z } = road.at(pothole.distance + along, offset);
        return [x, HEIGHTS.road + getTarHeight(offset) + RIM_LIFT - drop, z];
      })
    )
  );
  const colours = rings.flatMap(({ colour, opacity }) => {
    const { r, g, b } = new THREE.Color(colour);
    return Array.from({ length: CORNERS + 1 }, () => [r, g, b, opacity]).flat();
  });
  return geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
}

function createBowl(road, pothole) {
  return createRings(
    road,
    pothole,
    RINGS.map(({ size, depth, colour }) => ({
      size,
      drop: depth * (pothole.depth + RIM_LIFT),
      colour,
      opacity: 1
    }))
  );
}

function createLid(road, pothole) {
  return createRings(road, pothole, [
    { size: 1, drop: 0, colour: 0, opacity: 1 },
    { size: 0.01, drop: 0, colour: 0, opacity: 1 }
  ]);
}

// Grit that wheels have thrown out of the hole, thinning out over the tar around it.
function createDust(road, pothole) {
  return createRings(road, pothole, [
    { size: DUST_REACH, drop: 0, colour: 0x83786a, opacity: 0 },
    { size: 1.12, drop: 0, colour: 0x83786a, opacity: 0.4 },
    { size: 1, drop: 0, colour: 0x3a3632, opacity: 0.75 }
  ]);
}

function createStones(road, pothole, random) {
  return Array.from({ length: STONES }, () => {
    const outline = getOutline(pothole, 1.05 + random() * 0.6);
    const { along, across } = outline[Math.floor(random() * CORNERS)];
    const offset = pothole.offset + across;
    const { x, z } = road.at(pothole.distance + along, offset);
    const radius = 0.012 + random() ** 2 * 0.035;
    return new THREE.IcosahedronGeometry(radius, 0)
      .scale(1, 0.7, 1.3)
      .rotateY(random() * Math.PI)
      .translate(x, HEIGHTS.road + getTarHeight(offset) + radius * 0.4, z);
  });
}

// An invisible lid marks where a hole can be seen, and the bowl is only drawn there. That shows
// real depth without cutting the road's mesh. The road must be drawn before both of them, and
// everything that stands on it after.
function createMaterials() {
  return {
    lid: new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilZPass: THREE.ReplaceStencilOp
    }),
    bowl: chooseScan(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        depthTest: false,
        depthWrite: false,
        stencilWrite: true,
        stencilRef: 1,
        stencilFunc: THREE.EqualStencilFunc
      }),
      'asphalt'
    ),
    dust: new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      roughness: 1
    }),
    stone: new THREE.MeshStandardMaterial({ color: 0x4d4841, roughness: 1 })
  };
}

const DRAWING_ORDER = { lid: -2, bowl: -1, dust: 0, stone: 0 };

// Draws the potholes from shared/map/potholes.js as real hollows in the road.
export function createPotholeView(road, potholes) {
  const materials = createMaterials();
  const group = new THREE.Group();
  for (const nearby of groupByArea(potholes)) {
    const parts = nearby.map((pothole) => ({
      lid: [createLid(road, pothole)],
      bowl: [createBowl(road, pothole)],
      dust: [createDust(road, pothole)],
      stone: createStones(road, pothole, createRandom(Math.floor(pothole.shape * 1e6)))
    }));
    group.add(mergeParts(materials, parts));
  }
  group.traverse((object) => {
    const kind = Object.keys(materials).find(
      (name) => materials[name] === object.material
    );
    if (kind) object.renderOrder = DRAWING_ORDER[kind];
  });
  return group;
}
