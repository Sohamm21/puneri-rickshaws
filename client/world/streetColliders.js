import RAPIER from '@dimforge/rapier3d-compat';
import { STREET } from '../../shared/config.js';
import {
  HEDGE_LENGTH,
  invertRanges,
  signedOffset,
  TREE_TRUNK_RADIUS
} from '../../shared/map/streetLayout.js';
import { CAR_FOOTPRINT } from '../../shared/map/carParking.js';

const WALL_SECTION_LENGTH = 6;
const WALL_HALF_HEIGHT = 2;
const WALL_HALF_THICKNESS = 0.5;
const LANE_WALL_HALF_THICKNESS = 0.2;
// A box as wide as a round trunk would stick out at its corners.
const TRUNK_BOX_SHARE = 0.9;

function addBox(world, { x, z, yaw }, halfWidth, halfHeight, halfLength) {
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfWidth, halfHeight, halfLength)
      .setTranslation(x, halfHeight, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  );
}

// A wall along each side, open only where a side lane can be driven into. On screen it is
// bollards, barricades or a campus wall.
function addEdges(world, road, mouths) {
  const offset = STREET.boundaryOffset + WALL_HALF_THICKNESS;
  for (const side of ['west', 'east']) {
    const walls = invertRanges(
      mouths[side],
      STREET.startDistance - WALL_SECTION_LENGTH,
      STREET.endDistance + WALL_SECTION_LENGTH
    );
    for (const { from, to } of walls) {
      const count = Math.ceil((to - from) / WALL_SECTION_LENGTH);
      const length = (to - from) / count;
      for (let i = 0; i < count; i++) {
        // Sections overlap so there are no gaps on the outside of bends.
        addBox(
          world,
          road.at(from + (i + 0.5) * length, signedOffset(side, offset)),
          WALL_HALF_THICKNESS,
          WALL_HALF_HEIGHT,
          length * 0.55
        );
      }
    }
  }
}

function addLane(world, { edges, path, end, halfWidth }) {
  for (const points of edges) {
    // Every second point is enough, but the last one must stay so there is no gap.
    const edge = points.filter((_, i) => i % 2 === 0 || i === points.length - 1);
    edge.slice(1).forEach(([x, z], i) => {
      const [fromX, fromZ] = edge[i];
      const place = {
        x: (x + fromX) / 2,
        z: (z + fromZ) / 2,
        yaw: Math.atan2(x - fromX, z - fromZ)
      };
      const length = Math.hypot(x - fromX, z - fromZ);
      addBox(world, place, LANE_WALL_HALF_THICKNESS, WALL_HALF_HEIGHT, length * 0.55);
    });
  }
  if (end === null) return;
  addBox(world, path.at(end), halfWidth + 0.5, WALL_HALF_HEIGHT, WALL_HALF_THICKNESS);
}

function addRoadEnds(world, road) {
  const halfWidth = STREET.boundaryOffset + 1;
  const ends = [
    STREET.startDistance - WALL_HALF_THICKNESS,
    STREET.endDistance + WALL_HALF_THICKNESS
  ];
  for (const distance of ends) {
    addBox(world, road.at(distance), halfWidth, WALL_HALF_HEIGHT, WALL_HALF_THICKNESS);
  }
}

// Everything on the street that never moves. Parked scooters can, so parkedScooters.js has them.
export function addStreetColliders(world, { road, layout, lanes }) {
  addEdges(world, road, layout.mouths);
  lanes.forEach((lane) => addLane(world, lane));
  addRoadEnds(world, road);
  layout.trees.forEach((tree) => {
    const halfWidth = TREE_TRUNK_RADIUS * TRUNK_BOX_SHARE * tree.scale;
    addBox(world, tree, halfWidth, 2, halfWidth);
  });
  layout.lamps.forEach((lamp) => addBox(world, lamp, 0.08, 2, 0.08));
  layout.stalls.forEach((stall) => addBox(world, stall, 0.6, 1.2, 1.05));
  layout.signals.forEach((signal) => addBox(world, signal, 0.1, 2, 0.1));
  layout.hedges.forEach((hedge) => addBox(world, hedge, 0.35, 0.4, HEDGE_LENGTH / 2));
  layout.parkedCars.forEach((car) =>
    addBox(world, car, CAR_FOOTPRINT.halfWidth, 0.75, CAR_FOOTPRINT.halfLength)
  );
}
