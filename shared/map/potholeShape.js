import { POTHOLES } from '../config.js';
import { clamp, easeBetween, lerp } from '../math.js';
import { createRandom } from '../random.js';

// How finely an outline is stored, in steps round the middle.
const OUTLINE_STEPS = 96;
const FULL_TURN = Math.PI * 2;

// Picks how a hole came to be from its size, so that its size and depth stay as they are.
function chooseKind({ halfWidth, depth }, random) {
  const { shallow, joined, patchedShare } = POTHOLES.kinds;
  if (depth < shallow.mostDepth && halfWidth > shallow.leastHalfWidth) return 'shallow';
  if (halfWidth > joined.leastHalfWidth) return 'joined';
  return random() < patchedShare ? 'patched' : 'single';
}

// A ragged outline with straight breaks and bites, because tar comes off in pieces. Returns how
// far it reaches in each direction, as a share of the size of the hole.
function createOutline(random) {
  const count = 10 + Math.floor(random() * 5);
  const corners = Array.from({ length: count }, (_, i) => ({
    angle: ((i + random() * 0.75) / count) * FULL_TURN,
    reach: random() < 0.25 ? lerp(0.8, 0.88, random()) : lerp(0.97, 1.05, random())
  }));
  return Array.from({ length: OUTLINE_STEPS }, (_, step) => {
    const angle = (step / OUTLINE_STEPS) * FULL_TURN;
    const following = corners.findIndex((corner) => corner.angle > angle);
    const to = corners[Math.max(following, 0)];
    const from = corners.at(following <= 0 ? -1 : following - 1);
    const turn = (to.angle - from.angle + FULL_TURN) % FULL_TURN;
    const done = (angle - from.angle + FULL_TURN) % FULL_TURN;
    // Where a line from the middle crosses the straight line between two corners.
    return (
      (from.reach * to.reach * Math.sin(turn)) /
      (from.reach * Math.sin(done) + to.reach * Math.sin(turn - done))
    );
  });
}

// The round parts that a hole consists of. Several of them have grown together in a joined one.
function createLobes(kind, { halfWidth, halfLength }, random) {
  const createLobe = (right, back, width, length) => ({
    right: right * halfWidth,
    back: back * halfLength,
    halfWidth: width * halfWidth,
    halfLength: length * halfLength,
    outline: createOutline(random)
  });
  if (kind !== 'joined') return [createLobe(0, 0, 1, 1)];
  const side = random() < 0.5 ? -1 : 1;
  const end = random() < 0.5 ? -1 : 1;
  return [
    createLobe(side * 0.3, end * 0.08, 0.7, 0.92),
    createLobe(side * -0.44, end * -0.16, 0.56, 0.84),
    createLobe(side * -0.32, end * 0.46, 0.44, 0.52)
  ];
}

// What makes one hole different from the others. `shape`, from 0 to 1, always gives the same one.
export function createPotholeShape({ halfWidth, halfLength, depth, shape }) {
  const random = createRandom(Math.floor(shape * 1e6));
  const size = { halfWidth, halfLength, depth };
  const kind = chooseKind(size, random);
  const { layerShare, shallow } = POTHOLES.kinds;
  return {
    kind,
    lobes: createLobes(kind, size, random),
    // Thickness of the tar that has broken off, which is all that is missing in a shallow one.
    layer: depth * (kind === 'shallow' ? shallow.layerShare : layerShare),
    deepSide: random() * FULL_TURN
  };
}

function getLobeEdge({ right, back, halfWidth, halfLength, outline }, toRight, toBack) {
  const x = toRight - right;
  const z = toBack - back;
  const across = x / halfWidth;
  const along = z / halfLength;
  const outward = Math.hypot(across, along);
  if (outward < 0.01) return Math.min(halfWidth, halfLength) * outline[0];
  const step = ((Math.atan2(along, across) / FULL_TURN + 1) % 1) * OUTLINE_STEPS;
  const before = Math.floor(step);
  const reach = lerp(
    outline[before % OUTLINE_STEPS],
    outline[(before + 1) % OUTLINE_STEPS],
    step - before
  );
  return Math.hypot(x, z) * (reach / outward - 1);
}

// Metres from a place to the broken edge, positive inside the hole. The place is given in metres
// to the right of and behind the middle, as seen by somebody driving up the road.
export function getEdgeDistance({ lobes }, toRight, toBack) {
  let edge = -Infinity;
  for (const lobe of lobes) edge = Math.max(edge, getLobeEdge(lobe, toRight, toBack));
  return edge;
}

// How deep the worn floor is, `edge` metres in from the broken tar. It slopes down from there, is
// deeper to one side, and has humps.
export function getFloorDepth({ halfWidth, halfLength, depth, form }, right, back, edge) {
  if (edge <= 0) return 0;
  const { deepSide } = form;
  const lean =
    (right / halfWidth) * Math.cos(deepSide) + (back / halfLength) * Math.sin(deepSide);
  const humps =
    Math.sin(right * 7 + deepSide * 3) * Math.sin(back * 8 + deepSide * 5) * 0.12;
  const rise = POTHOLES.floorRise * clamp(0.4 - 0.6 * lean + humps, 0, 1);
  const wall = POTHOLES.wallShare * Math.min(halfWidth, halfLength);
  return depth * (1 - rise) * easeBetween(0, wall, edge);
}

// Depth of the hole at a place: the thin, steep edge of the tar, and the floor below it. The
// shader in client/world/street/potholeShader.js puts the same two together.
export function getShapeDepth(pothole, right, back) {
  const edge = getEdgeDistance(pothole.form, right, back);
  if (edge <= 0) return 0;
  const broken = pothole.form.layer * clamp(edge / POTHOLES.lipLength, 0, 1);
  return Math.max(broken, getFloorDepth(pothole, right, back, edge));
}
