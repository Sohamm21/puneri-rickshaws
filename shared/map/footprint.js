// Directions of a parked vehicle's nose and right-hand side.
function getAxes({ yaw }) {
  return [
    { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    { x: Math.cos(yaw), z: -Math.sin(yaw) }
  ];
}

// Whether two parked vehicles of the same size would stand inside each other. Each one is
// { x, z, yaw }, and `size` is their { halfWidth, halfLength }.
export function areTouching(first, second, { halfWidth, halfLength }) {
  const reachAlong = (vehicle, axis) => {
    const [nose, right] = getAxes(vehicle);
    return (
      halfLength * Math.abs(nose.x * axis.x + nose.z * axis.z) +
      halfWidth * Math.abs(right.x * axis.x + right.z * axis.z)
    );
  };
  // Two rectangles are apart if there is a gap between them along any of their sides.
  return [...getAxes(first), ...getAxes(second)].every((axis) => {
    const apart = Math.abs((first.x - second.x) * axis.x + (first.z - second.z) * axis.z);
    return apart < reachAlong(first, axis) + reachAlong(second, axis);
  });
}
