import { describe, expect, it } from 'vitest';
import { createSpitTargets } from '../client/world/spitTargets.js';
import { SCOOTERS } from '../client/world/traffic/twoWheelerLooks.js';

const HERE = { x: 0, z: 0 };

// Traffic of one vehicle standing at `x`. `look` picks its model, from 0 to 1.
function createTargets(
  { kind = 'scooter', look = 0, x = 2, isAway = false },
  people = []
) {
  const vehicle = { kind, look, isAway, halfWidth: 0.36, halfLength: 0.9 };
  const traffic = { vehicles: [vehicle], getPlacement: () => ({ x, z: 0, yaw: 0 }) };
  return createSpitTargets(traffic, () => people)(HERE);
}

describe('who gutka can land on', () => {
  it('knows which scooters a woman rides, also behind a man', () => {
    const riders = SCOOTERS.map(
      (_, i) => createTargets({ look: (i + 0.5) / SCOOTERS.length })[0].isWoman
    );
    expect(riders).toEqual([false, true, false, false, true, true, true]);
  });

  it('takes closed vehicles for men', () => {
    expect(createTargets({ kind: 'bus', look: 0.9 })[0].isWoman).toBe(false);
  });

  it('leaves out vehicles that are far away or not on the street', () => {
    expect(createTargets({ x: 9 })).toHaveLength(0);
    expect(createTargets({ isAway: true })).toHaveLength(0);
  });

  it('includes other players, but not a biker who lies on the road', () => {
    const traffic = { vehicles: [], getPlacement: () => null };
    const state = { x: 2, z: 0, yaw: 0, halfWidth: 0.38, halfLength: 0.9 };
    const rivals = [
      { id: 'near', vehicle: 'bike', state, isLying: false },
      { id: 'down', vehicle: 'bike', state, isLying: true },
      { id: 'far', vehicle: 'bike', state: { ...state, x: 20 }, isLying: false }
    ];
    const targets = createSpitTargets(
      traffic,
      () => [],
      () => rivals
    )(HERE);
    expect(targets.map(({ rival }) => rival)).toEqual(['near']);
  });

  it('includes people on foot', () => {
    const woman = { x: 1, z: 0, yaw: 0, height: 1.7, isWoman: true };
    const [target] = createTargets({ isAway: true }, [woman]);
    expect(target).toMatchObject(woman);
    expect(target.halfWidth).toBeGreaterThan(0);
  });
});
