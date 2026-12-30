import * as THREE from 'three';
import { useFinishes } from '../finishes.js';
import { mergeColoured } from '../geometry.js';
import { recolour } from '../recolour.js';
import { lightBrakeGlass } from '../world/brakeGlass.js';
import { TAIL_LAMP } from './measures.js';
import { wearPaint } from '../wornPaint.js';

// Colours of the parts of the bike. Those that finishes.js knows shine like it says there: `gloss` is
// the black paint and `body` the yellow one.
const COLOURS = {
  gloss: 0x08090b,
  body: 0xf2ab05,
  black: 0x191a1c,
  dark: 0x0b0b0d,
  rubber: 0x161618,
  seat: 0x1b1a1b,
  tyre: 0x19191a,
  rim: 0x2c2e31,
  engine: 0x696d70,
  metalDark: 0x34373a,
  metal: 0x9a9ea1,
  silencer: 0x9b9fa2,
  steel: 0xa9adb1,
  chrome: 0xd4d7d9,
  lamp: 0xdfe3e4,
  tailLamp: 0x7c0e0b,
  indicator: 0xd8710f,
  red: 0xc01d16
};
const ROUGHNESS = 0.72;

// Joins parts, such as { gloss: [...], rubber: [...] }, into one shape in the classic paint.
export const mergePainted = (parts) =>
  mergeColoured(COLOURS, parts, ROUGHNESS).children[0].geometry;

// The material of everything that is painted.
function createPaintMaterial() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: ROUGHNESS,
    side: THREE.DoubleSide
  });
  return wearPaint(useFinishes(material));
}

// Returns a function that joins parts into one mesh of its own. All of its meshes share one material, also those that
// its `wrap` makes of a shape that is painted already. Its `repaint` gives the others the paint of a look of bikePaints.js,
// and `brakeGlass` is the tail lamp of all of them, as in brakeGlass.js.
export function createPainter() {
  const material = createPaintMaterial();
  const brakeGlass = lightBrakeGlass(material, TAIL_LAMP, { isPainted: true });
  const meshes = [];
  const wrap = (geometry) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const paint = (...parts) => {
    const mesh = wrap(mergePainted(parts));
    meshes.push(mesh);
    return mesh;
  };
  paint.wrap = wrap;
  paint.brakeGlass = brakeGlass;
  paint.repaint = (paints) => {
    for (const { geometry } of meshes) recolour(geometry, paints);
  };
  return paint;
}
