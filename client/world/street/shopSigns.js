import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { changeShader } from '../../shaderChanges.js';
import { glowAtNight } from '../nightfall.js';
import { findOnBoards, getBoardPictures } from './boardPictures.js';
import { SIGN_ASPECT } from './signs.js';

const NIGHT_GLOW = 4;
// How bright a board is at its foot and at its top. Only a lit box shines by itself. The others get
// their light from the lamps above them, and most of it at the top.
const GLOW = {
  lit: [1.15, 1.15],
  flex: [0.3, 0.95],
  painted: [0.22, 0.85],
  raised: [0.22, 0.5]
};

let material = null;

// The material of all boards. It is shared, because they are on one texture.
function getMaterial() {
  if (material) return material;
  const map = getBoardPictures();
  material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.6,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.2
  });
  // Their dust is in the picture.
  material.userData.staysClean = true;
  glowAtNight(material, NIGHT_GLOW);
  return changeShader(material, 'board glow', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float boardGlow;\nvarying float vBoardGlow;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBoardGlow = boardGlow;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBoardGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vBoardGlow;'
      );
  });
}

function createSign({ design, x, y, z, yaw, width }) {
  const plane = new THREE.PlaneGeometry(width, width / SIGN_ASPECT);
  const { uv } = plane.attributes;
  const glow = Array.from({ length: uv.count }, (_, i) => GLOW[design.kind][uv.getY(i)]);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, ...findOnBoards(design, uv.getX(i), uv.getY(i)));
  }
  plane.setAttribute('boardGlow', new THREE.Float32BufferAttribute(glow, 1));
  return plane.rotateY(yaw).translate(x, y, z);
}

// The pictures on the boards of ordinary shops, in one draw call. Each sign has the `design` from
// boardDesigns.js, and x, y, z, yaw and width.
export function createShopSigns(signs) {
  return new THREE.Mesh(mergeGeometries(signs.map(createSign)), getMaterial());
}
