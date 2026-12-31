import RAPIER from '@dimforge/rapier3d-compat';
import { BUS_SHELTER, PAAN_STALL, STREET } from '../../shared/config.js';
import {
  HEDGE_LENGTH,
  invertRanges,
  signedOffset,
  TREE_TRUNK_RADIUS
} from '../../shared/street/streetLayout.js';
import { getPlaceAtStop } from '../../shared/street/busStops.js';
import { createNearbySquares } from './nearbySquares.js';

const WALL_SECTION_LENGTH = 6;
const WALL_HALF_HEIGHT = 2;
const WALL_HALF_THICKNESS = 0.5;
const LANE_WALL_HALF_THICKNESS = 0.2;
const ROUTE_WALL_LENGTH = 4;
// A box as wide as a round trunk would stick out at its corners.
const TRUNK_BOX_SHARE = 0.9;

function addBox(world, { x, z, yaw }, halfWidth, halfHeight, halfLength) {
  return world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfWidth, halfHeight, halfLength)
      .setTranslation(x, halfHeight, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  );
}

// A wall along each side, open only where a side lane can be driven into. On screen it is
// bollards, barricades or a campus wall.
function addEdges(world, road, mouths, network) {
  const offset = STREET.boundaryOffset + WALL_HALF_THICKNESS;
  for (const side of ['west', 'east']) {
    const walls = invertRanges(
      mouths[side],
      road.openEnds.start ? 0 : road.start - WALL_SECTION_LENGTH,
      road.openEnds.end ? road.length : road.end + WALL_SECTION_LENGTH
    );
    for (const { from, to } of walls) {
      const count = Math.ceil((to - from) / WALL_SECTION_LENGTH);
      const length = (to - from) / count;
      for (let i = 0; i < count; i++) {
        const place = road.at(from + (i + 0.5) * length, signedOffset(side, offset));
        if (network.isNearRoute(place.x, place.z)) continue;
        // Sections overlap so there are no gaps on the outside of bends.
        addBox(world, place, WALL_HALF_THICKNESS, WALL_HALF_HEIGHT, length * 0.55);
      }
    }
  }
}

// A wall from one [x, z] to another.
function addWall(world, [fromX, fromZ], [x, z]) {
  const place = {
    x: (x + fromX) / 2,
    z: (z + fromZ) / 2,
    yaw: Math.atan2(x - fromX, z - fromZ)
  };
  const length = Math.hypot(x - fromX, z - fromZ);
  addBox(world, place, LANE_WALL_HALF_THICKNESS, WALL_HALF_HEIGHT, length * 0.55);
}

// The walls along a road of the network, and across an end that leads nowhere.
function addRoute(world, { path, halfWidth, walls, caps }) {
  const offset = halfWidth + LANE_WALL_HALF_THICKNESS;
  for (const { side, from, to } of walls) {
    const count = Math.ceil((to - from) / ROUTE_WALL_LENGTH);
    const points = Array.from({ length: count + 1 }, (_, i) => {
      const { x, z } = path.at(from + ((to - from) * i) / count, side * offset);
      return [x, z];
    });
    points.slice(1).forEach((point, i) => addWall(world, points[i], point));
  }
  for (const { line } of caps) addWall(world, ...line);
}

function addLane(world, { edges, path, end, halfWidth }) {
  for (const points of edges) {
    // Every second point is enough, but the last one must stay so there is no gap.
    const edge = points.filter((_, i) => i % 2 === 0 || i === points.length - 1);
    edge.slice(1).forEach((point, i) => addWall(world, edge[i], point));
  }
  if (end === null) return;
  addBox(world, path.at(end), halfWidth + 0.5, WALL_HALF_HEIGHT, WALL_HALF_THICKNESS);
}

function addRoadEnds(world, road) {
  const halfWidth = STREET.boundaryOffset + 1;
  const ends = [
    ...(road.openEnds.start ? [] : [road.start - WALL_HALF_THICKNESS]),
    ...(road.openEnds.end ? [] : [road.end + WALL_HALF_THICKNESS])
  ];
  for (const distance of ends) {
    addBox(world, road.at(distance), halfWidth, WALL_HALF_HEIGHT, WALL_HALF_THICKNESS);
  }
}

// Lets all that `world` creates be switched off while it is far away. Returns the world to build in and `keepNear`
// of nearbySquares.js.
function createNearbyOnly(world) {
  const { add, keepNear } = createNearbySquares();

  function createCollider(description) {
    const collider = world.createCollider(description);
    add(description.translation, (isOn) => collider.setEnabled(isOn));
    return collider;
  }

  return { nearbyWorld: { createCollider }, keepNear };
}

// The back of the shelter of a bus stop with its bench, and its two posts in front.
function addBusShelter(world, stop, road) {
  const { back, post, halfLength } = BUS_SHELTER;
  const behind = getPlaceAtStop(stop, { x: 0, out: back.out }, road);
  addBox(world, behind, halfLength, back.height / 2, back.halfWidth);
  for (const x of [-post.x, post.x]) {
    const place = getPlaceAtStop(stop, { x, out: post.out }, road);
    addBox(world, place, post.halfWidth, back.height / 2, post.halfWidth);
  }
}

// Everything on the street that never moves. Parked scooters and cars can, so parkedScooters.js and
// parkedCars.js have them. All of it is there until `keepNear` is called for the first time. More that never moves
// can be built in `nearbyWorld`.
export function addStreetColliders(wholeWorld, { road, layout, lanes, network }) {
  const { nearbyWorld: world, keepNear } = createNearbyOnly(wholeWorld);
  addEdges(world, road, layout.mouths, network);
  network.routes.forEach((route) => addRoute(world, route));
  lanes.forEach((lane) => addLane(world, lane));
  addRoadEnds(world, road);
  layout.trees.forEach((tree) => {
    const halfWidth = TREE_TRUNK_RADIUS * TRUNK_BOX_SHARE * tree.scale;
    addBox(world, tree, halfWidth, 2, halfWidth);
  });
  layout.lamps.forEach((lamp) => addBox(world, lamp, 0.08, 2, 0.08));
  layout.cornerPosts.forEach((post) => addBox(world, post, 0.08, 0.7, 0.08));
  layout.stalls.forEach((stall) => addBox(world, stall, 0.6, 1.2, 1.05));
  layout.paanStalls.forEach((stall) => {
    const { halfWidth, height, halfLength } = PAAN_STALL;
    addBox(world, stall, halfWidth, height / 2, halfLength);
  });
  layout.busStops.forEach((stop) => addBusShelter(world, stop, road));
  layout.signals.forEach((signal) => addBox(world, signal, 0.1, 2, 0.1));
  layout.hedges.forEach((hedge) => addBox(world, hedge, 0.35, 0.4, HEDGE_LENGTH / 2));
  return { nearbyWorld: world, keepNear };
}
