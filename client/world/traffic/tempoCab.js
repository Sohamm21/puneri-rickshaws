import * as THREE from 'three';
import { box } from '../../geometry.js';
import { createArches, createSurfaceShell } from '../street/carBody.js';
import { createPair, createPlacer, createTrim } from '../street/carBuild.js';
import { createGrilles } from '../street/carFittings.js';
import { createLamp, createLampPlacer } from '../street/carLamps.js';
import { pole } from '../street/pole.js';
import { DOOR_HANDLE, listWindscreen } from './tempoCabPaint.js';
import { CAB, HEAD_LAMP, ROOF_ROW, TEMPO } from './tempoShape.js';

const { surface, relief, atlas } = TEMPO;
// Columns and rows of the bodywork, as in carBody.js. The picture changes at the edges between the nose, the sides
// and the back.
const NOSE_EDGE = 2 / 3;
const GLASS_EDGE = 5 / 6;
const BACK_EDGE = 7 / 3;
const BELT_ROW = 7;
const COLUMNS = {
  near: [0, 0.17, 0.34, 0.5, NOSE_EDGE, GLASS_EDGE, 1, 2, BACK_EDGE, 3],
  middle: [0, 0.34, NOSE_EDGE, GLASS_EDGE, 1, 2, BACK_EDGE, 3],
  far: [0, NOSE_EDGE, GLASS_EDGE, 1, 2, BACK_EDGE, 3]
};
const ARCH_STEPS = {
  near: [-1.03, -0.98, -0.84, -0.48, 0, 0.48, 0.84, 0.98, 1.03],
  middle: [-1.03, -0.98, -0.72, 0, 0.72, 0.98, 1.03],
  far: []
};
const ARCH_HEIGHT = 0.45;
const ROWS = {
  near: [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
  middle: [0, 1, 3, 5, 7, 8, 10, 12, 13, 14, 16],
  far: [0, 3, 6, 8, 12, 13, 14, 16]
};
const sort = (values) => [...new Set(values)].sort((a, b) => a - b);

// Which part of the picture shows a piece of the cab.
function chooseRegion(column, row) {
  const at = Math.abs(column);
  if (row > ROOF_ROW) return 'roof';
  if (at < (row > BELT_ROW ? GLASS_EDGE : NOSE_EDGE)) return 'front';
  return at > BACK_EDGE ? 'back' : 'side';
}

// Where a point of the cab lies in a part of the picture.
function toPicture(region, [x, y, z]) {
  if (region === 'side') return atlas.getUv(region, z, y);
  // Below the window the back is plain.
  if (region === 'back') return atlas.getUv(region, Math.abs(x), Math.max(0.62, y));
  if (region === 'roof') return atlas.getUv(region, z, Math.abs(x));
  return atlas.getUv(region, Math.abs(x), y);
}

// The bodywork of the cab in one piece.
function createCabShell(detail) {
  const arch = ARCH_STEPS[detail].map((step) =>
    surface.findColumn(CAB.axles[0] + step * surface.archRadius, ARCH_HEIGHT)
  );
  const step =
    detail === 'near' ? [CAB.bumperTop, CAB.bumperTop + 0.012].map(surface.findRow) : [];
  return createSurfaceShell({
    surface,
    relief,
    columns: sort([...COLUMNS[detail], ...arch]),
    rows: sort([...ROWS[detail], ...step]),
    detail,
    chooseRegion,
    toPicture
  });
}

// The rubber round the windscreen, which stands out of the bodywork.
function createSeal(place) {
  const right = listWindscreen();
  const [, foot] = right[0];
  const [, head] = right.at(-1);
  const inPlace = ([x, y]) => {
    const column = surface.findEndColumn(Math.abs(x), y);
    return [x < 0 ? -column : column, y];
  };
  const across = [0.45, 0.2, 0, -0.2, -0.45];
  const loop = [
    ...right,
    ...across.map((x) => [x, head + 0.008]),
    ...right.toReversed().map(([x, y]) => [-x, y]),
    ...across.toReversed().map((x) => [x, foot])
  ];
  return createTrim(place, loop.map(inPlace), {
    width: 0.03,
    rise: 0.013,
    isClosed: true
  });
}

// Two wipers that rest at the foot of the windscreen, each an arm with a blade.
function createWipers(place) {
  const y = CAB.belt;
  return [
    [-0.42, 0.1],
    [0.12, 0.62]
  ].flatMap(([from, to]) => {
    const [foot, tip] = [place(from, y, 0.02), place(to, y + 0.1, 0.022)];
    const elbow = place((from + to) / 2, y + 0.085, 0.03);
    const [start, end] = [
      place(from + 0.16, y + 0.05, 0.018),
      place(to + 0.08, y + 0.12, 0.018)
    ];
    return [
      pole(foot, elbow, 0.008, 0.006),
      pole(elbow, tip, 0.006),
      pole(start, end, 0.0055)
    ];
  });
}

// A flat plate with round corners, `size` metres wide and high, whose front is at z = 0.
function createRoundPlate([width, height], thickness, radius) {
  const shape = new THREE.Shape();
  const [x, y] = [width / 2, height / 2];
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y);
  shape.quadraticCurveTo(x, -y, x, -y + radius);
  shape.lineTo(x, y - radius);
  shape.quadraticCurveTo(x, y, x - radius, y);
  shape.lineTo(-x + radius, y);
  shape.quadraticCurveTo(-x, y, -x, y - radius);
  shape.lineTo(-x, -y + radius);
  shape.quadraticCurveTo(-x, -y, -x + radius, -y);
  const plate = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    curveSegments: 2,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  // Mirroring a part needs an index.
  return plate.setIndex(
    [...plate.attributes.position.array.keys()].slice(0, plate.attributes.position.count)
  );
}

