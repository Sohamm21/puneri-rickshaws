import * as THREE from 'three';
import { clamp, lerp } from '../../../shared/math.js';
import { box, loft, mergeColoured } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { CAR_SHAPES } from './carShapes.js';
import { pole } from './pole.js';

const SIDES = [-1, 1];
const COLOURS = {
  glass: 0x1b252b,
  chrome: 0xaeb2b5,
  lamp: 0xe3e6e6,
  tailLamp: 0x9a1712,
  indicator: 0xc8660f,
  plate: 0xe2e2dc,
  dark: 0x17181a,
  tyre: 0x1b1b1c,
  rim: 0x9ca1a4
};
const SHINY = ['body', 'glass', 'chrome', 'lamp', 'tailLamp', 'indicator'];

const SILL_Y = 0.2;
const DOOR_Y = 0.5;
const ARCH_GAP = 0.055;
// Slices around a wheel arch, as shares of its radius from the axle.
const ARCH_STEPS = [-1.04, -0.96, -0.62, 0, 0.62, 0.96, 1.04];
const PATCH_LIFT = 0.012;

// Value at `z` on a line through [z, value] points.
function readLine(points, z) {
  const next = points.findIndex(([at]) => at >= z);
  if (next === 0) return points[0][1];
  if (next === -1) return points.at(-1)[1];
  const [fromZ, from] = points[next - 1];
  const [toZ, to] = points[next];
  return lerp(from, to, (z - fromZ) / (toZ - fromZ));
}

// Height of the bodywork's lower edge, which rises over each wheel.
function getSill({ axles, wheelRadius }, z) {
  const radius = wheelRadius + ARCH_GAP;
  const nearest = axles.find((axle) => Math.abs(z - axle) <= radius);
  if (nearest === undefined) return SILL_Y;
  return wheelRadius + Math.sqrt(radius ** 2 - (z - nearest) ** 2);
}

// Moves a point near either end inwards, so the nose and tail are rounded and lean back.
function bendEnds({ front, rear, tailLean }, x, y, z) {
  const nose = clamp(1 - (z - front) / 0.55, 0, 1);
  const tail = clamp(1 - (rear - z) / 0.45, 0, 1);
  const across = (x / 0.75) ** 2;
  const noseShift = 0.2 * across + Math.max(0, y - 0.6) * 0.4;
  const tailShift = 0.11 * across + Math.max(0, y - 0.62) * tailLean;
  return z + nose * noseShift - tail * tailShift;
}

// Outline of the bodywork across the car at `z`, from the left sill over the top to the right.
function createSection(shape, z, hasArches) {
  const halfWidth = readLine(shape.plan, z);
  const top = readLine(shape.deck, z);
  const sill = hasArches ? getSill(shape, z) : SILL_Y;
  const door = Math.max(DOOR_Y, sill + 0.03);
  const right = [
    [0, top + 0.02],
    [halfWidth * 0.55, top + 0.012],
    [halfWidth - 0.08, top - 0.015],
    [halfWidth - 0.015, Math.max(top - 0.17, door + 0.02)],
    [halfWidth, door],
    [halfWidth - 0.04, sill]
  ];
  const left = right
    .slice(1)
    .reverse()
    .map(([x, y]) => [-x, y]);
  return [...left, ...right];
}

// Closes the nose or tail with a panel that follows the outline's sides and top.
function createEnd(shape, z, hasArches) {
  const section = createSection(shape, z, hasArches);
  const [shoulder, door, sill] = section.slice(-3);
  const rows = [sill, door, shoulder].map(([halfWidth, y]) =>
    [-1, -0.6, 0, 0.6, 1].map((share) => [share * halfWidth, y])
  );
  // The top edge is the middle five points of the outline.
  rows.push(section.slice(3, -3));
  const bent = rows.map((row) => row.map(([x, y]) => [x, y, bendEnds(shape, x, y, z)]));
  // Seen from outside, the nose and tail run in opposite directions.
  return loft(z === shape.front ? bent : bent.map((row) => row.reverse()));
}

// Bonnet, sides and boot, up to the bottom of the windows.
function createBody(shape, isNear) {
  const { front, rear, axles, wheelRadius, windows } = shape;
  const arches = axles.flatMap((axle) =>
    ARCH_STEPS.map((step) => axle + step * (wheelRadius + ARCH_GAP))
  );
  const slices = isNear
    ? [front, front + 0.12, ...arches, windows.front, 0, rear - 0.12, rear]
    : [front, front + 0.35, windows.front, rear - 0.3, rear];
  const rows = slices
    .sort((a, b) => a - b)
    .map((z) =>
      createSection(shape, z, isNear).map(([x, y]) => [x, y, bendEnds(shape, x, y, z)])
    );
  return [loft(rows), createEnd(shape, front, isNear), createEnd(shape, rear, isNear)];
}

