import * as THREE from 'three';
import { box } from '../../geometry.js';
import { getFrontPointAt } from '../frontShape.js';
import { createPatch, roundedOutline } from '../windowPanel.js';
import { createSideRibs, GLOSS, MATT, range, SIDES, strip } from './shared.js';

const BOLT = [
  [0.018, 0.075],
  [-0.045, -0.012],
  [-0.006, -0.012],
  [-0.018, -0.075],
  [0.045, 0.014],
  [0.006, 0.014]
];
// The cells on the roof.
const CELLS = { wide: 4, long: 5, y: 1.745 };

// Flat shape of [x, y] points that faces backwards, `depth` thick.
function plate(points, depth, x, y, z) {
  const shape = new THREE.Shape(points.map((point) => new THREE.Vector2(...point)));
  const flat = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  return flat.translate(x, y, z);
}

// Clean and closed: no grille over the engine, a bar of light between the lamps, and cells on the roof that load it.
export function createElectric() {
  const teal = { colour: 0x0e7f7a, finish: GLOSS };
  const white = { colour: 0xe3e8e4, finish: GLOSS };
  const nose = roundedOutline({
    up: 0.757,
    halfWidth: 0.142,
    halfHeight: 0.108,
    radius: 0.035
  });
  const lightBar = range(15).map((i) =>
    getFrontPointAt(-0.44 + i * 0.0629, 0.884, 0.008)
  );
  return [
    { geometry: createPatch(getFrontPointAt, nose, { raised: 0.026 }), ...white },
    // The flap over the socket.
    {
      geometry: createPatch(
        getFrontPointAt,
        roundedOutline({ up: 0.757, halfWidth: 0.06, halfHeight: 0.06, radius: 0.02 }),
        { raised: 0.034 }
      ),
      ...teal
    },
    { geometry: strip(lightBar, 0.009), colour: 0xe8eeee, finish: [0.2, 0, 3.5] },
    // Smooth cover instead of the louvres.
    {
      geometry: createPatch(
        (x, y, raised) => [x, y, 1.318 + raised],
        roundedOutline({ up: 0.695, halfWidth: 0.302, halfHeight: 0.115, radius: 0.03 }),
        { raised: 0.022 }
      ),
      ...white
    },
    { geometry: box(0.6, 0.014, 0.008, 0, 0.632, 1.34), ...teal },
    // It does not run on gas, so the diamond that says so is covered.
    { geometry: box(0.112, 0.112, 0.008, -0.43, 0.505, 1.306), ...white },
    { geometry: plate(BOLT, 0.006, 0, 0.715, 1.339), ...teal },
    ...createSideRibs(teal),
    // Solar panel in its frame, on low feet.
    {
      geometry: box(0.84, 0.022, 1.1, 0, CELLS.y, 0.16),
      colour: 0xb4babd,
      finish: [0.4, 0.8],
      isRigid: true
    },
    ...SIDES.flatMap((side) =>
      [-0.3, 0.6].map((z) => ({
        geometry: box(0.04, 0.1, 0.05, side * 0.34, CELLS.y - 0.05, z),
        colour: 0x7d8487,
        finish: MATT,
        isRigid: true
      }))
    ),
    ...range(CELLS.wide * CELLS.long).map((i) => ({
      geometry: box(
        0.19,
        0.004,
        0.2,
        -0.297 + (i % CELLS.wide) * 0.198,
        CELLS.y + 0.012,
        -0.258 + Math.floor(i / CELLS.wide) * 0.209
      ),
      colour: 0x101d3d,
      finish: [0.12, 0.2],
      isRigid: true
    }))
  ];
}
