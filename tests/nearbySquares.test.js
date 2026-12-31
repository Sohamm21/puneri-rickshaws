import { describe, expect, it, vi } from 'vitest';
import { createNearbySquares } from '../client/world/nearbySquares.js';

const PLAYER = { x: 30, z: 30 };

describe('squares that are switched off far away', () => {
  function addAt(squares, x) {
    const setEnabled = vi.fn();
    squares.add({ x, z: 30 }, setEnabled);
    return setEnabled;
  }

  it('leave everything on within 60 m, wherever the player is in a square', () => {
    for (const x of [1, 30, 59]) {
      const squares = createNearbySquares();
      const near = [x - 60, x, x + 60].map((place) => addAt(squares, place));
      const far = addAt(squares, x + 130);
      squares.keepNear({ x, z: 30 });
      for (const setEnabled of near) expect(setEnabled).not.toHaveBeenCalled();
      expect(far.mock.calls).toEqual([[false]]);
    }
  });

  it('change only when the player enters another square', () => {
    const squares = createNearbySquares();
    const far = addAt(squares, 200);
    squares.keepNear(PLAYER);
    squares.keepNear({ x: 50, z: 10 });
    expect(far.mock.calls).toEqual([[false]]);
    squares.keepNear({ x: 130, z: 30 });
    expect(far.mock.calls).toEqual([[false], [true]]);
  });

  it('stay on around something loose, also across the edge of a square', () => {
    const squares = createNearbySquares();
    const beside = addAt(squares, 302);
    const beyond = addAt(squares, 400);
    squares.keepNear(PLAYER, [{ x: 298, z: 30 }]);
    expect(beside).not.toHaveBeenCalled();
    expect(beyond.mock.calls).toEqual([[false]]);
    squares.keepNear(PLAYER);
    expect(beside.mock.calls).toEqual([[false]]);
  });
});
