import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { box } from '../../geometry.js';
import { connectRows, createMesh, createPair, createPlacer } from './carBuild.js';

// Columns round each corner, from the middle of the nose or tail to the side. Two of them are edges between parts of
// the picture.
const NOSE_EDGE = 2 / 3;
const GLASS_EDGE = 5 / 6;
const CORNER = {
  near: [0, 0.17, 0.34, 0.5, NOSE_EDGE, GLASS_EDGE, 1],
  middle: [0, 0.34, NOSE_EDGE, GLASS_EDGE, 1],
  far: [0, NOSE_EDGE, GLASS_EDGE, 1]
};
// Columns around a wheel arch, as shares of its radius from the axle.
const ARCH_STEPS = {
  near: [-1.03, -0.98, -0.84, -0.48, 0, 0.48, 0.84, 0.98, 1.03],
  middle: [-1.03, -0.98, -0.72, 0, 0.72, 0.98, 1.03],
  far: []
};
// Metres above the road at which the columns meet the edge of an arch.
const ARCH_HEIGHT = 0.45;
// Outlines of carShapes.js where the bonnet, the windows and a boot begin.
const BONNET_ROW = 4;
const WINDOW_ROW = 7;
const BOOT_END_ROW = 9;
// The round lip of a wheel arch, as [metres out from its edge, metres off the bodywork].
const LIP = {
  near: {
    pieces: 14,
    profile: [
      [0.05, -0.004],
      [0.034, 0.008],
      [0.004, 0.012],
      [-0.006, 0.002]
    ]
  },
  middle: {
    pieces: 8,
    profile: [
      [0.045, -0.004],
      [0.004, 0.012]
    ]
  }
};
const WELL_DEPTH = 0.27;

const range = (count) => Array.from({ length: count }, (_, i) => i);
const sort = (values) => [...new Set(values)].sort((a, b) => a - b);

// Columns of the whole right side, from the middle of the nose to the middle of the tail.
function listColumns(surface, detail) {
  const arches = surface.axles.flatMap((axle) =>
    ARCH_STEPS[detail].map((step) =>
      surface.findColumn(axle + step * surface.archRadius, ARCH_HEIGHT)
    )
  );
  const nose = CORNER[detail];
  return sort([...nose, ...arches, 1.5, ...nose.map((column) => 3 - column)]);
}

// Rows of the outlines from the sill to the roof, most of them where the car bends most.
function listRows(surface, bumperTop, detail) {
  const { lastRow, findRow } = surface;
  const roof = [lastRow - 5, lastRow - 4, lastRow - 3, lastRow];
  const base = [0, 2, BONNET_ROW, WINDOW_ROW, ...roof];
  if (detail === 'far') return sort(base);
  const boot = [5.5, BOOT_END_ROW];
  if (detail === 'middle') return sort([...base, ...boot]);
  const ledge = [bumperTop, bumperTop + 0.012, bumperTop + 0.1].map(findRow);
  const all = [...base, ...boot, ...ledge, 1, 3, 5, 6, 8, 4.5, 6.5];
  return sort([...all, lastRow - 1]);
}

// The part of the picture that shows a piece of bodywork, by the middle of that piece.
function chooseRegion(surface, { hasBoot }, column, row) {
  const at = Math.abs(column);
  if (row > surface.lastRow - 4) return 'top';
  const edge = row > WINDOW_ROW ? GLASS_EDGE : NOSE_EDGE;
  if (at < edge) return row > BONNET_ROW ? 'top' : 'front';
  if (at > 3 - edge) {
    const isLid = hasBoot && row > WINDOW_ROW && row < BOOT_END_ROW;
    return isLid ? 'top' : 'rear';
  }
  return 'side';
}

// Where a point on the bodywork lies in a part of the picture.
function toPicture(atlas, region, [x, y, z]) {
  if (region === 'side') return atlas.getUv(region, z, y);
  if (region === 'top') return atlas.getUv(region, z, Math.abs(x));
  return atlas.getUv(region, Math.abs(x), y);
}

// The outside of a car in one piece, open around the wheels, and with the whole picture on it.
export function createShell(body, detail) {
  const { shape, surface, relief, atlas, rear } = body;
  return createSurfaceShell({
    surface,
    relief,
    columns: listColumns(surface, detail),
    rows: listRows(surface, rear.bumperTop, detail),
    detail,
    chooseRegion: (column, row) => chooseRegion(surface, shape, column, row),
    toPicture: (region, point) => toPicture(atlas, region, point)
  });
}