// Panel lying on the nose or tail between two widths and two heights, such as a lamp.
function createPatch(
  shape,
  isFront,
  [fromX, toX],
  [fromY, toY],
  { columns = 3, lift: height = PATCH_LIFT } = {}
) {
  const z = isFront ? shape.front : shape.rear;
  const lift = isFront ? -height : height;
  const steps = Array.from({ length: columns + 1 }, (_, i) =>
    lerp(fromX, toX, i / columns)
  );
  // Seen from outside, the nose and tail run in opposite directions.
  if (!isFront) steps.reverse();
  return loft(
    [fromY, toY].map((y) => steps.map((x) => [x, y, bendEnds(shape, x, y, z) + lift]))
  );
}

// The same panel on the left and the right.
function createPatchPair(shape, isFront, [inner, outer], heights, options) {
  return [
    createPatch(shape, isFront, [-outer, -inner], heights, options),
    createPatch(shape, isFront, [inner, outer], heights, options)
  ];
}

// Brightens glass towards the top, where it reflects the sky instead of the street.
function reflectSky(geometry, bottomShade, topShade) {
  const { position } = geometry.attributes;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const shade = Array.from({ length: position.count }, (_, i) =>
    lerp(bottomShade, topShade, (position.getY(i) - min.y) / (max.y - min.y))
  );
  return geometry.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
}

// Windscreen, back window and side windows as four sheets of glass.
function createWindows(shape) {
  const { windows, roof } = shape;
  const topY = roof.y - 0.07;
  const acrossAt = (y, z, halfWidth, bow) =>
    [-1, -0.5, 0, 0.5, 1].map((share) => [
      share * halfWidth,
      y,
      z + bow * (1 - share ** 2)
    ]);
  const windscreen = loft([
    acrossAt(windows.y, windows.front, 0.71, -0.09),
    acrossAt(topY + 0.03, roof.front, 0.57, -0.05)
  ]);
  const backWindow = loft([
    acrossAt(windows.y, windows.rear, 0.68, 0.05).reverse(),
    acrossAt(topY + 0.02, roof.rear, 0.56, 0.03).reverse()
  ]);
  const sides = SIDES.map((side) => {
    const rows = [
      [windows.front + 0.04, windows.rear - 0.03].map((z) => [
        side * 0.735,
        windows.y,
        z
      ]),
      [roof.front, roof.rear].map((z) => [side * 0.59, topY, z])
    ];
    return loft(side > 0 ? rows : rows.map((row) => row.reverse()));
  });
  return [
    reflectSky(windscreen, 1.6, 4.5),
    reflectSky(backWindow, 1.2, 3.2),
    ...sides.map((side) => reflectSky(side, 0.9, 2.4))
  ];
}

// Roof panel, curving down slightly at each end.
function createRoof({ roof }, isNear) {
  const middle = lerp(roof.front, roof.rear, 0.4);
  const slices = [
    [roof.front - 0.03, roof.y - 0.045],
    ...(isNear ? [[roof.front + 0.2, roof.y - 0.008]] : []),
    [middle, roof.y],
    ...(isNear ? [[roof.rear - 0.2, roof.y - 0.015]] : []),
    [roof.rear + 0.05, roof.y - 0.055]
  ];
  return loft(
    slices.map(([z, y]) => [
      [-0.61, y - 0.045, z],
      [-0.54, y - 0.005, z],
      [0, y + 0.012, z],
      [0.54, y - 0.005, z],
      [0.61, y - 0.045, z]
    ])
  );
}

// Flat painted post that wraps around a corner of the windows. `bottom` and `top` each list its
// three points on the right-hand side of the car.
function createCornerPost(bottom, top, side) {
  const rows = [bottom, top].map((row) => row.map(([x, y, z]) => [side * x, y, z]));
  return loft(side > 0 ? rows : rows.map((row) => row.reverse()));
}

