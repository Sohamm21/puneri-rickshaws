import { RICKSHAW } from '../../shared/config.js';
import { lerp } from '../../shared/math.js';
import { box, curvedPanel, cushion, limb, quarterCircle, tube } from '../geometry.js';
import { createWheelArch } from './wheels.js';

// All sizes are in metres. x is right, y is up and -z is the front.
const SIDE_X = 0.62;
const SIDES = [-1, 1];
const THIN = { capSegments: 1, sides: 6 };
// Bars between the driver and the passengers.
const PARTITION_Z = 0.06;
const REAR_WHEEL_Z = RICKSHAW.wheelbase / 2;
const ARCH_RADIUS = 0.285;
const PANEL = { front: 0.6, back: 1.16, floorY: 0.3, topY: 0.84 };
const DOOR = { front: 0.1, back: 0.585, floorY: 0.33, topY: 0.74 };

// Pressed panel on one side whose edges roll inwards. `getBottom(z)` is its lower edge.
function createPressedPanel(side, { front, back, topY }, getBottom, [columns, rows]) {
  const edgeRadius = 0.05;
  return curvedPanel(
    (along, up) => {
      const z = lerp(front, back, along);
      const bottom = getBottom(z);
      const top = topY - 0.08 * (1 - quarterCircle(z - front, 0.08));
      const y = lerp(bottom, top, up);
      const edgeDistance = Math.min(y - bottom, top - y, z - front);
      const inset = edgeRadius * (1 - quarterCircle(edgeDistance, edgeRadius));
      return { x: side * (SIDE_X - inset + 0.01 * Math.sin(up * Math.PI)), y, z };
    },
    columns,
    rows
  );
}

// Lower side beside the back seat, cut out over the wheel, with ribs pressed into it.
export function createPassengerPanel(side) {
  const getBottom = (z) => {
    const height = Math.sqrt(Math.max(0, ARCH_RADIUS ** 2 - (z - REAR_WHEEL_Z) ** 2));
    return Math.max(PANEL.floorY, height > 0 ? RICKSHAW.wheelRadius + height : 0);
  };
  const ribs = [0.6, 0.68, 0.76].map((y) =>
    limb([side * 0.627, y, 0.68], [side * 0.627, y, 1.14], 0.009, THIN)
  );
  return [createPressedPanel(side, PANEL, getBottom, [28, 10]), ...ribs];
}

// Low door that keeps passengers from getting out on the traffic side.
function createDoor() {
  const ribs = [0.45, 0.6].map((y) =>
    limb([0.627, y, 0.18], [0.627, y, 0.51], 0.009, THIN)
  );
  return [createPressedPanel(1, DOOR, () => DOOR.floorY, [14, 12]), ...ribs];
}

// Rounded edge running along the floor and up the front of the driver's doorway.
function createSill(side) {
  return tube(
    [
      [side * 0.58, 0.31, 0.74],
      [side * 0.59, 0.31, 0.3],
      [side * 0.58, 0.31, -0.45],
      [side * 0.555, 0.34, -0.62],
      [side * 0.56, 0.55, -0.66],
      [side * 0.575, 0.98, -0.66]
    ],
    0.024
  );
}

// Thin bars that hold up the roof, and rails to hold on to.
function createBars() {
  const rails = [0.7, 0.98, 1.3].map((y) =>
    limb([-0.59, y, PARTITION_Z], [0.59, y, PARTITION_Z], 0.012, THIN)
  );
  const uprights = SIDES.flatMap((side) => [
    limb(
      [side * 0.595, 0.33, PARTITION_Z],
      [side * 0.595, 1.52, PARTITION_Z],
      0.014,
      THIN
    ),
    limb([side * 0.595, 0.8, 0.56], [side * 0.595, 1.5, 0.56], 0.011, THIN),
    limb([side * 0.595, 1.3, PARTITION_Z], [side * 0.595, 1.3, 0.56], 0.01, THIN)
  ]);
  return [...rails, ...uprights];
}

// Controls and front posts as seen from outside. The driver himself sees cockpit.js instead.
export function createControls() {
  const handlebar = limb([-0.3, 1.0, -0.6], [0.3, 1.0, -0.6], 0.018);
  const steeringColumn = limb([0, 0.4, -0.85], [0, 1.0, -0.61], 0.03);
  const fareMeter = box(0.16, 0.13, 0.1, 0.36, 1.08, -0.76);
  const posts = SIDES.map((side) =>
    limb([side * 0.565, 0.98, -0.655], [side * 0.56, 1.57, -0.655], 0.018, THIN)
  );
  return { trim: [handlebar, steeringColumn, fareMeter, ...posts] };
}

// The open middle of the rickshaw: floor, side panels, bars and seats.
export function createCabin() {
  return {
    paint: [
      ...createDoor(),
      ...SIDES.flatMap((side) => [
        ...createPassengerPanel(side),
        createSill(side),
        createWheelArch({
          radius: ARCH_RADIUS,
          halfWidth: 0.05,
          from: 0.1,
          to: Math.PI - 0.55
        }).translate(side * 0.625, RICKSHAW.wheelRadius, REAR_WHEEL_Z)
      ])
    ],
    trim: [
      box(1.18, 0.05, 1.38, 0, 0.31, 0.04),
      ...createBars(),
      box(0.4, 0.24, 0.26, 0, 0.45, -0.16),
      box(0.94, 0.22, 0.38, 0, 0.43, 0.87)
    ],
    seat: [
      cushion(0.5, 0.12, 0.34, 0, 0.62, -0.16),
      cushion(0.46, 0.2, 0.1, 0, 0.8, 0.1),
      cushion(1.08, 0.14, 0.46, 0, 0.6, 0.86),
      cushion(1.08, 0.36, 0.12, 0, 0.84, 1.12)
    ]
  };
}
