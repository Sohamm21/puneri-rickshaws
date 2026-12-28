import { describe, expect, it } from 'vitest';
import { createSkidMarks, getSkidWheels } from '../client/world/skidMarks.js';
import { BIKE, RICKSHAW, SKID_MARKS } from '../shared/config.js';

const DT = 1 / 60;
const flat = { getGroundHeight: () => 0 };

// Slides wheels in a straight line, `step` metres to -z a frame.
function slide(marks, { from = 0, frames, step = 0.2, skid = 1, xs = [-0.55, 0.55] }) {
  for (let i = 0; i <= frames; i++) {
    marks.update(
      xs.map((x) => ({ x, z: from - i * step, yaw: 0 })),
      skid,
      DT
    );
  }
}

// Every piece between two rows that can be seen, as its four points { x, y, z, strength }. The shader
// has faded a row away completely when it is the oldest one in the ring.
function listPieces({ mesh }) {
  const { index, attributes } = mesh.geometry;
  const { position, skidLook, skidAge } = attributes;
  const rows = Array.from({ length: position.count }, (_, i) => skidAge.getX(i));
  const oldest = Math.max(...rows) - position.count / 4 + 2;
  const pieces = [];
  for (let i = 0; i < index.count; i += 6) {
    const points = [0, 1, 2, 5].map((corner) => {
      const point = index.getX(i + corner);
      return {
        x: position.getX(point),
        y: position.getY(point),
        z: position.getZ(point),
        strength: rows[point] > oldest ? skidLook.getY(point) : 0
      };
    });
    if (points.some(({ strength }) => strength > 0)) pieces.push(points);
  }
  return pieces;
}

const getLength = ([a, , b]) => Math.hypot(b.x - a.x, b.z - a.z);
const getWidth = ([a, b]) => Math.hypot(b.x - a.x, b.z - a.z);

describe('skid marks', () => {
  it('are hidden until a wheel slides', () => {
    const marks = createSkidMarks(flat);
    marks.update([], 0, DT);
    marks.update([{ x: 0, z: 0 }], 0, DT);
    expect(marks.mesh.visible).toBe(false);
    slide(marks, { frames: 5 });
    expect(marks.mesh.visible).toBe(true);
    marks.clear();
    expect(marks.mesh.visible).toBe(false);
    expect(listPieces(marks)).toEqual([]);
  });

  it('are as wide as the tyre, and wider when it slides sideways', () => {
    const marks = createSkidMarks(flat);
    slide(marks, { frames: 20 });
    expect(getWidth(listPieces(marks)[10])).toBeCloseTo(SKID_MARKS.autoTyre.width);
    marks.clear();
    for (let i = 0; i < 20; i++) marks.update([{ x: i * 0.2, z: 0, yaw: 0 }], 1, DT);
    const piece = listPieces(marks)[10];
    expect(getWidth(piece)).toBeCloseTo(SKID_MARKS.autoTyre.length);
    // Across the way it goes.
    expect(piece[0].x).toBeCloseTo(piece[1].x);
  });

  it('start and end softly, and are stronger the harder the wheel slides', () => {
    const marks = createSkidMarks(flat);
    slide(marks, { frames: 30, skid: 0.4 });
    marks.update([], 0, DT);
    const strengths = listPieces(marks).flatMap((piece) => piece.map((p) => p.strength));
    expect(Math.max(...strengths)).toBeCloseTo(0.4);
    const pieces = listPieces(marks).sort(([a], [b]) => a.z - b.z);
    const ends = [...pieces[0], ...pieces.at(-1)].map(({ strength }) => strength);
    expect(Math.min(...ends)).toBe(0);
    expect(Math.max(...ends)).toBeLessThan(0.15);
  });

  it('draw no line to a wheel that was put somewhere else, or to the oldest mark', () => {
    const marks = createSkidMarks(flat);
    slide(marks, { frames: 40 });
    slide(marks, { frames: 40, from: 300 });
    slide(marks, { frames: 1000, from: -500 });
    for (let i = 0; i < 200; i++) {
      slide(marks, { frames: 3, from: i * 20 });
      marks.update([], 0, DT);
    }
    for (const piece of listPieces(marks)) {
      expect(getLength(piece)).toBeLessThan(SKID_MARKS.spacing + 0.01);
    }
  });

  it('keep the last metres of each wheel', () => {
    const marks = createSkidMarks(flat);
    slide(marks, { frames: 1000 });
    const lengths = listPieces(marks).map(getLength);
    const total = lengths.reduce((sum, length) => sum + length, 0) / 2;
    expect(total).toBeGreaterThan(SKID_MARKS.length - 1);
    expect(total).toBeLessThan(SKID_MARKS.length + 1);
  });

  it('are gone when their time is over', () => {
    const marks = createSkidMarks(flat);
    slide(marks, { frames: 10 });
    marks.update([], 0, SKID_MARKS.lifetime - 1);
    expect(marks.mesh.visible).toBe(true);
    marks.update([], 0, 2);
    expect(marks.mesh.visible).toBe(false);
  });

  it('follow the ground, above everything that is painted on it', () => {
    const getGroundHeight = (x, z) => 0.1 * Math.sin(z);
    const marks = createSkidMarks({ getGroundHeight });
    slide(marks, { frames: 30 });
    for (const { x, y, z } of listPieces(marks).flat()) {
      expect(y - getGroundHeight(x, z)).toBeGreaterThan(0.0465);
      expect(y - getGroundHeight(x, z)).toBeLessThan(0.06);
    }
  });

  it('send only what changed to the graphics card', () => {
    const marks = createSkidMarks(flat);
    const { data } = marks.mesh.geometry.attributes.position;
    slide(marks, { frames: 20 });
    data.onUploadCallback();
    slide(marks, { frames: 0, from: -4.1 });
    expect(data.updateRanges).toHaveLength(1);
    expect(data.updateRanges[0].count).toBeLessThan(data.array.length / 50);
  });
});

describe('the wheels that slide', () => {
  it('are the two at the back of an auto and the one of a bike', () => {
    const state = { x: 10, z: 20, yaw: 0 };
    const [left, right] = getSkidWheels(state, RICKSHAW);
    expect(left).toMatchObject({ x: 10 - RICKSHAW.rearWheelX, z: 21, load: 1 });
    expect(right).toMatchObject({ x: 10 + RICKSHAW.rearWheelX, z: 21, load: 1 });
    const bike = getSkidWheels(state, BIKE);
    expect(bike).toHaveLength(1);
    expect(bike[0]).toMatchObject({ x: 10, z: 20 + BIKE.wheelbase / 2 });
  });

  it('leave nothing while they are in the air', () => {
    const [left, right] = getSkidWheels({ x: 0, z: 0, yaw: 0, tilt: 0.2 }, RICKSHAW);
    expect([left.load, right.load]).toEqual([0, 1]);
  });
});
