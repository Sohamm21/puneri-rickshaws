import { Quaternion, UniformsLib, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createLampCasters, describePerson } from '../client/world/lampCasters.js';
import {
  enableLampLight,
  placeLampShade,
  removeLampShade
} from '../client/world/lampLight.js';
import { getLampShadows } from '../client/world/lampShadowShape.js';
import { startFall, updateFall } from '../shared/people/fallenPerson.js';
import { loadMap } from '../shared/maps/index.js';

const LAMP_HEIGHT = 7;
const PERSON = { y: 0, z: 0, yaw: 0, halfWidth: 0.2, halfLength: 0.2, top: 1.7 };
const cast = (heads, thing) =>
  getLampShadows(heads, { ...PERSON, ...thing }, LAMP_HEIGHT);

describe('shadows in the light of the street lamps', () => {
  const lamp = { x: 0, z: 0 };

  it('are as long as the height of the lamp makes them, and end somewhere', () => {
    for (const x of [1, 4, 8]) {
      const [shadow] = cast([lamp], { x });
      expect(shadow.length).toBeCloseTo((1.7 * x) / (LAMP_HEIGHT - 1.7));
    }
    expect(cast([lamp], { x: 0 })[0].length).toBe(0);
    // Higher than the lamp itself.
    expect(cast([lamp], { x: 10, top: 9 })[0].length).toBeCloseTo(7);
  });

  it('start higher up on the footpath', () => {
    const [onRoad] = cast([lamp], { x: 6 });
    const [onFootpath] = cast([lamp], { x: 6, y: 0.1 });
    expect(onFootpath.length).toBeCloseTo((1.7 * 6) / (LAMP_HEIGHT - 0.1 - 1.7));
    expect(onFootpath.length).toBeGreaterThan(onRoad.length);
  });

  it('fade outwards, and out of the light', () => {
    const [shadow] = cast([lamp], { x: 5 });
    expect(shadow.near).toBeGreaterThan(0.9);
    expect(shadow.far).toBeLessThan(shadow.near * 0.75);
    expect(cast([lamp], { x: 19.9 })).toHaveLength(0);
  });

  it('are filled by the light of the other lamp, without a jump on the way past', () => {
    const lamps = [lamp, { x: 24, z: 0 }];
    const between = cast(lamps, { x: 12 });
    expect(between).toHaveLength(2);
    expect(between[0].near).toBeCloseTo(between[1].near);
    expect(between[0].near).toBeLessThan(0.5);

    const strengthOf = (one, x) =>
      cast(lamps, { x }).find((shadow) => shadow.lamp === one)?.near ?? 0;
    for (const one of lamps) {
      for (let x = -22; x < 46; x += 0.1) {
        const change = Math.abs(strengthOf(one, x + 0.1) - strengthOf(one, x));
        expect(change).toBeLessThan(0.04);
      }
    }
  });
});

describe('what casts them', () => {
  const body = { height: 1, build: 1 };

  it('lies down with somebody who falls, and fades out with them', () => {
    const fall = startFall({ velocity: { x: 4, z: 0 }, yaw: 0, pose: 0.2 });
    const standing = describePerson(body, { x: 0, z: 0, yaw: 0 }, 0);
    const justHit = describePerson(body, { x: 0, z: 0, fall }, 0);
    expect(justHit.top).toBeCloseTo(standing.top, 0);
    for (let i = 0; i < 180; i++) updateFall(fall, 1 / 60);
    const lying = describePerson(body, { x: 0, z: 0, fall, visibility: 0.3 }, 0);
    expect(lying.top).toBeLessThan(0.4);
    expect(lying.halfLength).toBeGreaterThan(0.8);
    expect(Math.abs(Math.sin(lying.yaw))).toBeCloseTo(1);
    expect(lying.strength).toBe(0.3);
  });

  it('follows a parked scooter that was knocked over', () => {
    const map = loadMap();
    const accidents = {
      riders: { riders: [], getPlacement: () => null },
      scooters: { getPlaces: () => [] }
    };
    const casters = createLampCasters(map, { vehicles: [] }, accidents, () => []);
    const [home] = map.layout.parkedScooters;
    const rickshaw = { x: 0, z: 0, yaw: 0 };
    const findNear = (x, z) => casters.getMovingNear({ x, z }, 0.7, rickshaw, 1).slice(1);
    expect(findNear(home.x, home.z)[0].top).toBeGreaterThan(0.9);
    casters.moveScooter({
      index: 0,
      position: new Vector3(500, 0, 500),
      rotation: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)
    });
    expect(findNear(500, 500)[0].top).toBeLessThan(0.5);
    expect(casters.getFixed().length).toBeGreaterThan(map.layout.trees.length);
  });

  it('follows a parked car that was shoved', () => {
    const map = loadMap();
    const accidents = {
      riders: { riders: [], getPlacement: () => null },
      scooters: { getPlaces: () => [] }
    };
    const casters = createLampCasters(map, { vehicles: [] }, accidents, () => []);
    const before = casters.getFixed().length;
    const shoved = { index: 3, x: 500, z: 500, yaw: 0 };
    expect(casters.moveCars([])).toBe(false);
    expect(casters.moveCars([shoved])).toBe(true);
    expect(casters.moveCars([shoved])).toBe(false);
    // The body and the roof.
    expect(casters.getFixed()).toHaveLength(before - 2);
    const rickshaw = { x: 0, z: 0, yaw: 0 };
    expect(casters.getMovingNear(shoved, 1, rickshaw, 1)).toHaveLength(3);
  });
});

describe('the picture of the lamp shadows', () => {
  it('covers nothing once the shadows are off, so that the lamps keep their light', () => {
    enableLampLight();
    const area = UniformsLib.fog.lampShadeArea.value;
    placeLampShade(10, 20, 80);
    expect([...area]).toEqual([10, 20, expect.closeTo(1 / 80)]);
    removeLampShade();
    expect([...area]).toEqual([0, 0, 0]);
  });
});
