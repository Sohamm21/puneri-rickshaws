import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createUpperBeamFlash } from '../client/world/upperBeamFlash.js';
import {
  createLampReader,
  createUpperBeams,
  getGlareSize
} from '../client/world/upperBeams.js';
import { ROOM, UPPER_BEAM } from '../shared/config.js';

describe('a flash of the upper beam', () => {
  it('comes on at once, stays on and is gone soon after', () => {
    const flash = createUpperBeamFlash();
    expect(flash.getStrength()).toBe(0);
    flash.start();
    expect(flash.getStrength()).toBe(1);
    flash.update(UPPER_BEAM.time - 0.01);
    expect(flash.getStrength()).toBe(1);
    flash.update(0.08);
    expect(flash.getStrength()).toBeGreaterThan(0);
    expect(flash.getStrength()).toBeLessThan(1);
    flash.update(0.1);
    expect(flash.getStrength()).toBe(0);
  });

  it('goes off when the bike falls', () => {
    const flash = createUpperBeamFlash();
    flash.start();
    flash.stop();
    expect(flash.getStrength()).toBe(0);
  });
});

describe('the glow of an upper beam', () => {
  it('is largest for whoever looks into it, and at night', () => {
    expect(getGlareSize(1, 20, 1)).toBeGreaterThan(2 * getGlareSize(0, 20, 1));
    expect(getGlareSize(1, 20, 1)).toBeGreaterThan(getGlareSize(1, 20, 0));
  });

  it('does not fill the picture from close by', () => {
    expect(getGlareSize(1, 2, 1)).toBeLessThan(getGlareSize(1, 20, 1) / 3);
  });
});

describe('the lamps of a vehicle', () => {
  it('are found where it stands and the way it faces', () => {
    const vehicle = new Group();
    vehicle.position.set(5, 0, 7);
    vehicle.rotation.y = Math.PI / 2;
    const { lamps, yaw } = createLampReader(vehicle, [new Vector3(0, 1, -2)])();
    expect(yaw).toBeCloseTo(Math.PI / 2);
    expect(lamps[0].x).toBeCloseTo(3);
    expect(lamps[0].y).toBeCloseTo(1);
    expect(lamps[0].z).toBeCloseTo(7);
  });
});

describe('the upper beams of a room', () => {
  it('take three draw calls for everybody, and none while nobody flashes', () => {
    const beams = createUpperBeams(ROOM.maxPlayers);
    const lamps = [new Vector3(-0.3, 0.8, 0), new Vector3(0.3, 0.8, 0)];
    const one = { lamps, yaw: 0, roadHeight: 0, strength: 1 };
    beams.show(Array(ROOM.maxPlayers).fill(one), new Vector3(0, 2, -10));
    expect(beams.group.visible).toBe(true);
    expect(beams.group.children.filter(({ visible }) => visible)).toHaveLength(3);
    beams.show([], new Vector3());
    expect(beams.group.visible).toBe(false);
  });
});
