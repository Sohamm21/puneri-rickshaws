import * as THREE from 'three';

const { fromHalfFloat } = THREE.DataUtils;
export const HARMONICS = 9;
// How much light from around the direction that a surface faces reaches it, for the even part, the three
// that change from one side to the other, and the five finer ones.
const SPREAD = [1, 2 / 3, 1 / 4];
// How each of the nine changes with the direction x, y, z, and how strong it is in the average of a sphere.
const SHAPES = [
  { band: 0, scale: 1, shape: () => 1 },
  { band: 1, scale: 3, shape: ({ x }) => x },
  { band: 1, scale: 3, shape: ({ y }) => y },
  { band: 1, scale: 3, shape: ({ z }) => z },
  { band: 2, scale: 15, shape: ({ x, y }) => x * y },
  { band: 2, scale: 15, shape: ({ y, z }) => y * z },
  { band: 2, scale: 15, shape: ({ x, z }) => x * z },
  { band: 2, scale: 5 / 4, shape: ({ y }) => 3 * y * y - 1 },
  { band: 2, scale: 15 / 4, shape: ({ x, z }) => x * x - z * z }
];

// Shader code for the light on a surface that faces `way`, with the values from measureHarmonics in the uniform `name`.
export const readInShader = (name, way) => /* glsl */ `(
  ${name}[0] + ${name}[1] * ${way}.x + ${name}[2] * ${way}.y + ${name}[3] * ${way}.z
  + ${name}[4] * (${way}.x * ${way}.y) + ${name}[5] * (${way}.y * ${way}.z)
  + ${name}[6] * (${way}.x * ${way}.z) + ${name}[7] * (3.0 * ${way}.y * ${way}.y - 1.0)
  + ${name}[8] * (${way}.x * ${way}.x - ${way}.z * ${way}.z))`;

// The same outside a shader, for one direction of length 1.
export function readHarmonics(harmonics, way) {
  const light = [0, 0, 0];
  SHAPES.forEach(({ shape }, i) => {
    for (let c = 0; c < 3; c++) light[c] += harmonics[i * 3 + c] * shape(way);
  });
  return light;
}

// The columns of a picture as directions: where each one is after a `turn` around the vertical axis.
function placeColumns(width, turn) {
  return Array.from({ length: width }, (_, column) => {
    const angle = ((column + 0.5) / width - 0.5) * 2 * Math.PI - turn;
    return { cos: Math.cos(angle), sin: Math.sin(angle) };
  });
}

// Boils a picture { data, width, height } of everything around down to nine colours, which say how much light reaches
// a surface from the half of the world that it faces. Light only changes slowly with that direction, so they are
// nearly the same as the picture. `turn` is the one of getTurn, as for scene.environmentRotation. Returns 27 numbers:
// the brightness that a white matt surface would have.
export function measureHarmonics({ data, width, height }, turn) {
  const harmonics = new Float32Array(HARMONICS * 3);
  const columns = placeColumns(width, turn);
  for (let row = 0; row < height; row++) {
    const down = ((row + 0.5) / height) * Math.PI;
    const [y, flat] = [Math.cos(down), Math.sin(down)];
    // Rows near the top and the bottom are stretched.
    const share = (flat * Math.PI) / (2 * width * height);
    // Sums along the row, for the average colour and for how it changes around the vertical axis.
    const sums = Array.from({ length: 5 }, () => [0, 0, 0]);
    columns.forEach(({ cos, sin }, column) => {
      const weights = [1, cos, sin, cos * sin, cos * cos - sin * sin];
      for (let c = 0; c < 3; c++) {
        const light = fromHalfFloat(data[(row * width + column) * 4 + c]) * share;
        for (let i = 0; i < 5; i++) sums[i][c] += light * weights[i];
      }
    });
    const [even, alongX, alongZ, across, along] = sums;
    // In the order of SHAPES.
    const parts = [
      [even, 1],
      [alongX, flat],
      [even, y],
      [alongZ, flat],
      [alongX, flat * y],
      [alongZ, flat * y],
      [across, flat * flat],
      [even, 3 * y * y - 1],
      [along, flat * flat]
    ];
    parts.forEach(([sum, factor], i) => {
      const { band, scale } = SHAPES[i];
      for (let c = 0; c < 3; c++)
        harmonics[i * 3 + c] += sum[c] * factor * scale * SPREAD[band];
    });
  }
  return harmonics;
}
