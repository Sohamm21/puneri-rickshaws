import { PASSENGERS } from '../../shared/config.js';
import { getKilometres } from '../../shared/match/fares.js';

const { pickupReach, dropReach } = PASSENGERS;

// Says how to get to spots of kerbSpots.js along the `road`.
export function createWayFinder(road, spots) {
  // How to get from a driving state to a spot: kilometres of the game along the road, which way it is
  // in radians clockwise from the nose, and whether it is within `reach` metres.
  function find({ x, z, yaw }, index, reach) {
    const spot = spots[index];
    const [dx, dz] = [spot.x - x, spot.z - z];
    const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const metres = Math.abs(road.nearest(x, z).distance - spot.distance);
    return {
      kilometres: getKilometres(metres),
      turn: Math.atan2(right, ahead),
      isThere: Math.hypot(dx, dz) <= reach
    };
  }

  // The same for the nearest of several passengers, or null without any.
  function findNearest(state, passengers) {
    const ways = passengers.map(({ spot }) => find(state, spot, pickupReach));
    return ways.reduce(
      (best, way) => (best && best.kilometres <= way.kilometres ? best : way),
      null
    );
  }

  // The same for where the passenger on board gets off.
  const findDrop = (state, index) => find(state, index, dropReach);

  return { findDrop, findNearest, getName: (index) => spots[index].name };
}
