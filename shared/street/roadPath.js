import { clamp, lerp } from '../math.js';

function createSegments(points) {
  let start = 0;
  return points.slice(1).map(([endX, endZ], i) => {
    const [x, z] = points[i];
    const length = Math.hypot(endX - x, endZ - z);
    const segment = {
      x,
      z,
      length,
      start,
      directionX: (endX - x) / length,
      directionZ: (endZ - z) / length
    };
    start += length;
    return segment;
  });
}

// Locates things along a road by distance from its start and sideways offset in metres.
// Positive offsets are to the right when facing along the road.
export function createRoadPath(points) {
  const segments = createSegments(points);
  const last = segments.at(-1);
  const length = last.start + last.length;

  function segmentIndexAt(distance) {
    const index = segments.findIndex(
      (segment) => distance < segment.start + segment.length
    );
    return index < 0 ? segments.length - 1 : index;
  }

  // Blends towards the neighbouring segments so edges stay smooth round bends.
  function directionAt(index, along) {
    const segment = segments[index];
    const neighbour =
      segments[clamp(index + (along < 0.5 ? -1 : 1), 0, segments.length - 1)];
    const weight = Math.min(Math.abs(along - 0.5), 0.5);
    const x = lerp(segment.directionX, neighbour.directionX, weight);
    const z = lerp(segment.directionZ, neighbour.directionZ, weight);
    const size = Math.hypot(x, z);
    return { x: x / size, z: z / size };
  }

  // Distances before the start or past the end continue in a straight line.
  function at(distance, offset = 0) {
    const index = segmentIndexAt(distance);
    const segment = segments[index];
    const travelled = distance - segment.start;
    const direction = directionAt(index, travelled / segment.length);
    return {
      x: segment.x + segment.directionX * travelled - direction.z * offset,
      z: segment.z + segment.directionZ * travelled + direction.x * offset,
      yaw: Math.atan2(-direction.x, -direction.z)
    };
  }

  function nearest(x, z) {
    let best = { gap: Infinity };
    for (const segment of segments) {
      const { directionX, directionZ } = segment;
      const deltaX = x - segment.x;
      const deltaZ = z - segment.z;
      const along = clamp(deltaX * directionX + deltaZ * directionZ, 0, segment.length);
      const gap = Math.hypot(deltaX - directionX * along, deltaZ - directionZ * along);
      if (gap >= best.gap) continue;
      const isRight = deltaZ * directionX - deltaX * directionZ >= 0;
      best = { gap, distance: segment.start + along, offset: isRight ? gap : -gap };
    }
    return { distance: best.distance, offset: best.offset };
  }

  return { length, at, nearest };
}
