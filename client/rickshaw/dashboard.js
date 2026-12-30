import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '../../shared/math.js';
import { box, disc, limb, loft, mergeColoured, tube } from '../geometry.js';
import { COCKPIT_COLOURS } from './cockpitColours.js';
import { createRoundPrint, createSign, getFuelTurn, getNeedleTurn } from './dials.js';
import { getFrontPoint } from './frontShape.js';
import { createPlate, placeParts, shadeUpwards } from './mouldings.js';

// The moulded dashboard in front of the driver, with its gauges, lids and switches. All sizes are in
// metres. x is right, y is up and -z is the front.

const SIDES = [-1, 1];
// Edge of the black metal that the panel sits in.
export const METAL_TOP = 1.045;
// Outline of the panel seen from above. A higher curve makes the corners tighter.
const OUTLINE = { halfWidth: 0.548, sideZ: -0.7, frontZ: -1.095, curve: 2.4 };
// The panel from front to back as [z, y]: a shelf, a slope that faces the driver, and a wall.
const PROFILE = [
  [-1.1, 1.02],
  [-1, 1.012],
  [-0.93, 1.002],
  [-0.885, 0.99],
  [-0.865, 0.976],
  [-0.85, 0.957],
  [-0.8, 0.887],
  [-0.765, 0.838],
  [-0.752, 0.812],
  [-0.747, 0.78]
];
const BOTTOM_Y = 0.5;
// Number of the row where the hole for the steering column starts, and half its width.
const HOLE = { row: 5, halfWidth: 0.066 };
// Middle of the slope and how far it is tipped back. Parts on it are placed around this point.
const SLOPE = { place: [0, 0.8975, -0.8075], tilt: -0.62 };
const GAUGE = { x: 0.165, y: 1.103, z: -0.93, tilt: -0.55, radius: 0.059 };
const FUEL_LEFT = 0.7;

// Height of the panel at one distance to the front.
function getHeight(z) {
  const next = PROFILE.findIndex(([rowZ]) => rowZ >= z);
  if (next === 0) return PROFILE[0][1];
  if (next < 0) return PROFILE.at(-1)[1];
  const [[fromZ, fromY], [toZ, toY]] = [PROFILE[next - 1], PROFILE[next]];
  return lerp(fromY, toY, (z - fromZ) / (toZ - fromZ));
}

// How far forward the panel comes, `x` metres from the middle.
function getEdgeZ(x) {
  const { halfWidth, sideZ, frontZ, curve } = OUTLINE;
  const across = clamp(Math.abs(x) / halfWidth, 0, 1);
  return lerp(sideZ, frontZ, (1 - across ** curve) ** (1 / curve));
}

// The panel from its raised lip to the driver's knees, one row of points for each depth.
function createPanelRows(columns) {
  const lip = [
    [-0.007, -0.03],
    [-0.006, 0.009],
    [-0.001, 0.012],
    [0.005, 0.009],
    [0.009, 0]
  ].map(([back, up]) =>
    columns.map((x) => {
      const z = getEdgeZ(x) + back;
      return [x, getHeight(z) + up, z];
    })
  );
  const top = PROFILE.map(([rowZ]) =>
    columns.map((x) => {
      const z = Math.max(rowZ, getEdgeZ(x) + 0.01);
      return [x, getHeight(z), z];
    })
  );
  const bottom = columns.map((x) => [x, BOTTOM_Y, Math.max(-0.747, getEdgeZ(x) + 0.01)]);
  return { lip, top, bottom };
}

// The beige panel, with a hole for the steering column in the middle.
function createPanel() {
  const { halfWidth, curve } = OUTLINE;
  const first = Math.asin((HOLE.halfWidth / halfWidth) ** (curve / 2));
  const outer = Array.from({ length: 25 }, (_, i) => {
    const angle = lerp(first, Math.PI / 2, i / 24);
    return halfWidth * Math.sin(angle) ** (2 / curve);
  });
  const sides = [outer, outer.map((x) => -x).reverse()].map((columns) => {
    const { lip, top, bottom } = createPanelRows(columns);
    return loft([...lip, ...top, bottom]);
  });
  const { lip, top } = createPanelRows(
    [-1, -0.5, 0, 0.5, 1].map((x) => x * HOLE.halfWidth)
  );
  return [...sides, loft([...lip, ...top.slice(0, HOLE.row + 1)])];
}

// Black sheet metal between the panel and the outside of the rickshaw.
function createMetal() {
  const { halfWidth, sideZ, frontZ, curve } = OUTLINE;
  const turns = Array.from({ length: 41 }, (_, i) => i / 20 - 1);
  const wall = (y, inside) => turns.map((turn) => getFrontPoint(turn, y, -inside));
  const floor = turns.map((turn) => {
    const angle = Math.abs(turn) * (Math.PI / 2);
    const x = Math.sign(turn) * Math.sin(angle) ** (2 / curve) * halfWidth;
    const z = lerp(sideZ, frontZ, Math.max(0, Math.cos(angle)) ** (2 / curve));
    return [x * 0.99, getHeight(z) - 0.02, z];
  });
  const edge = wall(METAL_TOP, -0.002);
  return [loft([floor, wall(0.95, 0.02), wall(METAL_TOP, 0.003)]), tube(edge, 0.007)];
}

