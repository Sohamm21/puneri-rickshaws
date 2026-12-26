import * as THREE from 'three';
import { RICKSHAW as R } from '../../shared/config.js';
import { createDriver } from './driver.js';
import { arch, box, disc, limb, loft, mergeParts, sidePanel, sphere, tube, wrap } from './geometry.js';

const FRONT_WHEEL_Z = -R.wheelbase / 2;
const REAR_WHEEL_Z = R.wheelbase / 2;
const REAR_WHEEL_X = 0.55;
const SIDE_X = 0.62;

const surface = (color, roughness, extra) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function createMaterials() {
  return {
    paint: surface(0x15171a, 0.3, { side: THREE.DoubleSide }),
    hood: surface(0xe69500, 0.8, { side: THREE.DoubleSide }),
    trim: surface(0x24262a, 0.8, { side: THREE.DoubleSide }),
    seat: surface(0x6d1f1f, 0.6),
    chrome: surface(0xd0d3d6, 0.25, { metalness: 0.9 }),
    lamp: surface(0xfff6d8, 0.2, { emissive: 0x6b5f3a }),
    red: surface(0xc01818, 0.3, { emissive: 0x3a0000 }),
    amber: surface(0xff8a00, 0.3, { emissive: 0x3a1c00 }),
    glass: surface(0xbfd9e3, 0.05, {
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  };
}

function rearSideShape() {
  const shape = new THREE.Shape();
  const archRadius = 0.27;
  const archAngle = Math.asin((0.3 - R.wheelRadius) / archRadius);
  shape.moveTo(0.14, 0.3);
  shape.absarc(REAR_WHEEL_Z, R.wheelRadius, archRadius, Math.PI - archAngle, archAngle, true);
  shape.lineTo(1.27, 0.84);
  shape.lineTo(0.42, 0.84);
  shape.quadraticCurveTo(0.16, 0.82, 0.14, 0.52);
  shape.closePath();
  return shape;
}

function hoodSideShape() {
  const shape = new THREE.Shape();
  shape.moveTo(0.78, 0.82);
  shape.lineTo(1.2, 0.82);
  shape.lineTo(1.2, 1.56);
  shape.lineTo(0.42, 1.56);
  shape.quadraticCurveTo(0.74, 1.4, 0.78, 0.82);
  return shape;
}

function createRoof() {
  const profile = arch(0.5);
  // [z, half width, edge height, top height]
  const ribs = [
    [-0.84, 0.56, 1.5, 1.55],
    [-0.76, 0.58, 1.48, 1.62],
    [-0.45, 0.61, 1.46, 1.69],
    [0.1, 0.63, 1.46, 1.73],
    [0.7, 0.63, 1.46, 1.73],
    [1.05, 0.63, 1.46, 1.69],
    [1.2, 0.62, 1.46, 1.61],
    [1.27, 0.6, 1.46, 1.5]
  ];
  return loft(
    ribs.map(([z, halfWidth, edge, top]) =>
      profile.map(([u, v]) => [u * halfWidth, edge + (top - edge) * v, z])
    )
  );
}

function createBody(m) {
  const paint = [
    // Front cowl, narrow over the wheel and widening up to the windscreen.
    wrap(
      [
        [0.46, 0.3, -0.72, -1.12],
        [0.52, 0.36, -0.7, -1.2],
        [0.66, 0.45, -0.68, -1.23],
        [0.82, 0.53, -0.66, -1.18],
        [0.95, 0.57, -0.64, -1.08],
        [1.0, 0.57, -0.64, -1.02]
      ],
      0.62
    ),
    // Rear engine cover.
    wrap(
      [
        [0.34, 0.6, 1.2, 1.25],
        [0.42, SIDE_X, 1.2, 1.29],
        [0.78, SIDE_X, 1.2, 1.3],
        [0.86, SIDE_X, 1.2, 1.27]
      ],
      0.45
    ),
    box(1.02, 0.66, 0.04, 0, 0.62, -0.68),
    box(1.22, 0.06, 1.95, 0, 0.31, 0.28)
  ];

  const hood = [
    createRoof(),
    wrap(
      [
        [0.83, SIDE_X, 1.05, 1.28],
        [1.2, SIDE_X, 1.05, 1.29],
        [1.46, SIDE_X, 1.05, 1.28],
        [1.52, 0.61, 1.05, 1.26]
      ],
      0.45
    )
  ];

  const trim = [
    limb([-0.55, 1.0, -1.0], [0.55, 1.0, -1.0], 0.018).translate(0, 0, 0.03),
    limb([-0.3, 1.0, -0.6], [0.3, 1.0, -0.6], 0.018),
    limb([0, 0.4, -0.85], [0, 1.0, -0.61], 0.03),
    box(0.16, 0.13, 0.1, 0.36, 1.08, -0.74),
    // Dashboard, closing the top of the cowl.
    wrap([[0.985, 0.56, -0.64, -1.01], [0.99, 0.01, -0.64, -0.65]], 0.62),
    box(0.52, 0.2, 0.02, 0, 1.2, 1.285),
    box(1.1, 0.07, 0.07, 0, 0.36, 1.29),
    limb([-0.18, 1.02, -1.04], [0.12, 1.3, -0.9], 0.008),
    // Partition between driver and passengers.
    limb([-0.59, 0.98, 0.43], [0.59, 0.98, 0.43], 0.02)
  ];
  for (let i = 0; i < 4; i++) {
    trim.push(box(0.5, 0.018, 0.02, 0, 0.45 + i * 0.045, 1.3));
  }

  const seat = [
    box(1.08, 0.14, 0.5, 0, 0.6, 0.72),
    box(1.08, 0.5, 0.12, 0, 0.92, 1.0).translate(0, 0, 0.02),
    box(0.5, 0.12, 0.34, 0, 0.62, -0.16)
  ];
  trim.push(box(0.4, 0.24, 0.26, 0, 0.45, -0.16), box(1.06, 0.22, 0.42, 0, 0.43, 0.74));

  const chrome = [
    disc(0.115, 0.06, 0, 0.74, -1.22),
    tube([[-0.36, 0.5, -1.02], [-0.26, 0.48, -1.24], [0, 0.48, -1.29], [0.26, 0.48, -1.24], [0.36, 0.5, -1.02]], 0.016)
  ];
  const lamp = [disc(0.095, 0.03, 0, 0.74, -1.25)];
  const red = [];
  const amber = [];

  for (const side of [-1, 1]) {
    paint.push(sidePanel(rearSideShape(), 0.03, side * (SIDE_X - 0.01)));
    hood.push(
      sidePanel(hoodSideShape(), 0.02, side * (SIDE_X - 0.01)),
      // Yellow line along the black body.
      box(0.006, 0.03, 0.8, side * (SIDE_X + 0.009), 0.76, 0.82)
    );
    trim.push(
      limb([side * 0.555, 1.0, -0.72], [side * 0.55, 1.5, -0.66], 0.022),
      limb([side * 0.59, 0.84, 0.44], [side * 0.59, 1.5, 0.4], 0.018),
      tube([[side * 0.57, 1.5, -0.8], [side * 0.62, 1.46, -0.4], [side * 0.635, 1.46, 0.3], [side * 0.635, 1.46, 0.9]], 0.014),
      limb([side * 0.56, 1.02, -0.78], [side * 0.72, 1.14, -0.84], 0.01),
      box(0.13, 0.1, 0.025, side * 0.75, 1.17, -0.84)
    );
    chrome.push(box(0.11, 0.08, 0.006, side * 0.75, 1.17, -0.825));
    red.push(box(0.09, 0.13, 0.03, side * 0.5, 0.68, 1.285));
    amber.push(
      box(0.09, 0.06, 0.03, side * 0.5, 0.57, 1.285),
      sphere(0.035, side * 0.36, 0.78, -1.13)
    );
  }

  const glass = [
    wrap(
      [
        [1.0, 0.55, -0.68, -1.02],
        [1.53, 0.54, -0.66, -0.82]
      ],
      0.62
    )
  ];

  return mergeParts([
    [m.paint, paint],
    [m.hood, hood],
    [m.trim, trim],
    [m.seat, seat],
    [m.chrome, chrome],
    [m.lamp, lamp],
    [m.red, red],
    [m.amber, amber],
    [m.glass, glass]
  ]);
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createNumberPlate() {
  const map = canvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = '#f5c400';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MH 12 PR 0000', 128, 34, 236);
  });
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.11),
    new THREE.MeshStandardMaterial({ map, roughness: 0.6 })
  );
  plate.position.set(0, 0.72, 1.315);
  return plate;
}