// Posts holding up the roof: painted ones at the corners, black ones between the doors.
function createPillars({ windows, roof }) {
  const topY = roof.y - 0.06;
  const baseY = windows.y - 0.01;
  const middle = lerp(roof.front, roof.rear, 0.42);
  return {
    body: SIDES.flatMap((side) => [
      createCornerPost(
        [
          [0.65, baseY, windows.front - 0.035],
          [0.74, baseY, windows.front - 0.01],
          [0.745, baseY, windows.front + 0.13]
        ],
        [
          [0.52, topY + 0.03, roof.front - 0.03],
          [0.595, topY, roof.front - 0.01],
          [0.6, topY, roof.front + 0.05]
        ],
        side
      ),
      createCornerPost(
        [
          [0.745, baseY, windows.rear - 0.3],
          [0.74, baseY, windows.rear + 0.01],
          [0.6, baseY, windows.rear + 0.04]
        ],
        [
          [0.6, topY, roof.rear - 0.14],
          [0.595, topY, roof.rear + 0.01],
          [0.5, topY + 0.02, roof.rear + 0.03]
        ],
        side
      )
    ]),
    dark: SIDES.map((side) =>
      pole([side * 0.712, windows.y, middle], [side * 0.568, topY, middle], 0.036)
    )
  };
}

// Faces outwards on the side given: a tyre, a dark wheel and five spokes.
function createWheel(radius, side) {
  const tread = [
    [radius * 0.66, -0.1],
    [radius * 0.93, -0.105],
    [radius, -0.07],
    [radius, 0.07],
    [radius * 0.93, 0.105],
    [radius * 0.66, 0.1]
  ].map(([out, across]) => new THREE.Vector2(out, across));
  const face = (geometry, out) =>
    geometry.rotateY((side * Math.PI) / 2).translate(side * out, 0, 0);
  return {
    tyre: [new THREE.LatheGeometry(tread, 16).rotateZ(Math.PI / 2)],
    dark: [face(new THREE.CircleGeometry(radius * 0.68, 14), 0.07)],
    rim: [
      face(new THREE.RingGeometry(radius * 0.6, radius * 0.69, 16), 0.092),
      face(new THREE.CircleGeometry(radius * 0.17, 8), 0.09),
      ...Array.from({ length: 5 }, (_, i) =>
        face(
          new THREE.PlaneGeometry(radius * 0.17, radius * 0.62)
            .translate(0, radius * 0.33, 0)
            .rotateZ((i / 5) * Math.PI * 2),
          0.085
        )
      )
    ]
  };
}

// All four wheels, with the front ones turned by `steering` radians.
function createWheels({ axles, wheelRadius }, steering) {
  return SIDES.flatMap((side) =>
    axles.map((z, i) => {
      const wheel = createWheel(wheelRadius, side);
      for (const geometry of Object.values(wheel).flat()) {
        geometry.rotateY(i === 0 ? steering : 0).translate(side * 0.7, wheelRadius, z);
      }
      return wheel;
    })
  );
}

// Thin upright gap on the side of the car, following its curve.
function createDoorGap(shape, side, z) {
  const section = createSection(shape, z, false).slice(-4);
  const rows = section
    .reverse()
    .map(([x, y]) => [-0.005, 0.005].map((wide) => [side * (x + 0.004), y, z + wide]));
  return loft(side > 0 ? rows : rows.map((row) => row.reverse()));
}

// Things on the doors and roof, plus the black underside seen through the wheel arches.
function createFittings(shape) {
  const { axles, windows, roof, wheelRadius } = shape;
  const middle = lerp(roof.front, roof.rear, 0.42);
  const lastDoor = axles[1] - wheelRadius - 0.02;
  const mirrorZ = windows.front + 0.3;
  return {
    body: SIDES.map((side) =>
      new THREE.SphereGeometry(1, 7, 5)
        .scale(0.1, 0.07, 0.055)
        .translate(side * 0.88, windows.y + 0.07, mirrorZ)
    ),
    dark: [
      box(1.36, 0.42, axles[1] - axles[0] + 0.9, 0, 0.37, (axles[0] + axles[1]) / 2),
      ...SIDES.flatMap((side) => [
        ...[windows.front + 0.16, middle, lastDoor].map((z) =>
          createDoorGap(shape, side, z)
        ),
        box(0.03, 0.08, lastDoor - axles[0] - wheelRadius, side * 0.8, 0.22, 0.02),
        // Mirror stalk and wiper.
        box(0.12, 0.03, 0.04, side * 0.78, windows.y + 0.04, mirrorZ)
      ]),
      ...[-0.42, 0.12].map((x) =>
        pole(
          [x, windows.y + 0.02, windows.front - 0.08],
          [x + 0.42, windows.y + 0.1, windows.front + 0.0],
          0.008
        )
      ),
      pole(
        [0, roof.y - 0.02, roof.rear - 0.15],
        [0, roof.y + 0.16, roof.rear - 0.02],
        0.006
      )
    ],
    chrome: SIDES.flatMap((side) =>
      [middle - 0.14, lastDoor - 0.12].map((z) =>
        box(0.025, 0.025, 0.14, side * 0.825, windows.y - 0.17, z)
      )
    )
  };
}

