import { describe, expect, it } from 'vitest';
import { branch } from '../client/world/street/branch.js';
import { growTree } from '../client/world/street/treeGrowth.js';
import { TREE_KINDS } from '../client/world/street/treeKinds.js';
import { chooseKinds } from '../client/world/street/trees.js';
import { STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { BILLBOARDS } from '../shared/maps/fcRoad/places.js';
import { TREE_TRUNK_RADIUS } from '../shared/street/streetLayout.js';
import { findTreeGaps } from '../shared/street/treeGaps.js';
import { createRandom } from '../shared/random.js';

// Taller than any bus, and than the view of the chase camera.
const HEADROOM = 4.4;

describe('trees', () => {
  const grown = TREE_KINDS.map((kind) => ({
    kind,
    tree: growTree(kind, createRandom(kind.seed))
  }));
  const { road, layout } = loadMap();
  const { trees } = layout;

  it('reach further over the road than back to the houses', () => {
    for (const { tree } of grown) {
      const across = tree.clumps.map(([x]) => x);
      expect(Math.max(...across)).toBeGreaterThan(-Math.min(...across));
    }
  });

  it('keep their leaves above the traffic', () => {
    const smallest = Math.min(...trees.map(({ scale }) => scale));
    for (const { kind, tree } of grown) {
      const lowest = Math.min(...tree.clumps.map(([, y]) => y));
      expect((lowest - kind.leaves.size * 0.75) * smallest).toBeGreaterThan(HEADROOM);
    }
  });

  it('stand straight where a rickshaw can hit them', () => {
    for (const { tree } of grown) {
      const [x, , z] = tree.trunkAt(1);
      expect(Math.hypot(x, z)).toBeLessThan(0.12);
    }
  });

  it('keep their trunks on the footpath', () => {
    for (const { scale, x, z } of trees) {
      const offset = Math.abs(road.nearest(x, z).offset);
      expect(offset - TREE_TRUNK_RADIUS * scale).toBeGreaterThan(STREET.roadHalfWidth);
    }
  });

  it('leave the billboards free', () => {
    for (const board of BILLBOARDS) {
      const inFront = trees.filter(
        ({ side, distance }) =>
          side === board.side && Math.abs(distance - board.distance) < 11
      );
      expect(inFront).toEqual([]);
    }
  });

  it('fill gaps without crowding the others or standing where they may not', () => {
    const added = findTreeGaps({
      distances: [0, 40, 50],
      from: 0,
      to: 60,
      isAllowed: (distance) => distance < 12 || distance > 18
    });
    expect(added).toEqual([10.5, 21]);
  });

  it('never have the same shape twice in a row', () => {
    const kinds = chooseKinds(trees);
    kinds.slice(1).forEach((kind, i) => expect(kind).not.toBe(kinds[i]));
    expect(new Set(kinds).size).toBe(TREE_KINDS.length);
  });

  it('have branches whose surface faces outwards', () => {
    const { position, normal } = branch(
      [
        [0, 0, 0],
        [0, 2, 0]
      ],
      [0.3, 0.2],
      8
    ).attributes;
    for (let i = 0; i < position.count; i++) {
      const outwards =
        position.getX(i) * normal.getX(i) + position.getZ(i) * normal.getZ(i);
      expect(outwards).toBeGreaterThan(0);
    }
  });
});
