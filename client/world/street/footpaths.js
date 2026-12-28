import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { invertRanges } from '../../../shared/street/streetLayout.js';
import { loft } from '../../geometry.js';

const PATH_HEIGHT = STREET.footpathHeight;
const KERB_TOP = PATH_HEIGHT + 0.06;
const KERB_WIDTH = 0.2;
const KERB_BLOCK_LENGTH = 2.4;
const ROW_LENGTH = 3;
// Lanes bend less than the main road.
const LANE_ROW_LENGTH = 10;
// Metres to which the end of a footpath is looked for.
const CUT_EXACTNESS = 0.02;

// Rows along a road between two distances, through the points of [offset, height].
function createStrip(path, from, to, crossSection, rowLength) {
  const count = Math.max(1, Math.ceil((to - from) / rowLength));
  return loft(
    Array.from({ length: count + 1 }, (_, i) => {
      const distance = from + ((to - from) * i) / count;
      return crossSection.map(([offset, y]) => {
        const { x, z } = path.at(distance, offset);
        return [x, y, z];
      });
    })
  );
}

function measure(points) {
  const lengths = [0];
  points.slice(1).forEach(([x, z], i) => {
    lengths.push(lengths[i] + Math.hypot(x - points[i][0], z - points[i][1]));
  });
  return lengths;
}

// Cuts a line of [x, z] points into painted blocks of about the same length.
function cutIntoBlocks(points) {
  const lengths = measure(points);
  const total = lengths.at(-1);
  const count = Math.max(1, Math.round(total / KERB_BLOCK_LENGTH));
  const pointAt = (length) => {
    const next = Math.max(
      1,
      lengths.findIndex((value) => value >= length - 1e-6)
    );
    const share = (length - lengths[next - 1]) / (lengths[next] - lengths[next - 1] || 1);
    const [from, to] = [points[next - 1], points[next]];
    return from.map((value, axis) => value + (to[axis] - value) * share);
  };
  return Array.from({ length: count }, (_, i) => {
    const [from, to] = [(i * total) / count, ((i + 1) * total) / count];
    const inner = points.filter(
      (_point, j) => lengths[j] > from + 0.1 && lengths[j] < to - 0.1
    );
    return [pointAt(from), ...inner, pointAt(to)];
  });
}

// Moves a line sideways, to the left of its direction for a positive `distance`.
function shiftLine(points, distance) {
  return points.map(([x, z], i) => {
    const [fromX, fromZ] = points[Math.max(0, i - 1)];
    const [toX, toZ] = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(toX - fromX, toZ - fromZ) || 1;
    return [
      x + ((toZ - fromZ) / length) * distance,
      z - ((toX - fromX) / length) * distance
    ];
  });
}

// Black and yellow blocks. They are long and faded because sharp ones flicker at speed.
function createPaintedKerb(line, inward) {
  const kerb = { kerbDark: [], kerbYellow: [] };
  cutIntoBlocks(line).forEach((block, i) => {
    const inside = shiftLine(block, inward * KERB_WIDTH);
    const rows = block.map(([x, z], j) => [
      [x, 0, z],
      [x, KERB_TOP, z],
      [inside[j][0], KERB_TOP, inside[j][1]]
    ]);
    kerb[i % 2 === 0 ? 'kerbDark' : 'kerbYellow'].push(loft(rows));
  });
  return kerb;
}

// Positive if [x, z] lies to the left of the line from one point to another, as in `shiftLine`.
function getSide([fromX, fromZ], [toX, toZ], [x, z]) {
  return Math.sign((toZ - fromZ) * (x - fromX) - (toX - fromX) * (z - fromZ));
}

// The paving of a corner, between its curved kerb and the wall.
function createCornerPaving({ kerbLine, wallLine }) {
  const outline = [...kerbLine, ...[...wallLine].reverse()];
  const points = outline.map(([x, z]) => new THREE.Vector2(x, z));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      outline.flatMap(([x, z]) => [x, PATH_HEIGHT, z]),
      3
    )
  );
  geometry.setIndex(THREE.ShapeUtils.triangulateShape(points, []).flat());
  geometry.computeVertexNormals();
  return geometry;
}

