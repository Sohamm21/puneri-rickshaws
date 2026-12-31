import { BUS_SHELTER } from '../config.js';
import { signedOffset } from './streetLayout.js';

const TO_ROAD = { east: Math.PI / 2, west: -Math.PI / 2 };

// Which way along the road is to the right for whoever looks at a stop from the road.
const getRight = (side) => (side === 'east' ? -1 : 1);

// Where the shelter of each stop { side, distance } stands, as { side, distance, x, z, yaw, ... }. `yaw` is that of the
// road beside it.
export function placeBusStops(stops, road) {
  return stops.map((stop) => ({
    ...stop,
    ...road.at(stop.distance, signedOffset(stop.side, BUS_SHELTER.offset))
  }));
}

// A place in a shelter, `x` metres to its right and `out` towards the road from its middle, as { distance, x, z, yaw }.
// `yaw` faces the road for people, who look along -z.
export function getPlaceAtStop({ side, distance }, { x, out }, road) {
  const along = distance + getRight(side) * x;
  const place = road.at(along, signedOffset(side, BUS_SHELTER.offset - out));
  return { ...place, distance: along, yaw: place.yaw + TO_ROAD[side] };
}

// Everybody who waits for a bus, as { side, distance, x, z, yaw, does, isSitting }. Always the same for the same map,
// because a rickshaw can run into them.
export function placeBusStopPeople({ road, layout }) {
  return layout.busStops.flatMap((stop, i) =>
    BUS_SHELTER.people
      .filter(
        (_, number) => number !== BUS_SHELTER.leftOut[i % BUS_SHELTER.leftOut.length]
      )
      .map(({ turn, does, ...spot }) => {
        const place = getPlaceAtStop(stop, spot, road);
        // Buses come from the south.
        const yaw = place.yaw + Math.sign(TO_ROAD[stop.side]) * turn;
        return { ...place, side: stop.side, yaw, does, isSitting: does === 'sit' };
      })
  );
}