// The tall mirror on the right, on two arms that hold it away from the door.
function createMirror(detail) {
  const [x, y, z] = [0.835, 1.24, -1.47];
  const [doorX] = surface.getPoint(1.1, 1.05);
  const size = [0.125, 0.215];
  const housing =
    detail === 'near'
      ? createRoundPlate(size, 0.03, 0.03)
      : new THREE.BoxGeometry(0.135, 0.225, 0.04);
  const glass = new THREE.PlaneGeometry(size[0] - 0.012, size[1] - 0.012);
  return {
    housing: housing.rotateY(-0.12).translate(x, y, z),
    glass: glass.rotateY(-0.12).translate(x - 0.004, y, z + 0.0405),
    arms: [
      pole([doorX - 0.01, 1.06, -1.42], [x, 1.16, z + 0.012], 0.009),
      pole([doorX - 0.035, 1.3, -1.29], [x, 1.32, z + 0.012], 0.009),
      pole([x, 1.12, z + 0.012], [x, 1.36, z + 0.012], 0.008)
    ]
  };
}

// The gutter that keeps rain away from the door.
function createGutter(place) {
  const y = CAB.glassTop + 0.036;
  return createTrim(
    place,
    [-1.04, -0.9, -0.74, -0.6].map((z) => [surface.findColumn(z, y), y]),
    { width: 0.016, rise: 0.014 }
  );
}

// A lemon with green chillies on a thread, which hangs below the bumper against the evil eye.
function createCharm(place) {
  const x = -0.36;
  const z = place(surface.findEndColumn(-x, 0.34), 0.34)[2] - 0.022;
  const chillies = [-2, -1, 0, 1, 2].map((i) =>
    pole(
      [x, 0.31, z],
      [x + i * 0.012, 0.245 + Math.abs(i) * 0.006, z - 0.004],
      0.006,
      0.001
    )
  );
  return {
    chilli: chillies,
    lemon: [new THREE.SphereGeometry(0.02, 8, 6).translate(x, 0.33, z)],
    rope: [pole([x, 0.34, z], [x, 0.44, z + 0.004], 0.004)]
  };
}

// The cab with its lamps, as parts by the name of their finish.
export function createCab(detail) {
  const place = createPlacer(surface, relief);
  const lamps = createLamp(TEMPO, 'headLamp', HEAD_LAMP, detail).flatMap(createPair);
  const parts = [{ body: [createCabShell(detail)], lamp: lamps }];
  if (detail === 'far') return parts;
  const { lips, wells } = createArches(TEMPO, detail);
  const mirror = createMirror(detail);
  parts.push({
    body: lips,
    dark: [
      ...wells,
      // Nobody can look through below the seats.
      box(0.98, 0.3, 1.2, 0, 0.45, -1.15),
      ...mirror.arms.flatMap(createPair),
      ...createWipers(place)
    ],
    plastic: createPair(mirror.housing),
    mirror: createPair(mirror.glass)
  });
  if (detail === 'middle') return parts;
  const [z, y] = DOOR_HANDLE;
  const [handleX] = place(surface.findColumn(z, y), y);
  parts.push(
    ...createGrilles(place, TEMPO),
    {
      rubber: [createSeal(place)],
      body: createPair(createGutter(place)),
      plastic: createPair(box(0.016, 0.02, 0.115, handleX + 0.013, y + 0.004, z)),
      dark: [
        // Its feet, and the step below the door.
        ...createPair(box(0.02, 0.016, 0.016, handleX + 0.004, y + 0.004, z - 0.048)),
        ...createPair(box(0.05, 0.02, 0.34, 0.69, 0.262, -0.8))
      ]
    },
    createCharm(place)
  );
  return parts;
}

// The middle of the right head lamp and of the amber part beside it, on the bodywork.
export function findCabLamps() {
  const placeLamp = createLampPlacer(TEMPO, false);
  return {
    head: placeLamp(HEAD_LAMP.bowls[0].at, 0),
    indicator: placeLamp([0.82, 0.7], 0)
  };
}
