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

// The shortest way to move `first` out of `second`: a direction { x, z } and a `depth` in metres.
// Returns null if they do not touch. Each one has its own { x, z, yaw, halfWidth, halfLength }.
export function getPushOut(first, second) {
  let shortest = null;
  for (const axis of [...getAxes(first), ...getAxes(second)]) {
    const apart = (first.x - second.x) * axis.x + (first.z - second.z) * axis.z;
    const depth =
      getReach(first, axis, first) + getReach(second, axis, second) - Math.abs(apart);
    if (depth <= 0) return null;
    if (shortest && depth >= shortest.depth) continue;
    const away = apart < 0 ? -1 : 1;
    shortest = { x: axis.x * away, z: axis.z * away, depth };
  }
  return shortest;
}
