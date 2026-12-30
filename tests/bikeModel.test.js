import { readdirSync, readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getGear } from '../client/bike/display.js';
import { GRIP, PASSENGER_PEG, RIDER_PEG } from '../client/bike/measures.js';
import { createBikeModel } from '../client/bike/model.js';
import { BIKE_LOOKS } from '../shared/looks.js';

const FOLDER = new URL('../client/bike/', import.meta.url);
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);
let bike;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  bike = createBikeModel();
});
afterAll(() => vi.unstubAllGlobals());

// Triangles of everything that is drawn, and in how many draw calls.
function countDrawn(model) {
  const drawn = { triangles: 0, calls: 0 };
  model.root.traverseVisible(({ isMesh, geometry }) => {
    if (!isMesh) return;
    drawn.calls++;
    drawn.triangles += (geometry.index ?? geometry.attributes.position).count / 3;
  });
  return drawn;
}

// Places of the skin of the rider, as it is drawn, for which `isWanted` says yes.
function getRiderPoints(isWanted) {
  const { body, ownBody } = bike.rider;
  const shown = ownBody.visible ? ownBody : body;
  bike.root.updateMatrixWorld(true);
  shown.skeleton.update();
  const { limb, rest } = shown.geometry.attributes;
  return Array.from({ length: rest.count }, (_, i) => i)
    .filter((i) => isWanted(new Vector3().fromBufferAttribute(rest, i), limb.getW(i)))
    .map((i) => shown.localToWorld(shown.getVertexPosition(i, new Vector3())));
}

// Where the middle of a grip is in the world, `along` metres to the right on its bar.
function getGrip(side, along = 0) {
  const steering = bike.root.getObjectByName('frontSuspension').parent;
  return steering.localToWorld(
    new Vector3(
      side * GRIP.x + along * Math.cos(GRIP.sweep),
      GRIP.y,
      GRIP.z + along * side * Math.sin(GRIP.sweep)
    )
  );
}

