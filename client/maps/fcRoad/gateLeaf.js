import * as THREE from 'three';
import { box } from '../../geometry.js';
import { bar } from '../../world/street/landmarkParts.js';

const BAR = 0.03;
const FRAME = 0.06;
const GRID = 0.2;
const CORNER = 0.24;
const FLOOR_GAP = 0.12;

// An iron grid gate as a list of geometries. It hangs on x = 0, reaches to x = `width`, and has a cut
// corner at the top of its free end.
export function createGateLeaf(width, height) {
  const top = height - FRAME / 2;
  const middle = (FLOOR_GAP + height) / 2;
  const columns = Math.round(width / GRID);
  const rows = Math.round((height - FLOOR_GAP) / GRID);
  const uprights = Array.from({ length: columns - 1 }, (_, i) => {
    const x = ((i + 1) * width) / columns;
    const barTop = top - Math.max(0, x - (width - CORNER));
    return box(BAR, barTop - FLOOR_GAP, BAR, x, (barTop + FLOOR_GAP) / 2, 0);
  });
  const rails = Array.from({ length: rows - 1 }, (_, i) =>
    box(width, BAR, BAR, width / 2, FLOOR_GAP + ((i + 1) * (top - FLOOR_GAP)) / rows, 0)
  );
  const rings = Array.from({ length: Math.floor(width / 0.6) }, (_, i) =>
    new THREE.TorusGeometry(0.085, 0.016, 3, 8).translate(0.4 + i * 0.6, middle, 0)
  );
  return [
    ...uprights,
    ...rails,
    ...rings,
    box(FRAME, height - FLOOR_GAP, FRAME, 0, middle, 0),
    box(FRAME, top - CORNER - FLOOR_GAP, FRAME, width, (top - CORNER + FLOOR_GAP) / 2, 0),
    box(width, FRAME, FRAME, width / 2, FLOOR_GAP, 0),
    box(width - CORNER, FRAME, FRAME, (width - CORNER) / 2, top, 0),
    bar([width - CORNER, top], [width, top - CORNER], FRAME, FRAME, 0)
  ];
}
