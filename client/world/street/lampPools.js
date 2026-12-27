import * as THREE from 'three';
import { createInstances } from '../../geometry.js';

const TEXTURE_SIZE = 64;
const LENGTH = 17;
const WIDTH = 11;
// Above the footpath, so its edge does not cut the light.
const HEIGHT = 0.03;
const COLOUR = new THREE.Color(1, 0.66, 0.26);
// One layer can only make the road twice as bright, which is hardly seen on dark tar.
const LAYERS = 2;
// They are switched on when it is darker than this, and not while the sun still shines.
const ON_FROM = 0.5;

// Bright in the middle, and fading to nothing before the edge.
function createPoolTexture() {
  const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4).fill(255);
  for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) {
    const x = ((i % TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const y = (Math.floor(i / TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const away = Math.min(1, Math.hypot(x, y) * 2);
    pixels.fill(Math.round(255 * (1 - away ** 2) ** 2), i * 4, i * 4 + 3);
  }
  const texture = new THREE.DataTexture(pixels, TEXTURE_SIZE, TEXTURE_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// The light that street lamps throw on the road at night. A real light for each would be far too
// slow, so this brightens what is there by a picture instead. `reach` is how far the head of the
// lamp stands out from its post.
export function createLampPools(placements, reach) {
  const material = new THREE.MeshBasicMaterial({
    map: createPoolTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    // Multiplies what is there by the light and adds that to it, so the tar keeps its texture.
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.OneFactor
  });
  material.defines = { IS_ADDED_LIGHT: '' };
  const pool = new THREE.Group();
  pool.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, LENGTH)
        .rotateX(-Math.PI / 2)
        .translate(reach, HEIGHT, 0),
      material
    )
  );
  const group = createInstances(
    pool,
    placements.flatMap((placement) => Array(LAYERS).fill(placement))
  );

  function setNightfall(amount) {
    group.visible = amount > ON_FROM;
    material.color.copy(COLOUR).multiplyScalar(amount);
  }

  setNightfall(0);
  return { group, setNightfall };
}
