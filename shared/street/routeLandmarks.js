// The parts { from, to } of one side of a route that a gate stands in, `room` metres wider on both sides,
// in order along the route.
export function getGateRanges({ landmarks = [] }, side, room = 0) {
  return landmarks
    .filter((landmark) => landmark.side === side && landmark.gateWidth)
    .map(({ along, gateWidth }) => ({
      from: along - gateWidth / 2 - room,
      to: along + gateWidth / 2 + room
    }))
    .sort((one, other) => one.from - other.from);
}

// Whether a place along a route is in front of a gate, or up to `room` metres beside it.
export function isAtGate(route, side, along, room = 0) {
  return getGateRanges(route, side, room).some(
    ({ from, to }) => along > from && along < to
  );
}

// The open grounds of the landmarks of a route, as the four corners of each. They begin at the wall.
export function traceGrounds({ path, halfWidth, landmarks = [] }) {
  return landmarks
    .filter(({ grounds }) => grounds)
    .map(({ side, grounds: { from, to, depth } }) =>
      [
        [from, 0],
        [to, 0],
        [to, depth],
        [from, depth]
      ].map(([along, behind]) => {
        const { x, z } = path.at(along, side * (halfWidth + behind));
        return [x, z];
      })
    );
}
