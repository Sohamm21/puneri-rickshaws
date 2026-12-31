import { describe, expect, it } from 'vitest';
import {
  createDayShare,
  createLampLight,
  createParted
} from '../client/world/street/litRooms/lampLight.js';
import { createOpenWall } from '../client/world/street/litRooms/roomShapes.js';
import { getHalo } from '../client/world/street/litRooms/signLetters.js';

const LAMP = { x: 0, y: 3, z: 0, colour: [1, 0.8, 0.5], power: 1 };
const UP = { x: 0, y: 1, z: 0 };

describe('light of a room', () => {
  it('is brighter near a lamp and on what faces it', () => {
    const getLight = createLampLight([LAMP]);
    const [near] = getLight({ x: 0, y: 1, z: 0 }, UP);
    const [far] = getLight({ x: 4, y: 1, z: 0 }, UP);
    const [turned] = getLight({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 });
    expect(near).toBeGreaterThan(far);
    expect(near).toBeGreaterThan(turned);
    expect(turned).toBeGreaterThan(0);
  });

  it('does not come through the front wall', () => {
    const getLight = createParted([LAMP], [], 0.5);
    expect(getLight({ x: 0, y: 1, z: 0 }, UP)[0]).toBeGreaterThan(0);
    expect(getLight({ x: 0, y: 1, z: 1 }, UP)).toEqual([0, 0, 0]);
  });

  it('gets darker by day towards the back, but never black', () => {
    const getShare = createDayShare(({ z }) => -z, { least: 0.3 });
    const [front, middle, back] = [0, -2, -40].map((z) => getShare({ x: 0, y: 1, z }));
    expect(front).toBeCloseTo(1);
    expect(middle).toBeLessThan(front);
    expect(back).toBeCloseTo(0.3);
  });
});

describe('walls and signs', () => {
  it('leaves the openings of a wall open', () => {
    const area = { from: 0, to: 4, bottom: 0, top: 3, z: 0, size: 0.5 };
    const door = { from: 1, to: 2, bottom: 0, top: 2 };
    const getArea = (openings) =>
      createOpenWall(area, openings).reduce((sum, { attributes: { position } }) => {
        let part = 0;
        for (let i = 0; i < position.count; i += 3) {
          const [ax, ay] = [
            position.getX(i + 1) - position.getX(i),
            position.getY(i + 1) - position.getY(i)
          ];
          const [bx, by] = [
            position.getX(i + 2) - position.getX(i),
            position.getY(i + 2) - position.getY(i)
          ];
          part += Math.abs(ax * by - ay * bx) / 2;
        }
        return sum + part;
      }, 0);
    expect(getArea([])).toBeCloseTo(12);
    expect(getArea([door])).toBeCloseTo(10);
  });

  it('lights a sign most beside its letters', () => {
    const rooms = [{ from: 0, to: 2, bottom: 0, top: 1 }];
    expect(getHalo(rooms, 1, 0.5, 0.5)).toBe(1);
    expect(getHalo(rooms, 2.2, 0.5, 0.5)).toBeGreaterThan(0);
    expect(getHalo(rooms, 4, 0.5, 0.5)).toBe(0);
    expect(getHalo([], 1, 0.5, 0.5)).toBe(0);
  });
});