// Small tabs with a hole along the lip, where the panel is clipped to the metal.
function createTabs() {
  const tabs = [0.32, 0.44].flatMap((out) =>
    SIDES.map((side) => {
      const x = side * out;
      const turn = Math.atan2(getEdgeZ(x + 0.01) - getEdgeZ(x - 0.01), 0.02);
      const tab = {
        beige: [createPlate({ halfWidth: 0.026, halfHeight: 0.02, back: -0.006 })],
        dark: [
          createPlate({
            halfWidth: 0.009,
            halfHeight: 0.004,
            radius: 0.003,
            front: 0.0008,
            bevel: 0.0003,
            at: [0, 0.007]
          })
        ]
      };
      for (const part of Object.values(tab).flat()) part.rotateX(-0.25).rotateY(-turn);
      const z = getEdgeZ(x);
      return placeParts(tab, [x, getHeight(z) + 0.022, z + 0.004]);
    })
  );
  return tabs;
}

// Beige housing that grows out of the shelf, with a black rim around the dial.
function createPod(side) {
  const { x, y, z, tilt, radius } = GAUGE;
  const angles = Array.from({ length: 37 }, (_, i) => (i / 36) * Math.PI * 2);
  const ring = (size, front) =>
    angles.map((angle) => {
      const [across, up] = [Math.cos(angle) * size, Math.sin(angle) * size];
      return [
        side * x + across,
        y + up * Math.cos(tilt) - front * Math.sin(tilt),
        z + up * Math.sin(tilt) + front * Math.cos(tilt)
      ];
    });
  const base = angles.map((angle) => {
    const baseZ = z - Math.sin(angle) * 0.09;
    return [side * x + Math.cos(angle) * 0.094, getHeight(baseZ) - 0.004, baseZ];
  });
  const rim = placeParts(
    {
      rubber: [
        new THREE.TorusGeometry(radius + 0.003, 0.0055, 8, 36),
        disc(radius, 0.01, 0, 0, -0.0055),
        disc(0.007, 0.007, 0, 0, 0.004)
      ],
      steel: SIDES.map((end) => disc(0.0035, 0.003, end * 0.052, -0.052, -0.002))
    },
    [side * x, y, z],
    tilt
  );
  return [
    {
      beige: [
        loft([
          base,
          ring(radius + 0.023, -0.02),
          ring(radius + 0.019, -0.006),
          ring(radius + 0.013, -0.001),
          ring(radius, -0.001)
        ])
      ]
    },
    rim
  ];
}

// Needle of a gauge pointing up, turned by `turn`.
function createNeedleShape(turn) {
  return box(0.0036, 0.05, 0.0016, 0, 0.018, 0.0035).rotateZ(turn);
}

// Open recess on the left and a lid on the right.
function createRecesses() {
  const lid = {
    halfWidth: 0.155,
    halfHeight: 0.05,
    radius: 0.025,
    at: [0.3, 0.004],
    cornerSteps: 5
  };
  const recess = {
    halfWidth: 0.15,
    halfHeight: 0.026,
    radius: 0.018,
    at: [-0.31, 0.042],
    cornerSteps: 5
  };
  const widen = (plate, by) => ({
    ...plate,
    halfWidth: plate.halfWidth + by,
    halfHeight: plate.halfHeight + by,
    radius: plate.radius + by
  });
  return {
    dark: [createPlate({ ...widen(lid, 0.002), front: 0.0012, bevel: 0.0003 })],
    beige: [
      createPlate({ ...lid, front: 0.005, bevel: 0.004 }),
      createPlate({ ...widen(recess, 0.007), front: 0.004, bevel: 0.003 }),
      shadeUpwards(createPlate({ ...recess, front: 0.0045, bevel: 0.0003 }), 0.55, 0.16)
    ],
    steel: [disc(0.008, 0.006, 0.43, 0.035, 0.005)]
  };
}

// Ignition lock left of the steering column, with the key in it.
function createIgnition() {
  const [x, y] = [-0.108, 0.012];
  return {
    steel: [disc(0.019, 0.006, x, y, 0.002)],
    dark: [disc(0.012, 0.003, x, y, 0.005)],
    chrome: [
      disc(0.009, 0.008, x, y, 0.005),
      box(0.004, 0.002, 0.018, x, y, 0.014),
      new THREE.TorusGeometry(0.007, 0.001, 4, 12).translate(x, y - 0.014, 0.027),
      limb([x, y - 0.021, 0.026], [x + 0.003, y - 0.045, 0.012], 0.0018, { sides: 6 })
    ],
    rubber: [
      createPlate({
        halfWidth: 0.0045,
        halfHeight: 0.011,
        radius: 0.004,
        back: 0.02,
        front: 0.028,
        at: [x, y]
      })
    ]
  };
}

const ROCKERS = { x: -0.222, y: -0.032, gap: 0.041, signs: ['light', 'warning', 'pump'] };

