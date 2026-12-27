import { describe, expect, it, vi } from 'vitest';
import { createGutkaSpit } from '../client/rickshaw/gutkaSpit.js';
import { SPIT } from '../shared/config.js';
import { createRandom } from '../shared/random.js';

const FRAME = 1 / 60;
const PARKED = { yaw: 0, speed: 0 };
const MOUTH = { x: 0.9, y: 1.2, z: -0.4 };

// Lets time pass and returns the furthest he leaned out.
function wait(gutka, seconds) {
  let furthest = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    gutka.update(PARKED, MOUTH, FRAME);
    furthest = Math.max(furthest, gutka.getLean());
  }
  return furthest;
}

describe('spitting gutka', () => {
  const WHOLE_SPIT = SPIT.leanOutTime + SPIT.holdTime + SPIT.sitUpTime;

  function create(heightAt = () => 0) {
    const onSpit = vi.fn();
    const gutka = createGutkaSpit(heightAt, { onSpit, random: createRandom(4) });
    return { gutka, onSpit };
  }

  it('leans out first, spits once his head is out, and sits up again', () => {
    const { gutka, onSpit } = create();
    gutka.start();
    wait(gutka, SPIT.leanOutTime - 0.05);
    expect(gutka.drops).toHaveLength(0);
    expect(wait(gutka, 0.1)).toBeCloseTo(1);
    expect(gutka.drops.length).toBeGreaterThan(0);
    const nearest = Math.min(...gutka.drops.map(({ x }) => x));
    expect(nearest).toBeCloseTo(MOUTH.x, 1);
    expect(onSpit).toHaveBeenCalledOnce();
    wait(gutka, WHOLE_SPIT);
    expect(gutka.getLean()).toBe(0);
  });

  it('lands on the road to the right of the rickshaw', () => {
    const { gutka } = create();
    gutka.start();
    wait(gutka, 2);
    expect(gutka.drops).toHaveLength(0);
    expect(gutka.stains).toHaveLength(SPIT.drops);
    for (const { x, y } of gutka.stains) {
      expect(x).toBeGreaterThan(MOUTH.x);
      expect(x).toBeLessThan(4);
      expect(y).toBe(0);
    }
  });

  it('stains the footpath at its own height', () => {
    const { gutka } = create(() => 0.15);
    gutka.start();
    wait(gutka, 2);
    for (const { y } of gutka.stains) expect(y).toBe(0.15);
  });

  it('spits once at a time, however often the key is pressed', () => {
    const { gutka, onSpit } = create();
    for (let time = 0; time < WHOLE_SPIT - 0.1; time += FRAME) {
      gutka.start();
      gutka.update(PARKED, MOUTH, FRAME);
    }
    expect(onSpit).toHaveBeenCalledOnce();
  });

  it('dries up, and never keeps more than can be drawn', () => {
    const { gutka } = create();
    for (let time = 0; time < 30; time += FRAME) {
      gutka.start();
      gutka.update(PARKED, MOUTH, FRAME);
      expect(gutka.drops.length).toBeLessThanOrEqual(SPIT.maxDrops);
    }
    expect(gutka.stains.length).toBeLessThanOrEqual(SPIT.maxStains);
    wait(gutka, WHOLE_SPIT + SPIT.stainLife + 2);
    expect(gutka.stains).toHaveLength(0);
  });
});
