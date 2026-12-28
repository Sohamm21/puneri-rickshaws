import { isAtGate } from '../../../shared/street/routeLandmarks.js';

// The green of the boards on the main road.
export const BOARD_COLOUR = '#0b5a34';
const BOARD = { y: 2.6, width: 2.6 };
// Metres from the kerb and from the corner to the middle of a board.
const FROM_KERB = 1.1;
const FROM_CORNER = 0.9;
// Shorter pieces of kerb between two junctions have no room for a board.
const SHORTEST_KERB = 6;
// Metres of road without a kerb that make a junction.
const LEAST_GAP = 5;
// Where else a board goes, in metres along the road, if there is no footpath at its place or something
// stands there. Corners are round, and only the way into the road leads out of them.
const SHIFTS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6];
const ROOM = { post: 1.7, board: 3 };

// The pieces of kerb on one side that are long enough, in order along the road.
function getKerbs({ kerbs }, side) {
  return kerbs
    .filter((kerb) => kerb.side === side && kerb.to - kerb.from > SHORTEST_KERB)
    .sort((one, other) => one.from - other.from);
}

// Boards at both corners where a road begins. Each is turned halfway towards the other corner, so that
// drivers on the road that it joins can read one of them before they get there.
function findCornerPlaces(route) {
  const { path } = route;
  return [-1, 1].flatMap((side) => {
    const kerbs = getKerbs(route, side);
    if (kerbs.length === 0) return [];
    return [
      { along: kerbs[0].from + FROM_CORNER, end: -1, inwards: 1 },
      { along: kerbs.at(-1).to - FROM_CORNER, end: 1, inwards: -1 }
    ].map(({ along, end, inwards }) => ({
      side,
      along,
      inwards,
      // Paths face the way they go, and boards against it.
      yaw: path.at(along).yaw + (end > 0 ? Math.PI : 0) + (side * end * Math.PI) / 4
    }));
  });
}

// Boards opposite the roads that join, for whoever comes out of them.
function findOppositePlaces(route) {
  const { path } = route;
  return [-1, 1].flatMap((side) => {
    const kerbs = getKerbs(route, side);
    return kerbs.slice(1).flatMap(({ from }, i) => {
      const { to } = kerbs[i];
      const along = (from + to) / 2;
      const isKerb = getKerbs(route, -side).some(
        (kerb) => along > kerb.from + 2 && along < kerb.to - 2
      );
      if (from - to < LEAST_GAP || !isKerb) return [];
      const yaw = path.at(along).yaw + (side * Math.PI) / 2;
      return [{ side: -side, along, inwards: 0, yaw }];
    });
  });
}

// The boards with the names of the roads around the main road, at every junction, as signs for signs.js.
export function placeNameBoards({ network, layout }) {
  const things = [...layout.trees, ...layout.lamps];
  const boards = [];
  const isFree = (list, { x, z }, room) =>
    list.every((thing) => Math.hypot(thing.x - x, thing.z - z) > room);
  for (const route of network.routes.filter(({ name }) => name)) {
    const { path, kerbHalfWidth, name, marathi } = route;
    const places = [...findCornerPlaces(route), ...findOppositePlaces(route)];
    for (const { side, along, inwards, yaw } of places) {
      const offset = side * (kerbHalfWidth + FROM_KERB);
      const free = SHIFTS.map((shift) => along + (inwards * Math.abs(shift) || shift))
        .filter((spot) => !isAtGate(route, side, spot, ROOM.post))
        .map((spot) => path.at(spot, offset))
        .find(
          (place) =>
            network.getRouteGround(place.x, place.z) === 'footpath' &&
            isFree(things, place, ROOM.post) &&
            isFree(boards, place, ROOM.board)
        );
      if (!free) continue;
      const { x, z } = free;
      boards.push({ name, marathi, colour: BOARD_COLOUR, x, z, yaw, ...BOARD });
    }
  }
  return boards;
}
