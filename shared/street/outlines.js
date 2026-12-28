// Building outlines are lists of [x, z] corners.

// Where a line from (x, z) in direction (dx, dz) crosses the wall from a to b, or null.
export function hitWall(x, z, dx, dz, a, b) {
  const wallX = b[0] - a[0];
  const wallZ = b[1] - a[1];
  const cross = dx * wallZ - dz * wallX;
  if (Math.abs(cross) < 1e-6) return null;
  const along = ((a[0] - x) * wallZ - (a[1] - z) * wallX) / cross;
  const position = ((a[0] - x) * dz - (a[1] - z) * dx) / cross;
  if (along < 0 || position < 0 || position > 1) return null;
  return { along, position, a, b };
}

export function isInsideOutline(outline, x, z) {
  let isInside = false;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length];
    const crosses = az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax;
    if (crosses) isInside = !isInside;
  });
  return isInside;
}

// Points spread evenly over a four-cornered plot, edges included.
export function samplePlot([a, b, c, d], count = 5) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const across = i / (count - 1);
    for (let j = 0; j < count; j++) {
      const up = j / (count - 1);
      const mix = (axis) =>
        (a[axis] * (1 - across) + b[axis] * across) * (1 - up) +
        (d[axis] * (1 - across) + c[axis] * across) * up;
      points.push([mix(0), mix(1)]);
    }
  }
  return points;
}

// The outline of a square of `halfWidth` around a post or a trunk.
export function getSquare({ x, z }, halfWidth) {
  return [
    [x - halfWidth, z - halfWidth],
    [x + halfWidth, z - halfWidth],
    [x + halfWidth, z + halfWidth],
    [x - halfWidth, z + halfWidth]
  ];
}

const SEARCH_RANGE = 90;

// Returns a function giving the distance from a point to the first building in a direction.
export function createClearDistance(buildings) {
  return function getClearDistance(x, z, dx, dz) {
    let nearest = Infinity;
    for (const { outline } of buildings) {
      const [cornerX, cornerZ] = outline[0];
      if (Math.hypot(cornerX - x, cornerZ - z) > SEARCH_RANGE) continue;
      outline.forEach((a, i) => {
        const hit = hitWall(x, z, dx, dz, a, outline[(i + 1) % outline.length]);
        if (hit) nearest = Math.min(nearest, hit.along);
      });
    }
    return nearest;
  };
}
