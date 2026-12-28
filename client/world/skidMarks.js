import * as THREE from 'three';
import { RICKSHAW, SKID_MARKS } from '../../shared/config.js';
import { clamp, lerp } from '../../shared/math.js';
import { getWheelPlace } from '../rickshaw/suspension.js';
import { createSkidMaterial } from './skidShader.js';

const MOST_WHEELS = 2;
// Above the ground as the physics know it. The tar is drawn at 0.024, the paint on it at 0.036 and
// the edges of potholes at 0.042.
const LIFT = 0.05;
// After the road and its potholes, and before the shadows below vehicles.
const DRAWING_ORDER = -1;
// Rows of points in the ring. Three of them can be lost to the end of a mark.
const ROWS = Math.ceil(SKID_MARKS.length / SKID_MARKS.spacing) + 3;
const EDGES = [-1, 1];
// Numbers of each point: x, y, z, place across the mark, strength, metres along it, row, time.
const SIZE = 8;
const STRENGTH = 4;
const METRES = 5;
const ROW_SIZE = MOST_WHEELS * EDGES.length * SIZE;
// A wheel that moved less than this has no clear direction.
const LEAST_MOVE = 0.01;

// Where the rear wheels touch the road, for a driving state and the numbers of RICKSHAW or BIKE, as
// { x, z, yaw, tyre, load }. `load` is 0 for a wheel that is up in the air.
export function getSkidWheels(state, vehicle = RICKSHAW) {
  const { yaw, tilt = 0 } = state;
  const place = (name, tyre, load) => ({
    ...getWheelPlace(state, name, vehicle),
    yaw,
    tyre,
    load
  });
  if (vehicle.rearWheelX === 0) return [place('rear', SKID_MARKS.bikeTyre, 1)];
  return [
    place('rearLeft', SKID_MARKS.autoTyre, tilt > 0 ? 0 : 1),
    place('rearRight', SKID_MARKS.autoTyre, tilt < 0 ? 0 : 1)
  ];
}

// Half the width of what a tyre leaves behind while it moves towards `direction`.
function getHalfWidth({ yaw, tyre = SKID_MARKS.autoTyre }, { directionX, directionZ }) {
  if (yaw === undefined) return tyre.width / 2;
  const sideways = Math.abs(directionX * Math.cos(yaw) - directionZ * Math.sin(yaw));
  return lerp(tyre.width, tyre.length, clamp(sideways, 0, 1)) / 2;
}

// Triangles between each row of points and the next, all the way round the ring.
function createIndex() {
  const index = [];
  const pointsPerRow = MOST_WHEELS * EDGES.length;
  for (let row = 0; row < ROWS; row++) {
    for (let wheel = 0; wheel < MOST_WHEELS; wheel++) {
      const here = row * pointsPerRow + wheel * EDGES.length;
      const next = ((row + 1) % ROWS) * pointsPerRow + wheel * EDGES.length;
      index.push(here, here + 1, next, next, here + 1, next + 1);
    }
  }
  return index;
}

function createGeometry(buffer) {
  const geometry = new THREE.BufferGeometry().setIndex(createIndex());
  const parts = { position: [3, 0], skidLook: [3, 3], skidAge: [2, 6] };
  for (const [name, [size, start]] of Object.entries(parts)) {
    geometry.setAttribute(
      name,
      new THREE.InterleavedBufferAttribute(buffer, size, start)
    );
  }
  return geometry;
}

