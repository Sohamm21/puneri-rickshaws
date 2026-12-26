import * as THREE from 'three';
import { box, loft } from '../../geometry.js';

const SIDES = [-1, 1];
const CROWN_Y = 1.738;

function ellipsoid(halfWidth, halfHeight, halfDepth, x, y, z) {
  return new THREE.SphereGeometry(1, 7, 5)
    .scale(halfWidth, halfHeight, halfDepth)
    .translate(x, y, z);
}

export function addHead({ add, rounded, isDetailed }) {
  add(
    'skin',
    rounded(
      [
        [0, 1.41, 0.014, 0.056, 0.054],
        [0, 1.5, 0.008, 0.047, 0.05],
        [0, 1.505, -0.022, 0.03, 0.052],
        [0, 1.525, -0.016, 0.047, 0.074],
        [0, 1.56, -0.008, 0.062, 0.086],
        [0, 1.6, -0.002, 0.07, 0.092],
        [0, 1.645, 0.002, 0.073, 0.094],
        [0, 1.69, 0.006, 0.064, 0.082],
        [0, 1.72, 0.008, 0.04, 0.05]
      ],
      12
    )
  );
  if (!isDetailed) return;

  // Nose, wider at the bottom, then ears.
  add(
    'skin',
    new THREE.ConeGeometry(0.0145, 0.05, 5).rotateX(0.24).translate(0, 1.597, -0.094)
  );
  for (const side of SIDES) {
    add('skin', ellipsoid(0.009, 0.026, 0.016, side * 0.073, 1.6, 0.004));
    add('eyeWhites', ellipsoid(0.0125, 0.0065, 0.006, side * 0.029, 1.621, -0.0855));
    add('eyes', ellipsoid(0.006, 0.0062, 0.004, side * 0.029, 1.621, -0.0905));
    add('hair', box(0.026, 0.005, 0.006, side * 0.028, 1.637, -0.0855));
  }
  add('lips', ellipsoid(0.021, 0.0065, 0.008, 0, 1.553, -0.0885));
}

// Hair that starts high on the forehead and comes down over the ears to the neck.
function addHairCap({ add, isDetailed }, { frontY = 1.668, backY = 1.54, volume = 1 }) {
  const segments = isDetailed ? 14 : 7;
  const rowCount = isDetailed ? 5 : 3;
  const rows = Array.from({ length: rowCount + 1 }, (_, row) => {
    const rise = row / rowCount;
    return Array.from({ length: segments + 1 }, (_, i) => {
      const angle = (i / segments) * Math.PI * 2;
      const backwards = Math.sin(angle);
      const edgeBlend = THREE.MathUtils.smoothstep(backwards, -0.75, 0.45);
      const edgeY = THREE.MathUtils.lerp(frontY, backY, edgeBlend);
      const y = THREE.MathUtils.lerp(
        edgeY,
        CROWN_Y + 0.008 * volume,
        Math.sin((rise * Math.PI) / 2)
      );
      const height = (y - 1.63) / (CROWN_Y + 0.01 - 1.63);
      const width =
        rise === 1 ? 0.02 : Math.sqrt(Math.max(0.03, 1 - Math.max(0, height) ** 2.4));
      const tuck = y < 1.6 ? 1 - (1.6 - y) * 2.2 : 1;
      return [
        Math.cos(angle) * 0.082 * width * tuck * volume,
        y,
        0.008 + backwards * 0.103 * width * tuck * volume
      ];
    });
  });
  add('hair', loft(rows));
}

export const HAIR = {
  short: (shape) => addHairCap(shape, {}),
  long(shape) {
    const { add, rounded } = shape;
    addHairCap(shape, { frontY: 1.675, backY: 1.5, volume: 1.03 });
    add(
      'hair',
      rounded([
        [0, 1.2, 0.125, 0.035, 0.012],
        [0, 1.3, 0.125, 0.07, 0.024],
        [0, 1.44, 0.09, 0.082, 0.035],
        [0, 1.56, 0.06, 0.08, 0.05],
        [0, 1.66, 0.045, 0.06, 0.055]
      ])
    );
  },
  bun(shape) {
    const { add } = shape;
    addHairCap(shape, { frontY: 1.675 });
    add('hair', ellipsoid(0.044, 0.04, 0.034, 0, 1.585, 0.115));
    if (!shape.isDetailed) return;
    // A string of white flowers round the bun, and a bindi.
    add('white', new THREE.TorusGeometry(0.036, 0.011, 4, 9).translate(0, 1.585, 0.125));
    add('lips', ellipsoid(0.0055, 0.0055, 0.003, 0, 1.652, -0.091));
  },
  // The white cap older Puneri men wear, with grey hair and a moustache to match.
  topi(shape) {
    const { add, rounded } = shape;
    addHairCap(shape, { volume: 0.98 });
    add('hair', ellipsoid(0.03, 0.0075, 0.01, 0, 1.567, -0.091));
    add(
      'white',
      rounded(
        [
          [0, 1.668, 0.008, 0.085, 0.109],
          [0, 1.752, 0.01, 0.05, 0.1],
          [0, 1.742, 0.01, 0.004, 0.09]
        ],
        12
      )
    );
  }
};
