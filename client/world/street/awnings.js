import { lerp } from '../../../shared/math.js';
import { loft } from '../../geometry.js';
import { pole } from './pole.js';

const BACK = { y: 2.74, z: 0.3 };
const REACH = 1.25;
const DROP = 0.36;
const SAG = 0.09;
const VALANCE = 0.2;
const COLUMNS = 6;
const TIN_RIDGES = 18;
const TIN_RIDGE_HEIGHT = 0.035;
const ARM_FOOT = { y: 2.05, z: 0.32 };

// Evenly spaced positions across an awning.
function spread(width, count) {
  return Array.from({ length: count + 1 }, (_, i) =>
    lerp(-width / 2, width / 2, i / count)
  );
}

// Height of the awning at `out`, from 0 at the wall to 1 at the front.
const heightAt = (out) => BACK.y - DROP * out;

// Cloth that hangs through between its arms, with a loose flap along the front.
function createCloth(width) {
  const across = spread(width, COLUMNS);
  const rowAt = (out) =>
    across.map((x, i) => {
      // It is tied down at the ends and to the arm in the middle.
      const sag = SAG * Math.sin((Math.PI * 2 * i) / COLUMNS) ** 2;
      return [x, heightAt(out) - sag * (0.4 + out), BACK.z + REACH * out];
    });
  const front = rowAt(1);
  const hem = front.map(([x, y, z], i) => [x, y - VALANCE - (i % 2) * 0.04, z + 0.03]);
  return [loft([rowAt(1), rowAt(0.5), rowAt(0)]), loft([hem, front])];
}

// Corrugated sheet on the same slope.
function createTin(width) {
  const across = spread(width, TIN_RIDGES * 2);
  const rowAt = (out) =>
    across.map((x, i) => [
      x,
      heightAt(out) + (i % 2) * TIN_RIDGE_HEIGHT,
      BACK.z + REACH * out
    ]);
  return [loft([rowAt(1), rowAt(0)])];
}

// The sheet of an awning over a shop `width` wide, by the name of its colour. It has to be drawn
// from both sides.
export function createAwningSheet({ awning, cloth, width }) {
  if (awning === 'cloth') return { [cloth]: createCloth(width) };
  if (awning === 'tin') return { rustyTin: createTin(width) };
  return {};
}

// The iron pipes that hold it up, thin enough to be left out from far away.
export function createAwningArms({ awning, width }) {
  if (awning === 'none') return [];
  const front = [heightAt(1) - 0.02, BACK.z + REACH - 0.02];
  const sides = [-1, 0, 1].map((side) => side * (width / 2 - 0.08));
  return [
    pole([sides[0], ...front], [sides[2], ...front], 0.02),
    ...[sides[0], sides[2]].map((x) =>
      pole([x, ARM_FOOT.y, ARM_FOOT.z], [x, ...front], 0.018)
    )
  ];
}
