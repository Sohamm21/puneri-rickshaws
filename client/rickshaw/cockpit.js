import * as THREE from 'three';
import { angleDifference } from '../../shared/math.js';
import { limb, mergeParts, tube } from '../geometry.js';
import { createCabin } from './cabin.js';
import { createDashboard, METAL_TOP } from './dashboard.js';
import { createPrintMaterial } from './dials.js';
import { createFareCard } from './fareCard.js';
import { createMirror, createWiper } from './front.js';
import { FRONT } from './frontShape.js';
import { createHandlebar } from './handlebar.js';
import { createHood } from './hood.js';
import { createSootyGlass } from './sootyGlass.js';

// What the driver sees around him. It stands in for the parts of the body that would hide the road
// or lie below the picture. All sizes are in metres. x is right, y is up and -z is the front.

const SIDES = [-1, 1];
const { smoothstep } = THREE.MathUtils;
// How much higher the front of the roof is, so that it stays out of the view of the road.
const ROOF_LIFT = 0.1;
// Just inside the glass, for sootyGlass.js.
const GLASS = {
  bottom: { y: METAL_TOP - 0.03, halfWidth: 0.545, side: 0.9, middle: 1.03 },
  top: { y: FRONT.topY + ROOF_LIFT - 0.01, halfWidth: 0.53, side: 0.85, middle: 0.98 }
};
// At the far right against the windscreen post, so that the glass stays free.
const FARE_CARD_PLACE = [0.495, FRONT.topY + ROOF_LIFT - 0.02, -0.78];
// Parts of the body that are not drawn from inside, but still throw their shadows.
const REPLACED = ['yellow', 'hood', 'trim', 'chrome'];

// Slim posts beside the windscreen and a slim edge above it.
function createFrame() {
  const topY = FRONT.topY + ROOF_LIFT - 0.012;
  const corner = (side) => [side * 0.535, topY, -0.85];
  return [
    ...SIDES.map((side) =>
      limb([side * 0.548, METAL_TOP - 0.035, -0.9], corner(side), 0.017)
    ),
    tube(
      [
        corner(-1),
        [-0.45, topY, -0.955],
        [0, topY, -0.985],
        [0.45, topY, -0.955],
        corner(1)
      ],
      0.016
    )
  ];
}

// Raises the front of a piece of the hood, without a step to the rest of it.
function liftFront(geometry) {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const share = smoothstep(y, 1.3, 1.5) * smoothstep(-position.getZ(i), -0.1, 0.7);
    position.setY(i, y + ROOF_LIFT * share);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// The hood with more room at the front.
function createRoomyHood() {
  return createHood().map((part) =>
    Object.fromEntries(
      Object.entries(part).map(([name, geometries]) => [name, geometries.map(liftFront)])
    )
  );
}

// The view from the driver's seat. `outside` are the materials of the body.
export function createCockpit(outside) {
  const materials = Object.fromEntries(
    REPLACED.map((name) => [name, outside[name].clone()])
  );
  const surroundings = mergeParts(materials, [
    createCabin(),
    ...createRoomyHood(),
    ...SIDES.map(createMirror),
    {
      trim: [
        ...createFrame(),
        createWiper().translate(0, -0.03, 0),
        ...SIDES.map((side) =>
          limb([side * 0.565, 1.16, -0.74], [side * 0.555, 1.0, -0.74], 0.011)
        )
      ]
    }
  ]);
  const print = createPrintMaterial();
  const handlebar = createHandlebar(print);
  const dashboard = createDashboard(print);
  const fareCard = createFareCard(FARE_CARD_PLACE);
  const soot = createSootyGlass(GLASS);
  // What takes the paint of the auto along, for look.js.
  const painted = [handlebar.painted, dashboard.painted];
  const group = new THREE.Group().add(
    surroundings,
    soot.mesh,
    handlebar.group,
    dashboard.group,
    fareCard.group
  );
  group.visible = false;
  let lastYaw = 0;

  // Swaps the body for the cockpit, or back.
  function setVisible(isVisible) {
    group.visible = isVisible;
    outside.glass.visible = !isVisible;
    for (const name of REPLACED) {
      outside[name].colorWrite = !isVisible;
      outside[name].depthWrite = !isVisible;
    }
  }

  // Shows the speed in metres per second and the `bar` as in handlebar.js, and lets the fare card swing.
  function update({ speed, yaw }, bar, dt) {
    dashboard.showSpeed(speed);
    handlebar.update(bar);
    const turnRate = dt > 0 ? -angleDifference(lastYaw, yaw) / dt : 0;
    lastYaw = yaw;
    fareCard.update(speed, turnRate, dt);
  }

  return { group, materials, painted, setVisible, update, setSoot: soot.show };
}
