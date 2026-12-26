import { loft } from '../../geometry.js';

const MIN_SEGMENTS = 4;

// Returns a function that makes smooth shapes through oval rings of
// [x, y, z, halfWidth, halfDepth], from bottom to top. Lower detail gives them fewer sides.
export function createRounded(detail) {
  return function rounded(rings, segments = 8, minSegments = MIN_SEGMENTS) {
    const count = Math.max(minSegments, Math.round(segments * detail));
    return loft(
      rings.map(([x, y, z, halfWidth, halfDepth]) =>
        Array.from({ length: count + 1 }, (_, i) => {
          const angle = (i / count) * Math.PI * 2;
          return [x + Math.cos(angle) * halfWidth, y, z + Math.sin(angle) * halfDepth];
        })
      )
    );
  };
}