// Range made shorter by `margin` at both ends.
const shrink = ([from, to], margin) => [from + margin, to - margin];

// Lamps, grille, bumpers and number plates.
function createFaces(shape) {
  const { grille, headlamp, tailLamp, bumperTop } = shape;
  return {
    lamp: [
      ...createPatchPair(
        shape,
        true,
        shrink(headlamp.x, 0.035),
        shrink(headlamp.y, 0.022),
        {
          lift: 0.022
        }
      ),
      // Reversing lamps, low in each tail lamp.
      ...createPatchPair(
        shape,
        false,
        shrink(tailLamp.x, 0.03),
        [tailLamp.y[0] + 0.02, tailLamp.y[0] + 0.06],
        { lift: 0.022 }
      )
    ],
    tailLamp: createPatchPair(shape, false, tailLamp.x, tailLamp.y),
    indicator: createPatchPair(shape, true, [0.5, 0.6], [0.36, 0.41]),
    dark: [
      ...createPatchPair(shape, true, headlamp.x, headlamp.y),
      createPatch(shape, true, [-grille.halfWidth, grille.halfWidth], grille.y, {
        columns: 4
      }),
      createPatch(shape, true, [-0.46, 0.46], [0.24, 0.35], { columns: 4 }),
      createPatch(shape, false, [-0.62, 0.62], [0.23, 0.34], { columns: 4 }),
      // Gap between the bumper and the boot lid.
      createPatch(shape, false, [-0.62, 0.62], [bumperTop, bumperTop + 0.012], {
        columns: 4
      })
    ],
    chrome: [
      createPatch(
        shape,
        true,
        [-grille.halfWidth, grille.halfWidth],
        [grille.y[1], grille.y[1] + 0.015],
        { columns: 4 }
      )
    ],
    plate: [true, false].map((isFront) =>
      box(
        0.46,
        0.1,
        0.02,
        0,
        isFront ? 0.43 : bumperTop + 0.1,
        isFront ? shape.front - 0.01 : shape.rear + 0.005
      )
    )
  };
}

// Rails along the roof of taller cars.
function createRoofRails({ roof }) {
  return SIDES.map((side) =>
    pole(
      [side * 0.55, roof.y + 0.03, roof.front + 0.25],
      [side * 0.55, roof.y + 0.02, roof.rear - 0.15],
      0.016
    )
  );
}

// Keeps only the painted and polished parts, or only the others.
function chooseFinish(parts, isShiny) {
  return parts.map((part) =>
    Object.fromEntries(
      Object.entries(part).filter(([name]) => SHINY.includes(name) === isShiny)
    )
  );
}

// Merges parts into a shiny mesh and a dull one, over a soft shadow. Every level of detail uses
// this, so a car keeps its look when it swaps.
function assembleCar(parts, colour) {
  const colours = { ...COLOURS, body: colour };
  const car = new THREE.Group();
  car.add(
    ...mergeColoured(colours, chooseFinish(parts, true), 0.25).children,
    ...mergeColoured(colours, chooseFinish(parts, false), 0.8).children,
    createContactShadow(2.5, 4.9, { y: 0.045, strength: 0.75 })
  );
  return car;
}

// Parked car facing -z. `shape` names one of CAR_SHAPES.
export function createCar({ shape: shapeName, colour, steering }) {
  const shape = CAR_SHAPES[shapeName];
  const parts = [
    { body: [...createBody(shape, true), createRoof(shape, true)] },
    { glass: createWindows(shape) },
    createPillars(shape),
    createFittings(shape),
    createFaces(shape),
    ...createWheels(shape, steering)
  ];
  if (shape.hasRoofRails) parts.push({ dark: createRoofRails(shape) });
  return assembleCar(parts, colour);
}

// The same outline with far fewer triangles, for cars down the street.
export function createDistantCar({ shape: shapeName, colour }) {
  const shape = CAR_SHAPES[shapeName];
  const { axles, wheelRadius, headlamp, tailLamp } = shape;
  const car = {
    body: [...createBody(shape, false), createRoof(shape, false)],
    glass: createWindows(shape),
    tyre: axles.map((z) =>
      new THREE.CylinderGeometry(wheelRadius, wheelRadius, 1.68, 7)
        .rotateZ(Math.PI / 2)
        .translate(0, wheelRadius, z)
    ),
    lamp: createPatchPair(shape, true, headlamp.x, headlamp.y),
    tailLamp: createPatchPair(shape, false, tailLamp.x, tailLamp.y)
  };
  return assembleCar([car, createPillars(shape)], colour);
}
