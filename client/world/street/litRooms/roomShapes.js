import * as THREE from 'three';
import { box } from '../../../geometry.js';
import { pole } from '../pole.js';

const SIDES = [-1, 1];

// A box cut along its height, so that the light can change from its foot to its head.
export function tallBox(width, height, depth, x, y, z, pieces = 4) {
  return new THREE.BoxGeometry(width, height, depth, 1, pieces, 1).translate(x, y, z);
}

// A flat piece of wall, floor or ceiling as separate small squares, so that the light can change across it. `toPoint`
// puts a place { across, up } into the room, and squares for which `isLeftOut` says so are missing.
export function createGrid({ width, height, size }, toPoint, isLeftOut = () => false) {
  const [columns, rows] = [width, height].map((length) =>
    Math.max(1, Math.round(length / size))
  );
  const points = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const corner = (x, y) =>
        toPoint(((column + x) * width) / columns, ((row + y) * height) / rows);
      const [a, b, c, d] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
      if (isLeftOut([a, b, c, d])) continue;
      points.push(a, b, c, a, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// An upright wall at `z` that faces the road, or away from it, with rectangular `openings` { from, to, bottom, top }.
export function createOpenWall({ from, to, bottom, top, z, size }, openings = []) {
  const cut = (start, end, edges) =>
    [
      ...new Set([start, ...edges.filter((edge) => edge > start && edge < end), end])
    ].sort((a, b) => a - b);
  const across = cut(
    from,
    to,
    openings.flatMap((opening) => [opening.from, opening.to])
  );
  const heights = cut(
    bottom,
    top,
    openings.flatMap((opening) => [opening.bottom, opening.top])
  );
  const isOpen = (x, y) =>
    openings.some(
      (opening) =>
        x > opening.from && x < opening.to && y > opening.bottom && y < opening.top
    );
  return across.slice(1).flatMap((right, column) =>
    heights.slice(1).flatMap((upper, row) => {
      const [left, lower] = [across[column], heights[row]];
      if (isOpen((left + right) / 2, (lower + upper) / 2)) return [];
      const area = { width: right - left, height: upper - lower, size };
      return [createGrid(area, (x, y) => [left + x, lower + y, z])];
    })
  );
}

// The inside of a room as grids: { floor, ceiling, back, sides }, with the walls cut at the height `dado`, below which
// they are in `dado`. The room is open to the road.
export function createRoomWalls({ left, right, back, front, floor, ceiling, dado }) {
  const [width, depth] = [right - left, front - back];
  const wall = (bottom, top) => {
    const height = top - bottom;
    return [
      createGrid({ width, height, size: 0.9 }, (x, y) => [left + x, bottom + y, back]),
      createGrid({ width: depth, height, size: 0.9 }, (x, y) => [
        left,
        bottom + y,
        front - x
      ]),
      createGrid({ width: depth, height, size: 0.9 }, (x, y) => [
        right,
        bottom + y,
        back + x
      ])
    ];
  };
  return {
    floor: createGrid({ width, height: depth, size: 0.9 }, (x, y) => [
      left + x,
      floor,
      front - y
    ]),
    ceiling: createGrid({ width, height: depth, size: 0.9 }, (x, y) => [
      left + x,
      ceiling,
      back + y
    ]),
    walls: wall(dado, ceiling),
    dado: wall(floor, dado)
  };
}

// Chair with a straight back, for somebody who faces -z before it is turned by `yaw`. `frame` and `seat` name its looks.
export function createDiningChair({ x, z, yaw }, floor, { frame, seat }) {
  const place = (shape) => shape.rotateY(yaw).translate(x, floor, z);
  return [
    {
      [seat]: [box(0.42, 0.06, 0.4, 0, 0.45, 0), box(0.38, 0.2, 0.035, 0, 0.8, 0.2)].map(
        place
      )
    },
    {
      [frame]: SIDES.flatMap((side) => [
        box(0.035, 0.92, 0.035, side * 0.19, 0.46, 0.2),
        box(0.035, 0.43, 0.035, side * 0.19, 0.215, -0.17)
      ]).map(place)
    }
  ];
}

// Table for two or four with one leg in the middle, `top` metres above `floor`.
export function createDiningTable({ x, z }, floor, { width, depth, top, look, leg }) {
  const y = floor + top;
  return [
    { [look]: [box(width, 0.035, depth, x, y, z)] },
    {
      [leg]: [
        box(width - 0.04, 0.03, depth - 0.04, x, y - 0.03, z),
        box(0.07, top, 0.07, x, floor + top / 2, z),
        box(0.4, 0.03, 0.4, x, floor + 0.02, z)
      ]
    }
  ];
}

const plate = (radius, x, y, z) =>
  new THREE.CircleGeometry(radius, 9).rotateX(-Math.PI / 2).translate(x, y, z);

// What somebody has in front of them at (x, z), on a table whose top is at `y`: a dosa on a steel plate, chutney and a
// glass of water.
export function createMeal(x, y, z, turn) {
  const place = (shape) => shape.rotateY(turn).translate(x, y, z);
  return {
    steel: [
      plate(0.13, 0, 0.004, 0),
      new THREE.CylinderGeometry(0.036, 0.03, 0.1, 7, 1, true).translate(
        0.19,
        0.05,
        -0.03
      )
    ].map(place),
    dosa: [
      place(
        new THREE.CylinderGeometry(0.03, 0.036, 0.23, 7)
          .rotateZ(Math.PI / 2)
          .translate(0, 0.034, 0.02)
      )
    ],
    chutney: [place(plate(0.03, 0.03, 0.012, -0.075))],
    china: [place(plate(0.042, 0.03, 0.009, -0.075))]
  };
}

// Round lamp let into a ceiling at height y.
export function createDownlight({ x, y, z }, radius = 0.08) {
  const lookDown = (size, lift) =>
    new THREE.CircleGeometry(size, 8).rotateX(Math.PI / 2).translate(x, y - lift, z);
  return { lamp: [lookDown(radius, 0.012)], steel: [lookDown(radius * 1.35, 0.006)] };
}

// Lamp shade on a cord, `drop` metres below a ceiling at height y.
export function createPendant({ x, y, z }, drop, shade) {
  return {
    [shade]: [
      new THREE.CylinderGeometry(0.04, 0.19, 0.2, 12, 1, true).translate(x, y - drop, z),
      pole([x, y - drop + 0.1, z], [x, y, z], 0.008)
    ],
    bulb: [new THREE.SphereGeometry(0.07, 10, 6).translate(x, y - drop - 0.07, z)]
  };
}
