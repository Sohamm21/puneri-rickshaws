import * as THREE from 'three';
import { mergeColoured } from '../geometry.js';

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
  tailLamp: 0x9c1410,
  indicator: 0xd8710f,
  red: 0xc01d16
};
const ROUGHNESS = 0.72;

// Returns a function that joins parts, such as { gloss: [...], rubber: [...] }, into one mesh. All of
// its meshes share one material.
export function createPainter() {
  let material = null;
  return (...parts) => {
    const [mesh] = mergeColoured(COLOURS, parts, ROUGHNESS).children;
    if (!material) {
      material = mesh.material;
      material.side = THREE.DoubleSide;
    }
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
}