function createGroundShadow() {
  const map = canvasTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 20, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,0.6)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 3.5).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  );
  shadow.position.y = 0.02;
  return shadow;
}

function createWheel(m) {
  const tyre = new THREE.TorusGeometry(R.wheelRadius - 0.05, 0.05, 8, 22)
    .rotateY(Math.PI / 2)
    .scale(1.2, 1, 1);
  const rim = new THREE.CylinderGeometry(0.13, 0.13, 0.07, 18).rotateZ(Math.PI / 2);
  const hub = [new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10).rotateZ(Math.PI / 2)];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    hub.push(box(0.085, 0.03, 0.03, 0, Math.sin(angle) * 0.085, Math.cos(angle) * 0.085));
  }
  return mergeParts([
    [m.trim, [tyre, ...hub]],
    [m.chrome, [rim]]
  ]);
}

function createMudguard(m) {
  const rows = Array.from({ length: 11 }, (_, i) => {
    const angle = 0.25 + (i / 10) * (Math.PI - 0.6);
    return arch(0.7, 8).map(([u, v]) => {
      const radius = R.wheelRadius + 0.015 + v * 0.03;
      return [u * 0.085, Math.sin(angle) * radius, -Math.cos(angle) * radius];
    });
  });
  return new THREE.Mesh(loft(rows), m.paint);
}

