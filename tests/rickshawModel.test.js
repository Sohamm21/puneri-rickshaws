import { Box3, BufferAttribute, BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createBody } from '../client/rickshaw/body.js';
import { HEADLIGHT } from '../client/rickshaw/front.js';
import {
  getFrontPoint,
  getFrontPointAt,
  getTurn
} from '../client/rickshaw/frontShape.js';
import { createRickshawMaterials } from '../client/rickshaw/materials.js';
import { EXHAUST, RICKSHAW } from '../shared/config.js';

const materials = createRickshawMaterials();
let body;

// What is made of a material, or one of the FITTINGS, which share a mesh.
function findPiece(name) {
  const { geometry, material } = body.children.find(
    (mesh) => mesh.material === (materials[name] ?? materials.fittings)
  );
  if (materials[name]) return new Mesh(geometry, material);
  const places = geometry.userData.ranges
    .filter((range) => range.name === name)
    .flatMap(({ start, count }) => [
      ...geometry.attributes.position.array.subarray(start * 3, (start + count) * 3)
    ]);
  const piece = new BufferGeometry().setAttribute(
    'position',
    new BufferAttribute(new Float32Array(places), 3)
  );
  return new Mesh(piece, material);
}

const getBounds = (name) => new Box3().setFromObject(findPiece(name));

// Whether a straight line between two points in the rickshaw meets a piece.
function isBlocked(from, to, name) {
  const start = new Vector3(...from);
  const way = new Vector3(...to).sub(start);
  const ray = new Raycaster(start, way.clone().normalize(), 0, way.length());
  return ray.intersectObject(findPiece(name)).length > 0;
}

beforeAll(() => {
  body = createBody(materials);
  body.updateMatrixWorld(true);
});

describe('rickshaw body', () => {
  it('stays as large as the shape that collides', () => {
    for (const name of ['paint', 'hood', 'yellow']) {
      const { min, max } = getBounds(name);
      expect(max.x).toBeLessThan(RICKSHAW.halfWidth + 0.04);
      expect(max.z).toBeLessThan(RICKSHAW.halfLength + 0.04);
      expect(min.z).toBeGreaterThan(-RICKSHAW.halfLength);
    }
  });

  it('uses one mesh for each material', () => {
    expect(body.children).toHaveLength(Object.keys(materials).length);
  });

  it('shows its panes from both sides in one draw call', () => {
    const { position, normal } = findPiece('glass').geometry.attributes;
    const half = position.count / 2;
    // The first corner of every triangle is the same one on both sides.
    for (let i = 0; i < half; i += 3) {
      expect(position.getX(i)).toBe(position.getX(i + half));
      expect(normal.getZ(i)).toBeCloseTo(-normal.getZ(i + half));
    }
  });

  it('has a hollow that the front wheel can steer and spring in', () => {
    const axle = -RICKSHAW.wheelbase / 2;
    const top = RICKSHAW.wheelRadius * 2 + RICKSHAW.suspension.travel;
    for (const x of [-0.15, 0, 0.15]) {
      const [, , z] = getFrontPointAt(x, top - 0.1);
      expect(z).toBeGreaterThan(axle + RICKSHAW.wheelRadius);
    }
  });

  it('can be seen through from the back window to the windscreen', () => {
    const [from, to] = [
      [0.2, 1.25, 2],
      [0.2, 1.25, -2]
    ];
    expect(isBlocked(from, to, 'glass')).toBe(true);
    for (const name of ['hood', 'yellow', 'paint']) {
      expect(isBlocked(from, to, name)).toBe(false);
    }
  });

  it('has its headlights and exhaust where their glow and smoke are', () => {
    const lamps = getBounds('headlight');
    expect(lamps.max.x).toBeCloseTo(HEADLIGHT.x + HEADLIGHT.radius, 2);
    expect(lamps.min.z).toBeCloseTo(HEADLIGHT.z, 1);
    expect(getBounds('trim').max.z).toBeCloseTo(EXHAUST.pipe.back, 1);
  });

  it('finds the same place on the front by metres as by turn', () => {
    const [x, , z] = getFrontPoint(getTurn(0.4, 1.2), 1.2);
    expect(x).toBeCloseTo(0.4);
    expect(z).toBeLessThan(-0.9);
  });
});
