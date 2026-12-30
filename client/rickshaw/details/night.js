import * as THREE from 'three';
import { loft } from '../../geometry.js';
import { getFrontPointAt } from '../frontShape.js';
import { getRoofSkirtPoint } from '../hood.js';
import { createRoundLamp, createSideRibs, range, strip } from './shared.js';

const STEEL = { colour: 0xc9ced4, finish: [0.22, 1] };
const IVORY = { colour: 0xe9e0c8, finish: [0.7, 0] };
const BULB = { colour: 0xffa238, finish: [0.3, 0, 2] };
const VISOR = { colour: 0x173f95, finish: [0.2, 0] };
// The small lamps along the roof: how many, and how far round to the front they go, in radians.
const BULBS = { count: 41, reach: 2.62 };

// Small roof over the windscreen, as on sporty ones.
function createVisor() {
  const row = (up, out) =>
    range(13).map((i) => {
      const x = -0.52 + (i / 12) * 1.04;
      const [, y, z] = getFrontPointAt(x, 1.555);
      return [x, y + up - 0.012 * (x / 0.52) ** 2, z - out];
    });
  return [
    { geometry: loft([row(0.016, 0), row(0.006, 0.09), row(-0.024, 0.15)]), ...VISOR },
    { geometry: strip(row(-0.024, 0.15), 0.006, { sides: 4, steps: 1 }), ...STEEL }
  ];
}

// Jasmine at night: a row of warm lamps along the ivory edge of the roof, a visor and two more lamps in front.
export function createNight() {
  const around = (reach, pieces, up, raised) =>
    range(pieces + 1).map((i) =>
      getRoofSkirtPoint(-reach + (2 * reach * i) / pieces, up, raised)
    );
  const bulbs = around(BULBS.reach, BULBS.count - 1, -0.004, 0.022).map((place) => ({
    geometry: new THREE.IcosahedronGeometry(0.0135, 1).translate(...place),
    ...BULB
  }));
  const [, , lampZ] = getFrontPointAt(0.37, 0.585);
  return [
    ...bulbs,
    { geometry: strip(around(2.7, 56, 0.004, 0.006), 0.011, { steps: 1 }), ...IVORY },
    ...createVisor(),
    ...[-0.37, 0.37].flatMap((x) =>
      createRoundLamp([x, 0.585, lampZ - 0.03], 0.05, STEEL)
    ),
    ...createSideRibs(STEEL, [0.565])
  ];
}