export function createRickshawModel() {
  const materials = createMaterials();
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  chassis.add(createBody(materials), createNumberPlate(), createDriver());
  root.add(createGroundShadow(), chassis);

  function addWheel(x, z) {
    const mount = new THREE.Group();
    mount.position.set(x, R.wheelRadius, z);
    const wheel = createWheel(materials);
    mount.add(wheel);
    chassis.add(mount);
    return { mount, wheel };
  }

  const front = addWheel(0, FRONT_WHEEL_Z);
  front.mount.add(createMudguard(materials));
  const wheels = [
    front,
    addWheel(-REAR_WHEEL_X, REAR_WHEEL_Z),
    addWheel(REAR_WHEEL_X, REAR_WHEEL_Z)
  ];

  const pivot = new THREE.Vector3(0, 0, FRONT_WHEEL_Z);
  const axis = new THREE.Vector3();

  // Rolls about the line from the front wheel to the outer rear wheel, so both stay on the road.
  function applyTilt(tilt) {
    axis.set(Math.sign(tilt) * REAR_WHEEL_X, 0, R.wheelbase).normalize();
    chassis.quaternion.setFromAxisAngle(axis, -tilt);
    chassis.position.copy(pivot).applyQuaternion(chassis.quaternion).negate().add(pivot);
  }

  function update(state, dt) {
    root.position.set(state.x, state.y, state.z);
    root.rotation.y = state.yaw;
    applyTilt(state.tilt);
    front.mount.rotation.y = state.steer * 0.5;
    for (const { wheel } of wheels) {
      wheel.rotation.x -= (state.speed / R.wheelRadius) * dt;
    }
  }

  return { root, update };
}
