import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STREET } from '../../../shared/config.js';
import { getTarHeight } from '../../../shared/street/roadSurface.js';
import { isOnBreaker } from '../../../shared/street/speedBreakers.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { getPlacementMatrix, groupByArea } from '../../geometry.js';

const SEED = 4711;
const SIZE = 256;
const MIDDLE = SIZE / 2;
const HEIGHT = 0.041;
// Keeps the widest pieces on the tar.
const EDGE_ROOM = 1.7;
const POTHOLE_ROOM = 3.4;
// Half the longest piece at its largest.
const BREAKER_ROOM = 3.1;
const SPACING = 7;
// The pieces in a square this big, in metres, are one mesh.
const AREA_SIZE = 160;

// One crack, thinning out as it goes, with smaller ones splitting off.
function drawCrack(context, start, steps, width, random) {
  let { x, y, angle } = start;
  for (let i = 0; i < steps; i++) {
    const nextX = x + Math.cos(angle) * 8;
    const nextY = y + Math.sin(angle) * 8;
    context.lineWidth = width * (1 - i / steps) + 0.4;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(nextX, nextY);
    context.stroke();
    if (width > 1 && random() < 0.22) {
      const turn = random() < 0.5 ? 0.9 : -0.9;
      const branch = { x: nextX, y: nextY, angle: angle + turn };
      drawCrack(context, branch, 7, width * 0.5, random);
    }
    x = nextX;
    y = nextY;
    angle = start.angle + (random() - 0.5) * 1.5;
  }
}

function drawCracks(context, random) {
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(24,22,20,0.5)';
  drawCrack(context, { x: 110, y: 18, angle: Math.PI / 2 }, 27, 2.2, random);
  drawCrack(context, { x: 40, y: 150, angle: -0.2 }, 21, 1.6, random);
}

// A repair with ragged edges, sealed with darker tar around the rim.
function drawPatch(context, random) {
  const corners = Array.from({ length: 22 }, (_, i) => {
    const angle = (i / 22) * Math.PI * 2;
    const squareness = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
    const reach = Math.min(118, (82 + random() * 14) * squareness ** 0.8);
    return [MIDDLE + Math.cos(angle) * reach, MIDDLE + Math.sin(angle) * reach];
  });
  context.beginPath();
  corners.forEach(([x, y]) => context.lineTo(x, y));
  context.closePath();
  context.fillStyle = 'rgba(38,36,34,0.5)';
  context.fill();
  context.strokeStyle = 'rgba(18,17,16,0.5)';
  context.lineWidth = 5;
  context.stroke();
}

function drawOil(context, random) {
  for (let i = 0; i < 9; i++) {
    const x = MIDDLE + (random() - 0.5) * 90;
    const y = MIDDLE + (random() - 0.5) * 90;
    const radius = 14 + random() * 42;
    const stain = context.createRadialGradient(x, y, 0, x, y, radius);
    stain.addColorStop(0, 'rgba(16,14,12,0.32)');
    stain.addColorStop(1, 'rgba(16,14,12,0)');
    context.fillStyle = stain;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

const KINDS = [
  { draw: drawCracks, width: 3.2, length: 3.6 },
  { draw: drawOil, width: 2, length: 2.6 },
  { draw: drawCracks, width: 2.2, length: 4.4 },
  { draw: drawPatch, width: 1.7, length: 2.5 },
  { draw: drawOil, width: 2.8, length: 3.4 }
];

// All pieces side by side in one picture, so that they can be drawn together.
function createMaterial(random) {
  const map = createCanvasTexture(SIZE * KINDS.length, SIZE, (context) => {
    KINDS.forEach(({ draw }, column) => {
      context.save();
      context.translate(column * SIZE, 0);
      context.beginPath();
      context.rect(0, 0, SIZE, SIZE);
      context.clip();
      draw(context, random);
      context.restore();
    });
  });
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.75
  });
}

// One piece in its place, with its column of the picture.
function createPiece(place) {
  const column = Math.floor(place.variant * KINDS.length);
  const { width, length } = KINDS[column];
  const piece = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
  const { uv } = piece.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (column + uv.getX(i)) / KINDS.length);
  return piece.applyMatrix4(getPlacementMatrix(place));
}

// `heightAt` gives the height of the surface for an offset, so that each piece lies flat on it.
function placeAlong(path, from, to, halfWidth, random, heightAt = () => 0) {
  const places = [];
  for (let along = from; along < to; along += SPACING * (0.5 + random())) {
    const offset = (random() * 2 - 1) * halfWidth;
    const place = path.at(along, offset);
    places.push({
      ...place,
      distance: along,
      y: HEIGHT + heightAt(offset),
      roll: Math.atan((heightAt(offset + 0.5) - heightAt(offset - 0.5)) / 1),
      yaw: place.yaw + (random() - 0.5) * 0.5,
      scale: 0.7 + random() * 0.7,
      variant: random()
    });
  }
  return places;
}

// Cracks, tar patches and oil stains, because no Pune road is one smooth colour.
export function createRoadWear(road, lanes, potholes, speedBreakers) {
  const random = createRandom(SEED);
  const places = [
    ...placeAlong(
      road,
      0,
      road.length,
      STREET.drivingHalfWidth - EDGE_ROOM,
      random,
      getTarHeight
    ).filter(({ distance }) =>
      potholes.every((pothole) => Math.abs(pothole.distance - distance) > POTHOLE_ROOM)
    ),
    ...lanes.flatMap(({ path, halfWidth }) =>
      placeAlong(path, 12, path.length - 2, halfWidth - 2, random)
    )
  ].filter(({ x, z }) => !isOnBreaker(speedBreakers, x, z, BREAKER_ROOM));
  const material = createMaterial(random);
  return new THREE.Group().add(
    ...groupByArea(places, AREA_SIZE).map(
      (nearby) => new THREE.Mesh(mergeGeometries(nearby.map(createPiece)), material)
    )
  );
}
