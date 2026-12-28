import { LANE_PATI } from './fcRoadPlaces.js';

// Where the pati that asks drivers to slow down stands: behind the far wall of its lane, turned
// towards those who come up FC Road, so that they can read it before they turn in.
export function placeLanePati({ road, lanes }) {
  const { side, laneDistance, along, behindWall, readFrom } = LANE_PATI;
  const lane = lanes.find(
    (candidate) =>
      candidate.side === side && Math.abs(candidate.distance - laneDistance) < 1
  );
  const farSide = side === 'west' ? 1 : -1;
  const { x, z } = lane.path.at(along, farSide * (lane.halfWidth + behindWall));
  const reader = road.at(lane.distance - readFrom);
  return { x, z, yaw: Math.atan2(reader.x - x, reader.z - z) };
}