// Black panel with three rocker switches, on the lower left.
function createRockerPanel() {
  const { x, y, gap, signs } = ROCKERS;
  const places = signs.map((_, i) => x + (i - 1) * gap);
  return {
    parts: {
      black: [
        createPlate({ halfWidth: 0.068, halfHeight: 0.027, front: 0.007, at: [x, y] })
      ],
      dark: places.map((across) =>
        createPlate({
          halfWidth: 0.0185,
          halfHeight: 0.021,
          front: 0.0078,
          at: [across, y]
        })
      ),
      rubber: places.map((across) =>
        createPlate({
          halfWidth: 0.0165,
          halfHeight: 0.019,
          front: 0.0105,
          at: [across, y]
        })
      )
    },
    signs: signs.map((name, i) => createSign(name, 0.022, places[i], y + 0.003, 0.011))
  };
}

// Raised beige edges beside the hole for the steering column, each with a slot.
function createSurround() {
  const { halfWidth } = HOLE;
  return {
    beige: SIDES.map((side) =>
      createPlate({
        halfWidth: 0.0085,
        halfHeight: 0.078,
        radius: 0.004,
        front: 0.007,
        bevel: 0.003,
        at: [side * (halfWidth + 0.004), -0.004]
      })
    ),
    dark: SIDES.map((side) =>
      createPlate({
        halfWidth: 0.0025,
        halfHeight: 0.01,
        radius: 0.001,
        front: 0.0078,
        bevel: 0.0003,
        at: [side * (halfWidth + 0.004), 0.03]
      })
    )
  };
}

// Steering column in its dark hole, with cables, a bracket and bolts.
function createColumn() {
  const { halfWidth } = HOLE;
  const cables = [
    [-0.03, -0.045],
    [0.024, 0.04],
    [0.036, 0.052]
  ].map(([from, to]) =>
    tube(
      [
        [from, 1.09, -0.665],
        [to, 1.0, -0.685],
        [to * 0.9, 0.9, -0.745],
        [to * 0.5, 0.78, -0.83]
      ],
      0.0045
    )
  );
  return {
    dark: [
      box(halfWidth * 2, 0.45, 0.01, 0, 0.77, -0.9),
      ...SIDES.map((side) => box(0.004, 0.44, 0.16, side * halfWidth, 0.755, -0.828))
    ],
    body: [
      limb([0, 1.07, -0.652], [0, 0.55, -0.8], 0.021, { sides: 16 }),
      box(halfWidth * 2, 0.012, 0.13, 0, 0.862, -0.83),
      box(halfWidth * 2, 0.07, 0.012, 0, 0.83, -0.768)
    ],
    rubber: cables,
    steel: [
      ...SIDES.map((side) =>
        new THREE.CylinderGeometry(0.007, 0.007, 0.01, 6).translate(
          side * 0.046,
          0.872,
          -0.79
        )
      ),
      new THREE.CylinderGeometry(0.029, 0.029, 0.016, 20)
        .rotateX(0.277)
        .translate(0, 1.0, -0.672)
    ],
    red: [box(0.026, 0.016, 0.02, 0.042, 0.786, -0.765)],
    beige: [box(halfWidth * 2, 0.27, 0.012, 0, 0.635, -0.752)]
  };
}

// The whole dashboard in a `group`. `print` is the material from dials.js.
export function createDashboard(print) {
  const rockers = createRockerPanel();
  const onSlope = [createRecesses(), createIgnition(), rockers.parts, createSurround()];
  const fuelNeedle = { red: [createNeedleShape(getFuelTurn(FUEL_LEFT))] };
  const { x, y, z, tilt, radius } = GAUGE;
  const group = mergeColoured(
    COCKPIT_COLOURS,
    [
      { beige: createPanel(), black: createMetal() },
      ...createTabs(),
      ...SIDES.flatMap(createPod),
      ...onSlope.map((parts) => placeParts(parts, SLOPE.place, SLOPE.tilt)),
      placeParts(fuelNeedle, [x, y, z], tilt),
      createColumn()
    ],
    0.72
  );
  group.children[0].material.side = THREE.DoubleSide;

  const dials = ['speed', 'fuel'].map((name, i) =>
    createRoundPrint(name, radius, 0, 0, 0.001)
      .rotateX(tilt)
      .translate(SIDES[i] * x, y, z)
  );
  const { signs } = placeParts({ signs: rockers.signs }, SLOPE.place, SLOPE.tilt);
  const needle = new THREE.Mesh(
    createNeedleShape(0),
    new THREE.MeshStandardMaterial({ color: 0xe2401c, emissive: 0x7a1c08 })
  );
  const speedometer = new THREE.Group().add(needle);
  speedometer.position.set(-x, y, z);
  speedometer.rotation.x = tilt;
  group.add(new THREE.Mesh(mergeGeometries([...dials, ...signs]), print), speedometer);

  // Points the needle at the speed, in metres per second.
  function showSpeed(speed) {
    needle.rotation.z = getNeedleTurn(speed);
  }

  return { group, painted: group.children[0], showSpeed };
}
