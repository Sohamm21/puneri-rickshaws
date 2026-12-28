import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ARCH, createArchPath } from '../client/maps/fcRoad/archCurve.js';
import { layOutRow, splitIntoLetters } from '../client/maps/fcRoad/archLettering.js';
import { createArchGates } from '../client/world/street/campuses.js';
import { ARCH_GATE_HALF_WIDTH } from '../client/maps/fcRoad/collegeGate.js';
import { STREET } from '../shared/config.js';
import { getMapModels } from '../client/maps/index.js';
import { loadMap } from '../shared/maps/index.js';
import { CAMPUSES } from '../shared/maps/fcRoad/places.js';

const MAX_TRIANGLES = 6000;

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const context = new Proxy({}, { get: () => () => ({}), set: () => true });
  return { getContext: () => context };
}

describe('college gate', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('keeps joined Marathi letters together', () => {
    expect(splitIntoLetters('फर्ग्युसन')).toEqual(['फ', 'र्ग्यु', 'स', 'न']);
    expect(splitIntoLetters('महाविद्यालय')).toEqual(['म', 'हा', 'वि', 'द्या', 'ल', 'य']);
    expect(splitIntoLetters('डेक्कन पुणे')).toEqual(['डे', 'क्क', 'न', ' ', 'पु', 'णे']);
    expect(splitIntoLetters('Y, P')).toEqual(['Y', ',', ' ', 'P']);
  });

  it('follows the arch from its crown', () => {
    const placeAt = createArchPath(1);
    expect(placeAt(0).x).toBeCloseTo(0);
    expect(placeAt(0).y).toBeCloseTo(ARCH.outer.rise, 2);
    expect(placeAt(2).angle).toBeLessThan(0);
    expect(placeAt(-2).angle).toBeCloseTo(-placeAt(2).angle);
  });

  it('centres a row on the crown, reads left to right and shrinks to fit', () => {
    const { scale, places } = layOutRow({ text: 'ABCDE', span: 2, share: 0.5 }, () => 1);
    expect(scale).toBeCloseTo(0.4);
    expect(places[2].x).toBeCloseTo(0);
    expect(places[0].x).toBeCloseTo(-places[4].x);
    expect(places[0].x).toBeLessThan(places[1].x);
    expect(places[0].angle).toBeGreaterThan(0);
  });

  it('stands clear of the footpath and the lanes, with its name towards the road', () => {
    const map = loadMap();
    const { road, layout } = map;
    const gates = createArchGates(map, getMapModels(map.id).gates);
    gates.updateMatrixWorld(true);
    const point = new Vector3();
    let triangles = 0;
    gates.traverse(({ isMesh, geometry, matrixWorld }) => {
      if (!isMesh) return;
      const { position } = geometry.attributes;
      triangles += (geometry.index?.count ?? position.count) / 3;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
        const { offset } = road.nearest(point.x, point.z);
        // Only the flat drive touches the edge of the footpath.
        if (point.y > 0.05) expect(-offset).toBeGreaterThan(STREET.boundaryOffset);
      }
    });
    expect(triangles).toBeLessThan(MAX_TRIANGLES);

    const { gate, side } = CAMPUSES.find(({ hasArch }) => hasArch);
    const isOnLane = layout.openings[side].some(
      ({ from, to }) =>
        to > gate - ARCH_GATE_HALF_WIDTH && from < gate + ARCH_GATE_HALF_WIDTH
    );
    expect(isOnLane).toBe(false);

    const front = gates.children[0].children.find(({ material }) => material.map);
    const { normal, position, uv } = front.geometry.attributes;
    const facing = new Vector3()
      .fromBufferAttribute(normal, 0)
      .transformDirection(front.matrixWorld);
    const place = new Vector3().setFromMatrixPosition(front.matrixWorld);
    const middle = road.at(gate);
    const towardsRoad = facing.x * (middle.x - place.x) + facing.z * (middle.z - place.z);
    expect(towardsRoad).toBeGreaterThan(0);
    // The picture runs the same way as the letters are read.
    const last = position.count - 1;
    expect(position.getX(last)).toBeGreaterThan(position.getX(0));
    expect(uv.getX(last)).toBeGreaterThan(uv.getX(0));
  });
});
