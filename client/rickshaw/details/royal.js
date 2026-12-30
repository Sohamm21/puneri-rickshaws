import * as THREE from 'three';
import { limb, loft } from '../../geometry.js';
import { HEADLIGHT, WINDSCREEN } from '../front.js';
import { getFrontPointAt } from '../frontShape.js';
import { getRoofSkirtPoint, getRoofY } from '../hood.js';
import { growOutline } from '../windowPanel.js';
import { BRASS, CLOTH, createRoundLamp, range, SIDES, strip, THIN } from './shared.js';

const VALANCE = { halfWidth: 0.5, topY: 1.566, count: 8, drop: 0.055 };
const RIBS = { places: [-0.62, -0.3, 0.02, 0.34, 0.66, 0.96], halfWidth: 0.585 };

// The edge of the windscreen, `grown` metres outside the glass.
const aroundWindscreen = (grown, raised) =>
  growOutline(WINDSCREEN.slice(0, -1), grown).map(([x, y]) =>
    getFrontPointAt(x, y, raised)
  );

// Cloth cut in arches over the windscreen, with a brass cord along it.
function createValance() {
  const { halfWidth, topY, count, drop } = VALANCE;
  const width = (halfWidth * 2) / count;
  return range(count).flatMap((i) => {
    const left = -halfWidth + i * width;
    // Pointed in the middle, like the arches of a wada.
    const edge = range(9).map((step) => {
      const share = step / 8;
      const away = Math.abs(share * 2 - 1);
      return [left + share * width, topY - drop * (1 - away ** 2.4) * (1 - 0.25 * away)];
    });
    const lower = edge.map(([x, y]) =>
      getFrontPointAt(x, Math.min(y, topY - 0.012), 0.022)
    );
    return [
      {
        geometry: loft([edge.map(([x]) => getFrontPointAt(x, topY, 0.018)), lower]),
        colour: 0x0a5a52,
        finish: CLOTH
      },
      { geometry: strip(lower, 0.0045, { sides: 4, steps: 1 }), ...BRASS }
    ];
  });
}

// Brass bulb horn on the post beside the driver.
function createBulbHorn() {
  const lathe = (points) =>
    new THREE.LatheGeometry(
      points.map(([radius, along]) => new THREE.Vector2(radius, along)),
      14
    )
      .rotateX(-Math.PI / 2)
      .translate(0.62, 1.09, -0.7);
  return [
    {
      geometry: lathe([
        [0.011, -0.1],
        [0.012, 0.03],
        [0.02, 0.09],
        [0.036, 0.13],
        [0.062, 0.155],
        [0.06, 0.158],
        [0.012, 0.08]
      ]),
      ...BRASS
    },
    {
      geometry: lathe([
        [0.001, -0.215],
        [0.024, -0.205],
        [0.038, -0.165],
        [0.03, -0.125],
        [0.012, -0.1]
      ]),
      colour: 0x17171a,
      finish: [0.6, 0]
    }
  ];
}

// Large round headlamp of brass in front of the one of the auto, with a peak.
function createLamp(side) {
  const { x, y, z } = HEADLIGHT;
  const radius = 0.088;
  const row = (depth, grown) =>
    range(9).map((i) => {
      const angle = Math.PI * (0.08 + (0.84 * i) / 8);
      return [
        side * x + Math.cos(angle) * (radius + grown),
        y + Math.sin(angle) * (radius + grown),
        z + depth
      ];
    });
  const peak = loft([row(0, 0.012), row(-0.075, 0.016), row(-0.073, 0.011)]);
  return [
    ...createRoundLamp([side * x, y, z - 0.012], radius, BRASS),
    { geometry: peak, ...BRASS }
  ];
}

// The bars that carry the high canvas, which show through it as ribs.
function createRoofRibs() {
  return RIBS.places.map((z) => {
    const points = range(17).map((i) => {
      const x = RIBS.halfWidth * (i / 8 - 1);
      return [x, getRoofY(x, z) + 0.004, z];
    });
    return {
      geometry: strip(points, 0.011, { steps: 1 }),
      colour: 0x74103c,
      finish: [0.75, 0]
    };
  });
}

// Rails of brass: a guard in front of the nose, one along each side and a beading round the roof.
function createRails() {
  const guard = [
    [-0.5, 0.45, -1.0],
    [-0.44, 0.45, -1.16],
    [-0.3, 0.45, -1.235],
    [0, 0.45, -1.26],
    [0.3, 0.45, -1.235],
    [0.44, 0.45, -1.16],
    [0.5, 0.45, -1.0]
  ];
  const beading = range(57).map((i) =>
    getRoofSkirtPoint(-2.7 + (5.4 * i) / 56, -0.002, 0.008)
  );
  return [
    strip(guard, 0.014),
    ...SIDES.flatMap((side) => [
      limb([side * 0.3, 0.45, -1.23], [side * 0.3, 0.68, -1.17], 0.011, THIN),
      limb([side * 0.628, 0.355, -0.4], [side * 0.628, 0.355, 0.66], 0.012, THIN)
    ]),
    strip(beading, 0.0085, { steps: 1 }),
    strip(aroundWindscreen(0.034, 0.008), 0.008, { isClosed: true, steps: 1 })
  ].map((geometry) => ({ geometry, ...BRASS }));
}

// A carriage in the colours of a Paithani, with brass wherever there was steel.
export function createRoyal() {
  const bumper = [
    [-0.628, 0.368, 1.262],
    [-0.6, 0.368, 1.318],
    [-0.56, 0.368, 1.332],
    [0, 0.368, 1.332],
    [0.56, 0.368, 1.332],
    [0.6, 0.368, 1.318],
    [0.628, 0.368, 1.262]
  ];
  return [
    ...createRoofRibs(),
    ...createRails(),
    { geometry: strip(bumper, 0.011, { steps: 3 }), ...BRASS },
    ...SIDES.flatMap(createLamp),
    ...createValance(),
    ...createBulbHorn()
  ];
}
