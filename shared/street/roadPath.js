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
  const box = {
    minX: Math.min(...points.map(([x]) => x)),
    maxX: Math.max(...points.map(([x]) => x)),
    minZ: Math.min(...points.map(([, z]) => z)),
    maxZ: Math.max(...points.map(([, z]) => z))
  };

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

  // Whether the path comes closer than `reach` metres to a place. Quicker than `nearest` for whatever is
  // far away.
  function isWithin(x, z, reach) {
    const isInBox =
      x > box.minX - reach &&
      x < box.maxX + reach &&
      z > box.minZ - reach &&
      z < box.maxZ + reach;
    return isInBox && Math.abs(nearest(x, z).offset) < reach;
  }

  function nearest(x, z) {
    let least = Infinity;
    let best = null;
    let bestAlong = 0;
    for (const segment of segments) {
      const { directionX, directionZ } = segment;
      const deltaX = x - segment.x;
      const deltaZ = z - segment.z;
      const along = clamp(deltaX * directionX + deltaZ * directionZ, 0, segment.length);
      const gapX = deltaX - directionX * along;
      const gapZ = deltaZ - directionZ * along;
      const squared = gapX * gapX + gapZ * gapZ;
      if (squared >= least) continue;
      least = squared;
      best = segment;
      bestAlong = along;
    }
    const gap = Math.sqrt(least);
    const isRight = (z - best.z) * best.directionX - (x - best.x) * best.directionZ >= 0;
    return { distance: best.start + bestAlong, offset: isRight ? gap : -gap };
  }

  return { length, at, nearest, isWithin };
}
