import { BUS_STOP, PASSENGERS } from '../config.js';
import { isInOpening } from '../street/kerbs.js';
import { signedOffset } from '../street/streetLayout.js';

const { spots: SPOTS } = PASSENGERS;
const SIDES = ['west', 'east'];
// The number of the main road in the list of roadGraph.js, before the lanes and the other roads.
export const MAIN_ROAD = 0;

// Whether something on the same side stands closer than `room` metres along the road.
function isBeside(things, { side, distance }, room) {
  return things.some(
    (thing) => thing.side === side && Math.abs(thing.distance - distance) < room
  );
}

// Whether a bus pulls in here.
function isAtBusStop({ places }, { side, distance }) {
  const { before, after } = BUS_STOP.kerb;
  return places.busStops.some(
    (stop) =>
      stop.side === side &&
      distance > stop.distance - before &&
      distance < stop.distance + after
  );
}

// Whether a passenger can stand here, and a rickshaw can stop in front of them.
function isFree(map, spot) {
  const { layout, kerbs, crossings, road } = map;
  const { side, distance } = spot;
  const isNear = (places, room) =>
    places.some((place) => Math.abs(place - distance) < room);
  return (
    !isInOpening(kerbs.openings, side, distance, SPOTS.openingRoom) &&
    !isAtBusStop(map, spot) &&
    !isNear(crossings, SPOTS.crossingRoom) &&
    !isNear(road.signals, SPOTS.signalRoom) &&
    Object.entries(SPOTS.rooms).every(
      ([kind, room]) => !isBeside(layout[kind], spot, room)
    )
  );
}

// Places that give a spot its name: the famous buildings, the gates of the colleges and the lanes.
function listNamedPlaces({ places, lanes }) {
  const famous = places.shops.filter(({ hasOwnBuilding }) => hasOwnBuilding);
  const gates = places.campuses.map(({ side, gate, name }) => ({
    side,
    name,
    distance: gate
  }));
  const corners = lanes.flatMap(({ name, side, distance }) => {
    const label = places.streetNames[name];
    return label ? [{ side, distance, name: `${label.name} corner` }] : [];
  });
  return [...famous, ...gates, ...corners];
}

// The name of the nearest known place on the same side of the road, or null.
function findName(namedPlaces, { side, distance }) {
  let nearest = null;
  let shortest = SPOTS.nameReach;
  for (const place of namedPlaces) {
    const apart = Math.abs(place.distance - distance);
    if (place.side !== side || apart > shortest) continue;
    nearest = place;
    shortest = apart;
  }
  return nearest?.name ?? null;
}

// The places at the kerbs of the other roads, between their first and last junction, because barricades
// close whatever lies beyond. `firstRoad` is the number of the first of them.
function findRouteSpots({ network, layout }, firstRoad) {
  const isClear = ({ x, z }) =>
    Object.entries(SPOTS.routeRooms).every(([kind, room]) =>
      layout[kind].every((thing) => Math.hypot(thing.x - x, thing.z - z) > room)
    );
  return network.routes.flatMap(({ path, kerbs, kerbHalfWidth, junctions, name }, i) => {
    const joined = junctions.filter(({ from, to }) => to > from);
    if (joined.length === 0) return [];
    const spots = [];
    for (const { side, from, to } of kerbs) {
      const end = Math.min(to, joined.at(-1).from) - SPOTS.junctionRoom;
      let distance = Math.max(from, joined[0].to) + SPOTS.junctionRoom;
      for (; distance < end; distance += SPOTS.step) {
        const { x, z, yaw } = path.at(distance, side * (kerbHalfWidth + SPOTS.fromKerb));
        if (!isClear({ x, z })) continue;
        const place = { x, z, yaw: yaw + (side * Math.PI) / 2, name: name ?? null };
        const sideName = side > 0 ? 'east' : 'west';
        spots.push({ road: firstRoad + i, side: sideName, distance, ...place });
      }
    }
    return spots;
  });
}

// All places at the kerb where passengers wait or get off, as { road, side, distance, x, z, yaw, name }.
// `road` is its number in the list of roadGraph.js, `distance` the metres along it, and 'east' its right
// side. They face the road, and `name` is null where nothing known is near. The list is the same for
// everybody, so messages only say which number of it they mean.
export function findKerbSpots(map) {
  const { road } = map;
  const namedPlaces = listNamedPlaces(map);
  const spots = [];
  for (const side of SIDES) {
    const last = road.end - SPOTS.endRoom;
    for (
      let distance = road.start + SPOTS.endRoom;
      distance < last;
      distance += SPOTS.step
    ) {
      const spot = { road: MAIN_ROAD, side, distance };
      if (!isFree(map, spot)) continue;
      const hasHedge = isBeside(map.layout.hedges, spot, SPOTS.hedgeRoom);
      const offset = signedOffset(side, hasHedge ? SPOTS.besideHedge : SPOTS.offset);
      const { x, z, yaw } = road.at(distance, offset);
      const turn = side === 'east' ? Math.PI / 2 : -Math.PI / 2;
      spots.push({ ...spot, x, z, yaw: yaw + turn, name: findName(namedPlaces, spot) });
    }
  }
  return [...spots, ...findRouteSpots(map, 1 + map.lanes.length)];
}
