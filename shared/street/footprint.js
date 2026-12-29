// Directions of a vehicle's nose and right-hand side.
function getAxes({ yaw }) {
  return [
    { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    { x: Math.cos(yaw), z: -Math.sin(yaw) }
  ];
}

// Half the length of a vehicle's shadow along `axis`.
function getReach(vehicle, axis, { halfWidth, halfLength }) {
  const [nose, right] = getAxes(vehicle);
  return (
    halfLength * Math.abs(nose.x * axis.x + nose.z * axis.z) +
    halfWidth * Math.abs(right.x * axis.x + right.z * axis.z)
  );
}

// Whether two vehicles would stand inside each other. Each one is { x, z, yaw } with its own
// { halfWidth, halfLength }, unless `size` gives one for both.
export function areTouching(first, second, size = null) {
  // Two rectangles are apart if there is a gap between them along any of their sides.
  return [...getAxes(first), ...getAxes(second)].every((axis) => {
    const apart = Math.abs((first.x - second.x) * axis.x + (first.z - second.z) * axis.z);
    return (
      apart <
      getReach(first, axis, size ?? first) + getReach(second, axis, size ?? second)
    );
  });
}

// Whether the point { x, z } is within a vehicle's shadow.
export function isInside({ x, z }, vehicle) {
  const [nose, right] = getAxes(vehicle);
  const dx = x - vehicle.x;
  const dz = z - vehicle.z;
  return (
    Math.abs(dx * nose.x + dz * nose.z) <= vehicle.halfLength &&
    Math.abs(dx * right.x + dz * right.z) <= vehicle.halfWidth
  );
}

// The ways to move `first` straight out of `second`, one through each kind of side: directions { x, z } with a `depth`
// in metres. Empty if they do not touch. Each one has its own { x, z, yaw, halfWidth, halfLength }.
export function getWaysOut(first, second) {
  const ways = [...getAxes(first), ...getAxes(second)].map((axis) => {
    const apart = (first.x - second.x) * axis.x + (first.z - second.z) * axis.z;
    const depth =
      getReach(first, axis, first) + getReach(second, axis, second) - Math.abs(apart);
    const away = apart < 0 ? -1 : 1;
    return { x: axis.x * away, z: axis.z * away, depth };
  });
  return ways.every(({ depth }) => depth > 0) ? ways : [];
}

// The way out through the side that `side` { x, z } points out of, for two who touch. It stays the same side however deep
// they get into each other, while the shortest way changes to another one.
export function getWayThrough(first, second, side) {
  let best = null;
  for (const axis of [...getAxes(first), ...getAxes(second)]) {
    const along = axis.x * side.x + axis.z * side.z;
    if (best && Math.abs(along) <= best.along) continue;
    const sign = along < 0 ? -1 : 1;
    const [x, z] = [axis.x * sign, axis.z * sign];
    const reach = getReach(first, axis, first) + getReach(second, axis, second);
    const depth = reach - (first.x - second.x) * x - (first.z - second.z) * z;
    best = { x, z, depth, along: Math.abs(along) };
  }
  return { x: best.x, z: best.z, depth: best.depth };
}

// The shortest of these ways, or null if they do not touch.
export function getPushOut(first, second) {
  let shortest = null;
  for (const way of getWaysOut(first, second))
    if (!shortest || way.depth < shortest.depth) shortest = way;
  return shortest;
}
