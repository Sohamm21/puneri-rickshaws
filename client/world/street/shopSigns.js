import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { changeShader } from '../../shaderChanges.js';
import { glowAtNight } from '../nightfall.js';
import { findOnBoards, getBoardPictures } from './boardPictures.js';
import { SIGN_ASPECT } from './signs.js';

const NIGHT_GLOW = 4;
// How bright a board is at its foot and at its top. Only a lit box shines by itself. The others get
// their light from the street around them, and most of it at the top.
const GLOW = {
  lit: [1.15, 1.15],
  flex: [0.3, 0.95],
  painted: [0.22, 0.85],
  raised: [0.22, 0.5]
};
// The same for a board with two lamps above it, which add a warm patch each. Their light comes from
// this many metres in front of the board.
const GLOW_BELOW_LAMPS = [0.22, 0.42];
const PATCH = { colour: [1, 0.76, 0.48], strength: 1.25, reach: 0.5 };

// vBoardLamp is how far to the side of the middle and below the top of the board this is, and how far to
// the side the lamps are, in metres. The light gets weaker with the distance and with a flatter angle.
const LAMP_PATCHES = /* glsl */ `
#include <emissivemap_fragment>
{
  vec2 boardAway = vec2(abs(vBoardLamp.x) - vBoardLamp.z, vBoardLamp.y);
  float boardNear = ${(PATCH.reach ** 2).toFixed(3)};
  float boardPatch = step(0.01, vBoardLamp.z)
    * pow(boardNear / (boardNear + dot(boardAway, boardAway)), 1.5);
  totalEmissiveRadiance *= vBoardGlow
    + boardPatch * ${PATCH.strength.toFixed(2)} * vec3(${PATCH.colour.join(', ')}).rgb;
}
`;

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
        '#include <common>\nattribute float boardGlow;\nvarying float vBoardGlow;\nattribute vec3 boardLamp;\nvarying vec3 vBoardLamp;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBoardGlow = boardGlow;\nvBoardLamp = boardLamp;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vBoardGlow;\nvarying vec3 vBoardLamp;'
      )
      .replace('#include <emissivemap_fragment>', LAMP_PATCHES);
  });
}

// `spotOffset` is how far from the middle the lamps above a board are, if it has some.
function createSign({ design, x, y, z, yaw, width, spotOffset = 0 }) {
  const plane = new THREE.PlaneGeometry(width, width / SIGN_ASPECT);
  const { uv } = plane.attributes;
  const [foot, top] = spotOffset ? GLOW_BELOW_LAMPS : GLOW[design.kind];
  const glow = Array.from({ length: uv.count }, (_, i) => (uv.getY(i) ? top : foot));
  const lamp = Array.from({ length: uv.count }, (_, i) => [
    (uv.getX(i) - 0.5) * width,
    ((1 - uv.getY(i)) * width) / SIGN_ASPECT,
    spotOffset
  ]);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, ...findOnBoards(design, uv.getX(i), uv.getY(i)));
  }
  plane.setAttribute('boardGlow', new THREE.Float32BufferAttribute(glow, 1));
  plane.setAttribute('boardLamp', new THREE.Float32BufferAttribute(lamp.flat(), 3));
  return plane.rotateY(yaw).translate(x, y, z);
}

// The pictures on the boards of ordinary shops, in one draw call. Each sign has the `design` from
// boardDesigns.js, and x, y, z, yaw and width.
export function createShopSigns(signs) {
  return new THREE.Mesh(mergeGeometries(signs.map(createSign)), getMaterial());
}