function createCorner(corner) {
  const { kerbLine, centre } = corner;
  const middle = Math.floor(kerbLine.length / 2);
  const inward = getSide(kerbLine[middle - 1], kerbLine[middle], [centre.x, centre.z]);
  return {
    footpath: [createCornerPaving(corner)],
    ...createPaintedKerb(kerbLine, inward)
  };
}

// A footpath along the main road, with a painted kerb.
function createRoadFootpath({ path, side, kerb, wall }, { from, to }) {
  const count = Math.max(1, Math.ceil((to - from) / ROW_LENGTH));
  const line = Array.from({ length: count + 1 }, (_, i) => {
    const { x, z } = path.at(from + ((to - from) * i) / count, side * kerb);
    return [x, z];
  });
  const slab = [
    [side * kerb, PATH_HEIGHT],
    [side * wall, PATH_HEIGHT],
    [side * wall, 0]
  ];
  return {
    footpath: [createStrip(path, from, to, slab, ROW_LENGTH)],
    ...createPaintedKerb(line, -side)
  };
}

// The narrow one along a lane, whose kerb nobody paints.
function createLaneFootpath({ path, side, kerb, wall, from, to }) {
  const slab = [
    [side * kerb, 0],
    [side * kerb, PATH_HEIGHT],
    [side * wall, PATH_HEIGHT]
  ];
  return { footpath: [createStrip(path, from, to, slab, LANE_ROW_LENGTH)] };
}

// The parts of a lane's footpath that do not lie on a road that the lane runs into.
function cutAtRoutes(straight, { getRouteGround }) {
  const { path, side, kerb, wall, from, to } = straight;
  const isFree = (distance) =>
    [kerb, wall].every((offset) => {
      const { x, z } = path.at(distance, side * offset);
      return getRouteGround(x, z) !== 'tar';
    });
  // The last free place between one that is and one that is not.
  const findEdge = (free, taken) => {
    if (Math.abs(free - taken) < CUT_EXACTNESS) return free;
    const middle = (free + taken) / 2;
    return isFree(middle) ? findEdge(middle, taken) : findEdge(free, middle);
  };
  const count = Math.max(1, Math.ceil(to - from));
  const parts = [];
  let start = null;
  let last = from;
  for (let i = 0; i <= count; i++) {
    const distance = from + ((to - from) * i) / count;
    const isIn = isFree(distance);
    if (isIn && start === null) start = i === 0 ? from : findEdge(distance, last);
    if (start !== null && (!isIn || i === count)) {
      const end = isIn ? distance : findEdge(last, distance);
      if (end - start > 0.1) parts.push({ ...straight, from: start, to: end });
      start = null;
    }
    last = distance;
  }
  return parts;
}

// Every footpath and kerb: along the main road and its lanes, and round the corners between them.
export function createFootpaths({ road, kerbs, network }) {
  const { corners, straights } = kerbs;
  // The main road carries on past both ends of the map, or stops before them at a dead end.
  const stretch = ({ from, to }) => ({
    from: from <= 0 ? road.drawnFrom : Math.max(from, road.drawnFrom),
    to: to >= road.length - 1 ? road.drawnTo : Math.min(to, road.drawnTo)
  });
  return [
    ...corners.map(createCorner),
    ...straights
      .filter(({ from, to }) => to - from > 0.1)
      .flatMap((straight) =>
        straight.lane
          ? cutAtRoutes(straight, network).map(createLaneFootpath)
          : [stretch(straight)]
              .filter((range) => range.to > range.from)
              .map((range) => createRoadFootpath(straight, range))
      )
  ];
}

// Stretches of the parking strip and the edge line on one side, which stop at every corner.
export function findClosedEdges(road, kerbs, side) {
  return invertRanges(kerbs.openings[side], road.drawnFrom, road.drawnTo);
}
