import { describe, expect, it } from 'vitest';
import { getOwnLook } from '../client/world/street/ownScooterLook.js';
import {
  createParkedLevels,
  createScooter
} from '../client/world/street/scooterModel.js';

describe('models of parked scooters', () => {
  const levels = createParkedLevels({ near: 24, middle: 70 });
  const shapes = levels.map(({ model }) => model.children[0].geometry);

  it('share one material, so that each distance is one draw call for all looks', () => {
    expect(new Set(levels.map(({ model }) => model.children[0].material)).size).toBe(1);
    for (const { model } of levels) expect(model.children).toHaveLength(1);
  });

  it('mark the painted panels and what turns with the handlebars', () => {
    for (const { attributes, userData } of shapes) {
      const { own, position } = attributes;
      for (const { name, start } of userData.ranges)
        expect(own.getX(start)).toBe(name === 'body' ? 1 : 0);
      for (let i = 0; i < own.count; i++) {
        // The mirrors and the front wheel turn, the seat does not.
        if (position.getY(i) > 1.15) expect(own.getY(i)).toBe(1);
        if (position.getZ(i) > 0) expect(own.getY(i)).toBe(0);
      }
    }
  });

  it('do not weigh down the scooters that drive', () => {
    const { geometry } = createScooter({ colour: 0, steering: 0.3 }).children[0];
    expect(geometry.attributes.own).toBeUndefined();
  });

  it('get the paint and the steering of their copy', () => {
    expect(getOwnLook({ colour: 0xffffff, steering: 0.4 })).toEqual([1, 1, 1, 0.4]);
  });
});
