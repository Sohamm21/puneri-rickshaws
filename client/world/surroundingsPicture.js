import * as THREE from 'three';

const { fromHalfFloat, toHalfFloat } = THREE.DataUtils;
// How far above and below the horizon the two halves run into each other, as the sine of the angle.
const HORIZON_BLEND = 0.1;
// How much of a photo's own colours is left. The one of the evening has next to no red in its sky,
// and making up for that turned houses and chrome teal.
const COLOUR_LEFT = 0.35;

// The sine of the height that a row of a picture shows, from 1 straight up to -1 straight down.
const getUpward = (row, height) => Math.cos(((row + 0.5) / height) * Math.PI);

// The light that reaches a flat surface from the half above it and one that faces down from the
// half below, for a picture { data, width, height } of everything around, as { above, below }.
export function measureLight({ data, width, height }) {
  const light = { above: [0, 0, 0], below: [0, 0, 0] };
  for (let row = 0; row < height; row++) {
    const upward = getUpward(row, height);
    // Rows near the top and the bottom are stretched, and light from the side counts less.
    const share =
      (2 * Math.PI * Math.abs(upward) * Math.sqrt(1 - upward ** 2)) / (width * height);
    const half = upward > 0 ? light.above : light.below;
    for (let i = row * width * 4; i < (row + 1) * width * 4; i += 4) {
      for (let c = 0; c < 3; c++) half[c] += fromHalfFloat(data[i + c]) * share;
    }
  }
  return light;
}

// Makes one row of a picture greyer, without changing how bright it is. Returns its average colour.
function muteRow({ data, width }, row) {
  const average = [0, 0, 0];
  for (let i = row * width * 4; i < (row + 1) * width * 4; i += 4) {
    const colour = [0, 1, 2].map((c) => fromHalfFloat(data[i + c]));
    const grey = (colour[0] + colour[1] + colour[2]) / 3;
    for (let c = 0; c < 3; c++) {
      const muted = THREE.MathUtils.lerp(grey, colour[c], COLOUR_LEFT);
      data[i + c] = toHalfFloat(muted);
      average[c] += muted / width;
    }
  }
  return average;
}

// Gives a picture the brightness and colour of the light in `wanted`, as measureLight returns it,
// which fits a photo to our own sky. Every height gets its colour on average. What is left of the
// photo is how it changes from side to side, with its lamps, trees and houses. Otherwise a photo
// with a bright horizon would light up all walls while the road stays dark.
export function balanceLight(picture, { above, below }) {
  const { data, width, height } = picture;
  for (let row = 0; row < height; row++) {
    const upward = getUpward(row, height);
    const share = THREE.MathUtils.smoothstep(upward, -HORIZON_BLEND, HORIZON_BLEND);
    const gain = muteRow(picture, row).map(
      (value, c) =>
        THREE.MathUtils.lerp(below[c], above[c], share) / Math.max(value, 1e-4)
    );
    for (let i = row * width * 4; i < (row + 1) * width * 4; i += 4) {
      for (let c = 0; c < 3; c++) {
        data[i + c] = toHalfFloat(fromHalfFloat(data[i + c]) * gain[c]);
      }
    }
  }
}

// An even picture, for while there is no photo. It has the size of the photos, because another
// size would need other shaders.
export function createPlainPicture() {
  const [width, height] = [512, 256];
  const data = new Uint16Array(width * height * 4).fill(toHalfFloat(1));
  const picture = new THREE.DataTexture(
    data,
    width,
    height,
    THREE.RGBAFormat,
    THREE.HalfFloatType
  );
  // As the loader of the photos does, whose first row is the top one.
  picture.flipY = true;
  picture.needsUpdate = true;
  return picture;
}

// How far to turn a picture around the vertical axis, so that what is `across` it, from 0 at the
// left to 1 at the right, ends up on the side that { x, z } points to.
export function getTurn(across, { x, z }) {
  return (across - 0.5) * 2 * Math.PI - Math.atan2(z, x);
}