// The rubber that sliding wheels leave on the road, in one ring of points that is used again and
// again. Rows are counted on and on, and a row takes the place in the ring of the one ROWS before it.
// `getGroundHeight` takes x and z, with the potholes and speed breakers in it.
export function createSkidMarks({ getGroundHeight }) {
  const numbers = new Float32Array(ROWS * ROW_SIZE);
  const buffer = new THREE.InterleavedBuffer(numbers, SIZE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const now = new THREE.Vector2();
  const mesh = new THREE.Mesh(createGeometry(buffer), createSkidMaterial(ROWS, now));
  mesh.name = 'skidMarks';
  mesh.renderOrder = DRAWING_ORDER;
  mesh.receiveShadow = true;
  // It grows, so a fixed bounding box would hide it.
  mesh.frustumCulled = false;
  mesh.visible = false;

  // Where each wheel was at the last row that is finished, and which way it went.
  const trails = Array.from({ length: MOST_WHEELS }, () => ({
    x: 0,
    z: 0,
    directionX: 0,
    directionZ: 1
  }));
  const range = { start: 0, count: 0 };
  let changedFrom = Infinity;
  // The first row of the mark and the last finished one. The one after that moves along with the
  // wheel, and one more closes the mark.
  let firstRow = 0;
  let row = -1;
  let metres = 0;
  let wheelCount = 0;
  let isLaying = false;
  let lastLaid = 0;

  const findRow = (number) => (number % ROWS) * ROW_SIZE;

  // Writes both edges of one wheel in one row.
  function writeWheel(number, wheel, x, z, halfWidth, strength, along) {
    const { directionX, directionZ } = trails[wheel];
    for (let edge = 0; edge < EDGES.length; edge++) {
      const side = EDGES[edge];
      const atX = x - directionZ * halfWidth * side;
      const atZ = z + directionX * halfWidth * side;
      const start = findRow(number) + (wheel * EDGES.length + edge) * SIZE;
      numbers[start] = atX;
      numbers[start + 1] = getGroundHeight(atX, atZ) + LIFT;
      numbers[start + 2] = atZ;
      numbers[start + 3] = side;
      numbers[start + STRENGTH] = strength;
      numbers[start + METRES] = along;
      numbers[start + 6] = number;
      numbers[start + 7] = now.y;
    }
  }

  // Writes a row, `share` of the way from the last finished one to where the wheels are now.
  function writeRow(number, wheels, share, strength, along) {
    changedFrom = Math.min(changedFrom, number);
    for (let i = 0; i < MOST_WHEELS; i++) {
      // The place of a wheel that is not there lies on top of the first one, unseen.
      const isThere = i < wheels.length;
      const wheel = wheels[isThere ? i : 0];
      const trail = trails[isThere ? i : 0];
      writeWheel(
        number,
        i,
        lerp(trail.x, wheel.x, share),
        lerp(trail.z, wheel.z, share),
        getHalfWidth(wheel, trail),
        isThere ? strength * (wheel.load ?? 1) : 0,
        along
      );
    }
  }

  // Points the trails to where the wheels are now. Returns how far the one that moved most has come.
  function aim(wheels) {
    let furthest = 0;
    for (let i = 0; i < wheels.length; i++) {
      const trail = trails[i];
      const x = wheels[i].x - trail.x;
      const z = wheels[i].z - trail.z;
      const moved = Math.hypot(x, z);
      furthest = Math.max(furthest, moved);
      if (moved < LEAST_MOVE) continue;
      trail.directionX = x / moved;
      trail.directionZ = z / moved;
    }
    return furthest;
  }

  // Lets the mark run out where the wheels were last.
  function endMark() {
    if (!isLaying) return;
    isLaying = false;
    const last = row + 1;
    const end = numbers[findRow(last) + METRES];
    for (let number = last; number >= firstRow; number--) {
      const start = findRow(number);
      const share = (end - numbers[start + METRES]) / SKID_MARKS.fade;
      if (share >= 1) break;
      for (let i = STRENGTH; i < ROW_SIZE; i += SIZE) numbers[start + i] *= share;
      changedFrom = Math.min(changedFrom, number);
    }
    row += 2;
  }

  function startMark(wheels) {
    isLaying = true;
    wheelCount = wheels.length;
    metres = 0;
    row++;
    firstRow = row;
    for (let i = 0; i < wheels.length; i++) {
      trails[i].x = wheels[i].x;
      trails[i].z = wheels[i].z;
    }
    writeRow(row, wheels, 0, 0, 0);
  }

  // Draws the mark on to where the wheels are now.
  function extendMark(wheels, skid) {
    const getStrength = (along) => skid * clamp(along / SKID_MARKS.fade, 0, 1);
    let left = aim(wheels);
    // The first row did not know yet where the wheels would go.
    if (row === firstRow) writeRow(row, wheels, 0, 0, 0);
    while (left >= SKID_MARKS.spacing) {
      const share = SKID_MARKS.spacing / left;
      metres += SKID_MARKS.spacing;
      row++;
      writeRow(row, wheels, share, getStrength(metres), metres);
      for (let i = 0; i < wheels.length; i++) {
        trails[i].x = lerp(trails[i].x, wheels[i].x, share);
        trails[i].z = lerp(trails[i].z, wheels[i].z, share);
      }
      left -= SKID_MARKS.spacing;
    }
    const end = metres + left;
    writeRow(row + 1, wheels, 1, getStrength(end), end);
    // Without this one, the mark would be joined to the oldest one in the ring.
    writeRow(row + 2, wheels, 1, 0, end);
  }

  // Whether the wheels are somewhere they cannot have driven to since the last frame.
  function hasJumped(wheels) {
    if (wheels.length !== wheelCount) return true;
    return wheels.some(
      ({ x, z }, i) => Math.hypot(x - trails[i].x, z - trails[i].z) > SKID_MARKS.jump
    );
  }

  // Sends only the rows that changed since they were last drawn.
  function sendChanges() {
    if (changedFrom === Infinity) return;
    const count = now.x - changedFrom + 1;
    const start = changedFrom % ROWS;
    buffer.updateRanges.length = 0;
    if (count > 0 && start + count <= ROWS) {
      range.start = start * ROW_SIZE;
      range.count = count * ROW_SIZE;
      buffer.updateRanges.push(range);
    }
    buffer.needsUpdate = true;
  }
  buffer.onUpload(() => {
    changedFrom = Infinity;
  });

  // Removes all marks.
  function clear() {
    numbers.fill(0);
    now.set(0, 0);
    row = -1;
    lastLaid = 0;
    isLaying = false;
    mesh.visible = false;
    changedFrom = Infinity;
    buffer.updateRanges.length = 0;
    buffer.needsUpdate = true;
  }

  // Call once per frame. `wheels` are those of getSkidWheels, or just { x, z }, and `skid` is how hard
  // they slide, from 0 to 1. No wheels, or a `skid` of 0, ends the mark.
  function update(wheels, skid, dt) {
    const isSliding = wheels.length > 0 && skid > 0;
    if (!isSliding && !mesh.visible) return;
    now.y += dt;
    if (isLaying && (!isSliding || hasJumped(wheels))) endMark();
    if (isSliding) {
      if (!isLaying) startMark(wheels);
      extendMark(wheels, Math.min(skid, 1));
      lastLaid = now.y;
      mesh.visible = true;
    } else if (now.y - lastLaid > SKID_MARKS.lifetime) {
      clear();
      return;
    }
    now.x = isLaying ? row + 2 : row;
    sendChanges();
  }

  return { mesh, update, clear };
}
