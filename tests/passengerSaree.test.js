import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createPassengerSeat } from '../client/bike/passenger.js';

const HIP = 0.96;

// Every edge of the passenger's clothes, as its length when she stands and when she sits.
function measureEdges(mesh) {
  mesh.updateMatrixWorld(true);
  const { position, limb } = mesh.geometry.attributes;
  const { array: index } = mesh.geometry.index;
  const points = Array.from({ length: position.count }, (_, i) => ({
    standing: new Vector3().fromBufferAttribute(position, i),
    sitting: mesh.applyBoneTransform(i, new Vector3().fromBufferAttribute(position, i)),
    isLimb: limb.getW(i) !== 0 || limb.getX(i) !== 0
  }));
  const edges = [];
  for (let i = 0; i < index.length; i += 3) {
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [2, 0]
    ]) {
      const [from, to] = [points[index[i + a]], points[index[i + b]]];
      if (from.isLimb || to.isLimb) continue;
      edges.push({
        stretch:
          from.sitting.distanceTo(to.sitting) - from.standing.distanceTo(to.standing),
        from
      });
    }
  }
  return { points, edges };
}

describe('a passenger in a saree on a bike', () => {
  it('sits in cloth that is not torn, with its loose end hanging down her back', () => {
    const context = new Proxy(
      {},
      { get: () => () => ({ addColorStop() {} }), set: () => true }
    );
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => context })
    });
    const seat = createPassengerSeat('near');
    vi.unstubAllGlobals();
    seat.show({ kind: 'kaku', id: 3 });
    const { points, edges } = measureEdges(seat.getSitting().mesh);

    expect(Math.max(...edges.map(({ stretch }) => stretch))).toBeLessThan(0.16);
    // She faces left, so her back is on the right.
    const behind = points.filter(({ sitting, isLimb }) => !isLimb && sitting.x > 0.13);
    expect(Math.min(...behind.map(({ sitting }) => sitting.y))).toBeLessThan(HIP - 0.2);
  });
});
