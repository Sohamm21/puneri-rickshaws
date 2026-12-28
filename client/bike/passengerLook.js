import * as THREE from 'three';
import { clamp, lerp } from '../../shared/math.js';
import { SURFACES } from '../world/street/clothShader.js';
import { getClothesColour } from '../world/street/people.js';

const { smoothstep } = THREE.MathUtils;
const PALEST = [1.5, 1.5, 1.5];
const DARKEST = [0.62, 0.6, 0.58];
const GREY = 0.2;
const fract = (value) => value - Math.floor(value);

// Gives the shape of a passenger the clothes, skin, hair and build of one `look` of personLook.js.
// walkCycle.js does the same on the graphics card for people at the kerb, and both have to agree.
// `plain` has the `position` and `color` of the shape as it was made.
export function putOnLook(geometry, plain, look) {
  const { position, color, surface, limb, rest, pattern } = geometry.attributes;
  const clothes = getClothesColour(look).toArray();
  const skin = DARKEST.map((dark, i) => lerp(dark, PALEST[i], look.skinTone));
  const grey = 0.7 * smoothstep(fract(look.pattern * 7.3), 0.78, 1);
  const belly = fract(look.pattern * 5.7) ** 3 * 0.055;
  const face = 1 + (fract(look.pattern * 13) - 0.5) * 0.1;
  for (let i = 0; i < position.count; i++) {
    const kind = surface.getX(i);
    for (let channel = 0; channel < 3; channel++) {
      let value = plain.color[i * 3 + channel];
      if (kind === SURFACES.clothes) value *= clothes[channel];
      if (kind === SURFACES.skin) value *= skin[channel];
      if (kind === SURFACES.hair) value = lerp(value, GREY, grey);
      color.array[i * 3 + channel] = value;
    }
    let [x, , z] = plain.position.subarray(i * 3, i * 3 + 3);
    const y = plain.position[i * 3 + 1];
    if (limb.getW(i) <= 0) {
      const height = smoothstep(y, 0.82, 1) * (1 - smoothstep(y, 1.04, 1.3));
      z -=
        belly * height * clamp(-z / 0.09, 0, 1) ** 2 * (3 - 2 * clamp(-z / 0.09, 0, 1));
      x *= lerp(1, face, smoothstep(y, 1.5, 1.56));
    }
    position.setXYZ(i, x * look.build, y * look.height, z * look.build);
  }
  rest.array.set(plain.position);
  pattern.array.fill(look.pattern);
  for (const attribute of [position, color, pattern]) attribute.needsUpdate = true;
}
