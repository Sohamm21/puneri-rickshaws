import { box } from '../geometry.js';
import { bakeParts } from '../recolour.js';
import { bendPoints, getBend } from './autoShapes.js';
import { createElectric } from './details/electric.js';
import { createNight } from './details/night.js';
import { createOld } from './details/old.js';
import { createRoyal } from './details/royal.js';
import { MATT } from './details/shared.js';
import { createWedding } from './details/wedding.js';

// What each auto has besides its paint. Every part is { geometry, colour, finish, wear } as for bakeParts, and
// `isRigid` if it does not bend along with the body as autoShapes.js has it.
const DETAILS = {
  electric: createElectric,
  wedding: createWedding,
  night: createNight,
  royal: createRoyal,
  old: createOld
};
const shapes = new Map();

// Nothing to see, but the graphics card gets its shader ready for the other looks.
const createNothing = () => [
  { geometry: box(0, 0, 0, 0, 0.5, 0), colour: 0x111111, finish: MATT }
];

// Bends the parts that lie on the body in the same way.
function followBody(shape, parts, look) {
  const bend = getBend('body', look);
  if (!bend) return shape;
  const arrays = {
    position: shape.attributes.position.array,
    normal: shape.attributes.normal.array
  };
  shape.userData.ranges.forEach(({ start, count }, i) => {
    if (!parts[i].isRigid) bendPoints(bend, 'hood', arrays, arrays, start, count);
  });
  return shape;
}

// The details of an auto by its id as one shape, which all autos with this look share. So nobody may change it.
export function getAutoDetails(id) {
  if (!shapes.has(id)) {
    const parts = (DETAILS[id] ?? createNothing)();
    shapes.set(id, followBody(bakeParts(parts), parts, id));
  }
  return shapes.get(id);
}