describe('bike taxi', () => {
  it.each([
    [0, false],
    [1, false],
    [0, true],
    [-1, true]
  ])(
    'keeps both hands round the grips when steering by %s, seen from inside: %s',
    (steer, isInside) => {
      bike.showFromInside(isInside);
      bike.update({ steer });
      for (const side of [-1, 1]) {
        const hand = getRiderPoints(
          ({ x, y }, isArm) => isArm > 0 && x * side > 0 && y < 0.76
        );
        const [inner, outer] = [-0.02, 0.02].map((along) => getGrip(side, along));
        const bar = outer.sub(inner).normalize();
        const distances = hand.map((point) => {
          const offset = point.sub(inner);
          return offset.addScaledVector(bar, -offset.dot(bar)).length();
        });
        expect(Math.min(...distances)).toBeGreaterThan(0.012);
        expect(Math.max(...distances)).toBeLessThan(0.07);
        const middle = new Vector3();
        for (const point of hand) middle.add(point);
        expect(middle.length() / hand.length).toBeLessThan(0.06);
      }
      bike.showFromInside(false);
      bike.update({});
    }
  );

  it('has the shoes of the rider on the pegs, and those of the passenger too', () => {
    const soles = getRiderPoints(({ y }, isArm) => isArm <= 0 && y < 0.005);
    expect(Math.min(...soles.map(({ y }) => y))).toBeCloseTo(RIDER_PEG.top, 2);
    const { min, max } = new Box3().setFromPoints(soles);
    expect(min.z).toBeLessThan(RIDER_PEG.z);
    expect(max.z).toBeGreaterThan(RIDER_PEG.z);
    bike.setPassenger({ kind: 'office', id: 1 });
    bike.root.updateMatrixWorld(true);
    const { mesh } = bike.passenger.getSitting();
    const passenger = new Box3().setFromObject(mesh, true);
    expect(passenger.min.y).toBeCloseTo(PASSENGER_PEG.top, 1);
    bike.setPassenger(null);
  });

  it('stands on the road with both wheels, also when they spring', () => {
    bike.root.updateMatrixWorld(true);
    for (const wheel of bike.wheels) {
      expect(new Box3().setFromObject(wheel, true).min.y).toBeCloseTo(0, 2);
    }
    const bump = { lift: 0, pitch: 0, roll: 0, wheels: { front: 0.05, rear: 0.05 } };
    bike.update({}, { bump });
    bike.root.updateMatrixWorld(true);
    for (const wheel of bike.wheels) {
      expect(new Box3().setFromObject(wheel, true).min.y).toBeCloseTo(0.05, 1);
    }
    bike.update({});
  });

  it('stays within its budget outside and from the seat', () => {
    const outside = countDrawn(bike);
    bike.showFromInside(true);
    const inside = countDrawn(bike);
    bike.showFromInside(false);
    const other = countDrawn(createBikeModel({ riderDetail: 'near' }));
    expect(outside.triangles).toBeLessThan(25000);
    expect(outside.calls).toBeLessThanOrEqual(12);
    expect(inside.triangles - outside.triangles).toBeLessThan(18500);
    expect(other.triangles).toBeLessThanOrEqual(outside.triangles);
  });

  it.each(BIKE_LOOKS.map(({ id }) => id))(
    'is no dearer as %s, and stands on the same wheels',
    (id) => {
      const classic = countDrawn(bike);
      const other = createBikeModel();
      other.setLook({ bike: id });
      const drawn = countDrawn(other);
      expect(drawn.triangles).toBeLessThanOrEqual(classic.triangles * 1.05);
      expect(drawn.calls).toBeLessThanOrEqual(12);
      other.root.updateMatrixWorld(true);
      for (const wheel of other.wheels)
        expect(new Box3().setFromObject(wheel, true).min.y).toBeCloseTo(0, 2);
      other.root.traverseVisible(({ isMesh, geometry }) => {
        if (!isMesh) return;
        const { position } = geometry.attributes;
        expect(position.array.every(Number.isFinite)).toBe(true);
      });
      other.showFromInside(true);
      other.setLook({ bike: 'classic' });
      other.showFromInside(false);
      expect(countDrawn(other)).toEqual(classic);
    }
  );

  it('rolls its wheels forwards and leans to the right', () => {
    const before = bike.wheels[0].rotation.x;
    bike.update({ speed: 3, lean: 0.3 }, {}, 0.1);
    expect(bike.wheels[0].rotation.x).toBeCloseTo(before - 1);
    expect(new Vector3(0, 1, 0).applyEuler(bike.chassis.rotation).x).toBeGreaterThan(0.2);
    bike.update({});
  });

  it('shows N when it stands and higher gears when it is faster', () => {
    expect(getGear(0)).toBe('N');
    expect(getGear(2)).toBe('1');
    expect(getGear(30)).toBe('5');
  });

  it('hides the passenger from the eyes of the rider, whose shoulder they hold', () => {
    bike.showFromInside(true);
    expect(bike.passenger.root.visible).toBe(false);
    bike.showFromInside(false);
    expect(bike.passenger.root.visible).toBe(true);
  });

  it('names no brands', () => {
    // Letters shifted by one, so that this file has none of the names either.
    const names = [
      'sbqjep',
      'cbkbk',
      'qvmtbs',
      'ipoeb',
      'ifsp',
      'uwt',
      'zbnbib',
      'pmb',
      'vcfs'
    ];
    const isBrand = names.map((name) =>
      name.replace(/./g, (letter) => String.fromCharCode(letter.charCodeAt(0) - 1))
    );
    const files = readdirSync(FOLDER, { recursive: true });
    for (const file of files.filter((name) => name.endsWith('.js'))) {
      const words = readFileSync(new URL(file, FOLDER), 'utf8').toLowerCase();
      for (const name of isBrand) expect(words).not.toMatch(new RegExp(`\\b${name}\\b`));
    }
  });
});
