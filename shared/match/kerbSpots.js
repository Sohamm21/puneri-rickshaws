import { PASSENGERS } from '../config.js';
import { isInOpening } from '../street/kerbs.js';
import { signedOffset } from '../street/streetLayout.js';

const { spots: SPOTS } = PASSENGERS;
const SIDES = ['west', 'east'];

// Whether something on the same side stands closer than `room` metres along the road.
function isBeside(things, { side, distance }, room) {
  return things.some(
    (thing) => thing.side === side && Math.abs(thing.distance - distance) < room
  );
}

// Whether a passenger can stand here, and a rickshaw can stop in front of them.
function isFree({ layout, kerbs, crossings, road }, spot) {
  const { side, distance } = spot;
  const isNear = (places, room) =>
    places.some((place) => Math.abs(place - distance) < room);
  return (
    !isInOpening(kerbs.openings, side, distance, SPOTS.openingRoom) &&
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

// All places at the kerb of the main road where passengers wait or get off, as { side, distance, x,
// z, yaw, name }. They face the road, and `name` is null where nothing known is near. The list is
// the same for everybody, so messages only say which number of it they mean.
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
      const spot = { side, distance };
      if (!isFree(map, spot)) continue;
      const hasHedge = isBeside(map.layout.hedges, spot, SPOTS.hedgeRoom);
      const offset = signedOffset(side, hasHedge ? SPOTS.besideHedge : SPOTS.offset);
      const { x, z, yaw } = road.at(distance, offset);
      const turn = side === 'east' ? Math.PI / 2 : -Math.PI / 2;
      spots.push({ ...spot, x, z, yaw: yaw + turn, name: findName(namedPlaces, spot) });
    }
  }
  return spots;
}
