import { describe, expect, it, vi } from 'vitest';
import { createGutkaSpit, getMouthPlace } from '../client/rickshaw/gutkaSpit.js';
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

  function create(heightAt = () => 0, targets = []) {
    const onSpit = vi.fn();
    const onHit = vi.fn();
    const gutka = createGutkaSpit(heightAt, {
      onSpit,
      onHit,
      getTargets: () => targets,
      random: createRandom(4)
    });
    return { gutka, onSpit, onHit };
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

  it('lands on a scooter alongside, and they notice once per spit', () => {
    const scooter = {
      x: 1.9,
      z: -0.6,
      yaw: 0,
      halfWidth: 0.36,
      halfLength: 0.9,
      height: 1.65
    };
    const { gutka, onHit } = create(undefined, [scooter]);
    gutka.start();
    wait(gutka, 2);
    expect(onHit).toHaveBeenCalledOnce();
    expect(onHit).toHaveBeenCalledWith(scooter);
    expect(gutka.stains.length).toBeLessThan(SPIT.drops);
    gutka.start();
    wait(gutka, 2);
    expect(onHit).toHaveBeenCalledTimes(2);
  });

  it('misses a car that is too far away', () => {
    const car = { x: 7, z: 0, yaw: 0, halfWidth: 0.83, halfLength: 1.92, height: 1.45 };
    const { gutka, onHit } = create(undefined, [car]);
    gutka.start();
    wait(gutka, 2);
    expect(onHit).not.toHaveBeenCalled();
  });

  it('stains the footpath at its own height', () => {
    const { gutka } = create(() => 0.15);
    gutka.start();
    wait(gutka, 2);
    for (const { y } of gutka.stains) expect(y).toBe(0.15);
  });

  it('shows the gutka of another player, which hits nobody on this page', () => {
    const box = { x: 1.9, z: 0, yaw: 0, halfWidth: 0.4, halfLength: 0.9, height: 1.6 };
    const { gutka, onSpit, onHit } = create(undefined, [box]);
    gutka.addForeign(() => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0 }));
    wait(gutka, 2);
    expect(gutka.stains).toHaveLength(SPIT.drops);
    expect(onSpit).not.toHaveBeenCalled();
    expect(onHit).not.toHaveBeenCalled();
    expect(gutka.isBusy()).toBe(false);
  });

  it('knows the mouth on the right of an auto, whichever way it faces', () => {
    const south = getMouthPlace({ x: 0, y: 0, z: 0, yaw: Math.PI });
    expect(south.x).toBeCloseTo(-0.9);
    expect(south.z).toBeCloseTo(0.4);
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
