import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createRouteSurfaces } from '../client/world/routes/surfaces.js';
import { createPotholeView } from '../client/world/street/potholes.js';
import { createRoadWear } from '../client/world/street/roadWear.js';
import { createSurfaces } from '../client/world/street/surfaces.js';
import { createTyreMarks } from '../client/world/street/tyreMarks.js';
import { loadMap } from '../shared/maps/index.js';

vi.mock('../client/canvasTexture.js', () => ({ createCanvasTexture: () => ({}) }));

// Metres between the places that are looked at.
const STEP = 0.5;
// Layers closer than this flicker from far away, unless they look the same or cross at an angle.
const LEAST_GAP = 0.0045;
const SAME_SLOPE = 0.003;
const HIGHEST = 0.15;
// How different the place in a picture, or the wear, may be for the same look.
const SAME_LOOK = 0.03;

// Calls `visit` for every nearly level triangle of a group, with its corners as [x, y, z, ...look].
function visitTriangles(group, visit) {
  group.updateMatrixWorld(true);
  group.traverse((mesh) => {
    if (!mesh.geometry) return;
    const { attributes, index } = mesh.geometry;
    const { position } = attributes;
    const look = attributes.splatSpot ?? attributes.tarWear;
    const copies = mesh.isInstancedMesh ? mesh.count : 1;
    for (let copy = 0; copy < copies; copy++) {
      const matrix = mesh.matrixWorld.clone();
      if (mesh.isInstancedMesh) {
        const own = new THREE.Matrix4();
        mesh.getMatrixAt(copy, own);
        matrix.multiply(own);
      }
      const corners = Array.from({ length: position.count }, (_, i) => [
        ...new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix),
        look?.getX(i) ?? 0,
        look?.getY(i) ?? 0
      ]);
      const count = index?.count ?? position.count;
      for (let i = 0; i < count; i += 3) {
        const triangle = [0, 1, 2].map((j) => corners[index ? index.getX(i + j) : i + j]);
        if (triangle.every(([, y]) => y < HIGHEST)) visit(triangle, mesh.material);
      }
    }
  });
}

// All layers at every place of a grid, as lists of { name, material, x, z, y, slope, look }.
function findLayers(groups) {
  const places = new Map();
  for (const [name, group] of Object.entries(groups)) {
    visitTriangles(group, ([a, b, c], material) => {
      const size = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(size) < 1e-6) return;
      const sharesAt = (x, z) => {
        const first = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / size;
        const second = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / size;
        return [first, second, 1 - first - second];
      };
      const mix = (shares, axis) =>
        shares[0] * a[axis] + shares[1] * b[axis] + shares[2] * c[axis];
      const [xs, zs] = [0, 2].map((axis) => [a[axis], b[axis], c[axis]]);
      for (let i = Math.ceil(Math.min(...xs) / STEP); i * STEP <= Math.max(...xs); i++) {
        for (
          let j = Math.ceil(Math.min(...zs) / STEP);
          j * STEP <= Math.max(...zs);
          j++
        ) {
          const [x, z] = [i * STEP, j * STEP];
          const shares = sharesAt(x, z);
          if (Math.min(...shares) < 0) continue;
          const y = mix(shares, 1);
          const slope = [mix(sharesAt(x + 1, z), 1) - y, mix(sharesAt(x, z + 1), 1) - y];
          const look = [mix(shares, 3), mix(shares, 4)];
          const key = `${i},${j}`;
          if (!places.has(key)) places.set(key, []);
          places.get(key).push({ name, material, x, z, y, slope, look });
        }
      }
    });
  }
  return [...places.values()];
}

const getDistance = ([x, z], [toX, toZ]) => Math.hypot(toX - x, toZ - z);

// Whether two layers at one place would flicker through each other.
function isFlickering(one, other) {
  if (Math.abs(one.y - other.y) > LEAST_GAP) return false;
  if (getDistance(one.slope, other.slope) > SAME_SLOPE) return false;
  // Whatever writes no depth is always drawn in the same order.
  if (!one.material.depthWrite && !other.material.depthWrite) return false;
  return one.material !== other.material || getDistance(one.look, other.look) > SAME_LOOK;
}

describe('the layers of the ground', () => {
  const map = loadMap();
  const { road, lanes, potholes, speedBreakers } = map;
  const places = findLayers({
    street: createSurfaces(map),
    routes: createRouteSurfaces(map),
    wear: createRoadWear(road, lanes, potholes, speedBreakers),
    marks: createTyreMarks(map),
    potholes: createPotholeView(road, potholes)
  });

  it('are never so close that they flicker', () => {
    const flickering = places.flatMap((layers) => {
      const top = Math.max(
        ...layers.filter(({ material }) => material.depthWrite).map(({ y }) => y)
      );
      // What lies under something else cannot be seen.
      const seen = layers.filter(({ y }) => y > top - LEAST_GAP);
      return seen.flatMap((one, i) =>
        seen
          .slice(i + 1)
          .filter((other) => isFlickering(one, other))
          .map((other) => `${one.name} and ${other.name} at ${one.x}, ${one.z}`)
      );
    });
    expect(places.length).toBeGreaterThan(10000);
    expect(flickering).toEqual([]);
  });
});