// A surface of carSurface.js as one mesh through its `rows` and the `columns` of its right side.
// `chooseRegion(column, row)` names the part of the picture that shows a piece, and `toPicture(region, point)` says
// where a point of it lies.
export function createSurfaceShell({
  surface,
  relief,
  columns: right,
  rows,
  detail,
  chooseRegion,
  toPicture
}) {
  const columns = [...right.toReversed().map((column) => -column), ...right.slice(1)];
  const heights = rows.map((row) => surface.getRing(row).y);
  const hasArches = detail !== 'far';
  const edges = columns.map((column) =>
    surface.getEdge(surface.getPoint(column, ARCH_HEIGHT)[2])
  );
  const places = rows.map((row, i) => {
    const up = (heights[i] - surface.sill) / (surface.archTop - surface.sill);
    return columns.map((column, j) => {
      // The lower rows squeeze together above each wheel.
      const isSqueezed = hasArches && up < 1 && edges[j] > surface.sill;
      const at = isSqueezed ? surface.findRow(lerp(edges[j], surface.archTop, up)) : row;
      const smooth = surface.getPointInRow(column, at);
      const normal = surface.getNormalInRow(column, at);
      const out = detail === 'near' ? relief.getAt(column, smooth) : 0;
      return { smooth, normal, point: smooth.map((v, axis) => v + normal[axis] * out) };
    });
  });

  const points = [];
  const normals = [];
  const uvs = [];
  const index = [];
  const numbers = new Map();
  // Points between two parts of the picture are needed once for each.
  const getNumber = (region, row, column) => {
    const key = `${region} ${row} ${column}`;
    if (!numbers.has(key)) {
      const { smooth, normal, point } = places[row][column];
      numbers.set(key, points.length);
      points.push(point);
      normals.push(normal);
      uvs.push(toPicture(region, smooth));
    }
    return numbers.get(key);
  };
  for (const row of range(rows.length - 1)) {
    for (const column of range(columns.length - 1)) {
      const region = chooseRegion(
        (columns[column] + columns[column + 1]) / 2,
        (rows[row] + rows[row + 1]) / 2
      );
      const [at, next, above, aboveNext] = [
        [row, column],
        [row, column + 1],
        [row + 1, column],
        [row + 1, column + 1]
      ].map((corner) => getNumber(region, ...corner));
      index.push(at, above, next, above, aboveNext, next);
    }
  }
  const shell = createMesh(points, index, uvs);
  // The mesh is too coarse for its own slopes. The picture has those of all edges and steps.
  shell.setAttribute('normal', new THREE.Float32BufferAttribute(normals.flat(), 3));
  return shell;
}

// Points round a wheel arch from its front to its back, `margin` metres away from its edge, as [z, y].
function listArchPoints(surface, axle, margin, pieces) {
  const radius = surface.archRadius + margin;
  return range(pieces + 1).map((i) => {
    // It reaches down to the sill on both sides.
    const angle = lerp(Math.PI * 1.13, -Math.PI * 0.13, i / pieces);
    return [
      axle + radius * Math.cos(angle),
      Math.max(surface.sill, surface.wheelRadius + radius * Math.sin(angle))
    ];
  });
}

// The round lips of the wheel arches, and the dark inside behind them, as { lips, wells }.
export function createArches({ surface, relief, atlas }, detail) {
  const { pieces, profile } = LIP[detail];
  const place = createPlacer(surface, relief);
  const lips = [];
  const wells = [];
  for (const axle of surface.axles) {
    const rings = profile.map(([margin, lift]) =>
      listArchPoints(surface, axle, margin, pieces).map(([z, y]) => {
        const point = place(surface.findColumn(z, y), y, lift);
        return { point, uv: atlas.getUv('side', z, y) };
      })
    );
    const lip = createMesh(
      rings.flatMap((ring) => ring.map(({ point }) => point)),
      connectRows(rings.length, pieces + 1).reverse(),
      // The edge of the arch is dark in the picture, so the lip shows what lies just outside of it.
      rings.flatMap(() => rings[0].map(({ uv }) => uv))
    );
    const edge = rings.at(-1).map(({ point }) => point);
    const inside = edge.map(([x, y, z]) => [x - WELL_DEPTH, y, z]);
    const well = createMesh([...edge, ...inside], connectRows(2, pieces + 1).reverse());
    lips.push(...createPair(lip));
    wells.push(...createPair(well));
  }
  return { lips, wells };
}

// Dark block between the wheels, so that nobody can look through the wheel arches to the other side.
export function createUnderside({ axles: [front, rear], sill, archTop }) {
  const height = archTop - 0.09 - sill;
  const middle = (front + rear) / 2;
  return box(1.08, height, rear - front + 0.68, 0, sill + height / 2, middle);
}
