// Something that lies on the road, as people who walk across see it: like a standing vehicle. It has
// to be { x, z, halfLength }, and may lie in any direction.
export function describeRoadblock(road, { x, z, halfLength }) {
  const { distance, offset } = road.nearest(x, z);
  return {
    distance,
    offset,
    halfWidth: halfLength,
    halfLength,
    speed: 0,
    direction: 1
  };
}
