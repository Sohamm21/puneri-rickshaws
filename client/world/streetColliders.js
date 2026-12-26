import RAPIER from '@dimforge/rapier3d-compat';
import { STREET } from '../../shared/config.js';
import { HEDGE_LENGTH, signedOffset } from '../../shared/map/streetLayout.js';

const WALL_SECTION_LENGTH = 6;
const WALL_HALF_HEIGHT = 2;
const WALL_HALF_THICKNESS = 0.5;

function addBox(world, { x, z, yaw }, halfWidth, halfHeight, halfLength) {
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfWidth, halfHeight, halfLength)
      .setTranslation(x, halfHeight, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  );
}

// One continuous wall per side. On screen it is bollards, barricades or a campus wall.
function addEdges(world, road) {
  const offset = STREET.boundaryOffset + WALL_HALF_THICKNESS;
  for (const side of ['west', 'east']) {
    const from = STREET.startDistance - WALL_SECTION_LENGTH;
    const to = STREET.endDistance + WALL_SECTION_LENGTH;
    for (let distance = from; distance < to; distance += WALL_SECTION_LENGTH) {
      // Sections overlap so there are no gaps on the outside of bends.
      addBox(
        world,
        road.at(distance + WALL_SECTION_LENGTH / 2, signedOffset(side, offset)),
        WALL_HALF_THICKNESS,
        WALL_HALF_HEIGHT,
        WALL_SECTION_LENGTH * 0.55
      );
    }
  }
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

export function addStreetColliders(world, { road, layout }) {
  addEdges(world, road);
  addRoadEnds(world, road);
  layout.trees.forEach((tree) => addBox(world, tree, 0.3, 2, 0.3));
  layout.lamps.forEach((lamp) => addBox(world, lamp, 0.08, 2, 0.08));
  layout.stalls.forEach((stall) => addBox(world, stall, 0.6, 1.2, 1.05));
  layout.signals.forEach((signal) => addBox(world, signal, 0.1, 2, 0.1));
  layout.hedges.forEach((hedge) => addBox(world, hedge, 0.35, 0.4, HEDGE_LENGTH / 2));
  layout.parkedCars.forEach((car) => addBox(world, car, 0.8, 0.75, 1.9));
  layout.parkedScooters.forEach((scooter) => addBox(world, scooter, 0.75, 0.5, 0.35));
}
