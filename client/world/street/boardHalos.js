import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nightfall } from '../nightfall.js';
import { SIGN_ASPECT } from './signs.js';

// Metres that the glow reaches past the edge of a board, and how far in front of it it is drawn, so that
// the frame does not cut it.
const REACH = 1.1;
const FORWARD = 0.06;
// A box with lamps inside shines by itself. The others only throw back the light on them.
const STRENGTH = { lit: 0.7, reflecting: 0.38 };
// How much of its own colour a board gives to the glow. The rest is the white of its lamps.
const TINT = 0.45;
const LAMP_WHITE = new THREE.Color(1, 0.86, 0.66);
// The haze hides it between these distances.
const FADE = [70, 220];

const VERTEX = /* glsl */ `
attribute vec2 haloSpot;
attribute vec2 haloBoard;
attribute vec3 haloColour;
varying vec2 vSpot;
varying vec2 vBoard;
varying vec3 vColour;
void main() {
  vSpot = haloSpot;
  vBoard = haloBoard;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vColour = haloColour * (1.0 - smoothstep(${FADE[0]}.0, ${FADE[1]}.0, -seen.z));
  gl_Position = projectionMatrix * seen;
}
`;

const FRAGMENT = /* glsl */ `
uniform float nightfall;
varying vec2 vSpot;
varying vec2 vBoard;
varying vec3 vColour;
void main() {
  // How far outside the board this is. On the board itself only a little haze is left, for its letters.
  float away = length(max(abs(vSpot) - vBoard, 0.0)) / ${REACH.toFixed(2)};
  float left = max(0.0, 1.0 - away);
  float glow = left * left * mix(0.2, 1.0, smoothstep(0.0, 0.06, away));
  gl_FragColor = vec4(vColour * glow * nightfall, 1.0);
}
`;

let material = null;

function getMaterial() {
  material ??= new THREE.ShaderMaterial({
    uniforms: { nightfall },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return material;
}

// The glow of one board, which is a sheet a bit larger than the board.
function createHalo({ design, colour, x, y, z, yaw, width }) {
  const [halfWidth, halfHeight] = [width / 2, width / SIGN_ASPECT / 2];
  const sheet = new THREE.PlaneGeometry(
    (halfWidth + REACH) * 2,
    (halfHeight + REACH) * 2
  );
  const { position } = sheet.attributes;
  // Boards of famous places have no design, and are always lit.
  const isLit = !design || design.kind === 'lit';
  const light = LAMP_WHITE.clone()
    .lerp(new THREE.Color(design?.colour ?? colour), TINT)
    .multiplyScalar(isLit ? STRENGTH.lit : STRENGTH.reflecting);
  const [spots, boards, colours] = [[], [], []];
  for (let i = 0; i < position.count; i++) {
    spots.push(position.getX(i), position.getY(i));
    boards.push(halfWidth, halfHeight);
    colours.push(light.r, light.g, light.b);
  }
  sheet.setAttribute('haloSpot', new THREE.Float32BufferAttribute(spots, 2));
  sheet.setAttribute('haloBoard', new THREE.Float32BufferAttribute(boards, 2));
  sheet.setAttribute('haloColour', new THREE.Float32BufferAttribute(colours, 3));
  return sheet.translate(0, 0, FORWARD).rotateY(yaw).translate(x, y, z);
}

// The soft glow in the evening air around the boards of shops, in one draw call. Each board has the
// `design` from boardDesigns.js or a `colour`, and x, y, z, yaw and width.
export function createBoardHalos(boards) {
  return new THREE.Mesh(mergeGeometries(boards.map(createHalo)), getMaterial());
}
