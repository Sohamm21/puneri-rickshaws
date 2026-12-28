import { createRandom } from '../../../shared/random.js';

const SEED = 734;
const LINE = 0.07;
const WHITE = 0x9c998f;
const YELLOW = 0x9d7c2b;

// The lines of each kind of road, by how far they are from its middle. `edges` stop at every opening in
// their kerb, and `lanes` and `middle` at every junction. On a one-way road nobody stops where it leaves
// a junction, so there is only a line to stop at in front of the next one.
const PAINT = {
  main: { middle: 'dashed', lanes: [], edge: 4.4, isOneWay: true },
  avenue: { middle: 'dashed', lanes: [-3.6, 3.6], edge: 7.15, isOneWay: true },
  highway: { middle: 'median', lanes: [-6.6, -3.6, 3.6, 6.6], edge: 9.5 },
  street: { middle: 'dashed', lanes: [], edge: null },
  lane: null
};
const DASH = { length: 3, spacing: 9 };
const MEDIAN = { halfWidth: 0.6, spacing: 4, slant: 1.2 };
// Metres from a junction, along the road that leaves it.
const ZEBRA = { from: 1, to: 4, gap: 1.1, halfWidth: 0.28, edgeRoom: 0.7 };
const STOP_LINE = { from: 5.1, to: 5.4, edgeRoom: 0.3 };
const LINES_FROM = { plain: 1.5, crossing: 7 };
// An arm shorter than this has no room for a crossing.
const LEAST_ARM = 9;
const BIG_ROADS = ['main', 'avenue', 'highway'];
// Long pieces are cut up, so that they follow the bends.
const ROW_LENGTH = 6;

// Whether a junction is big enough for zebra crossings: a big road, and nothing smaller than a street.
function isBigJunction({ kind }, { others }, kinds) {
  const joining = others.map((id) => kinds[id]).filter((other) => other !== 'lane');
  if (kind === 'lane' || joining.length === 0) return false;
  return [kind, ...joining].some((one) => BIG_ROADS.includes(one));
}

// The stretches of a route between its junctions, as { from, to, startsBig, endsBig }.
export function findArms(route, kinds) {
  const { junctions, path } = route;
  const edges = [...junctions, { from: path.length, to: path.length, others: [] }];
  let last = { to: 0, others: [] };
  return edges.flatMap((next) => {
    const arm = { from: last.to, to: next.from };
    const isLong = arm.to - arm.from > LEAST_ARM;
    arm.startsBig = isLong && isBigJunction(route, last, kinds);
    arm.endsBig = isLong && isBigJunction(route, next, kinds);
    last = next;
    return arm.to - arm.from > 1 ? [arm] : [];
  });
}

// The paint of a route, as { from, to, left, right, colour, slant } in metres along it and to the side.
// `slant` is how much further along its right end lies. Old lines have gaps and are paler in places.
export function planMarkings(route, kinds) {
  const paint = PAINT[route.kind];
  if (!paint) return [];
  const { kerbHalfWidth, kerbs, path } = route;
  const random = createRandom(SEED + Math.round(path.length));
  const markings = [];
  const add = (from, to, left, right, colour = WHITE, slant = 0) => {
    const count = Math.max(1, Math.ceil((to - from) / ROW_LENGTH));
    const shade = 0.72 + random() * 0.28;
    for (let i = 0; i < count; i++) {
      const [start, end] = [i, i + 1].map((row) => from + ((to - from) * row) / count);
      markings.push({ from: start, to: end, left, right, colour, slant, shade });
    }
  };
  const addLine = (from, to, offset, colour) =>
    add(from, to, offset - LINE, offset + LINE, colour);
  const addWornLine = (from, to, offset, colour) => {
    for (let start = from; start < to;) {
      const end = Math.min(to, start + 2 + random() ** 2 * 16);
      addLine(start, end, offset, colour);
      start = end + 0.3 + random() ** 2 * 4;
    }
  };
  const addDashes = (from, to, offset) => {
    for (let start = from; start + DASH.length <= to; start += DASH.spacing) {
      addLine(start, start + DASH.length, offset);
    }
  };
  const addMedian = (from, to) => {
    for (const side of [-1, 1]) addWornLine(from, to, side * MEDIAN.halfWidth, YELLOW);
    const inside = MEDIAN.halfWidth - 0.15;
    for (let start = from + 1; start + 2 < to; start += MEDIAN.spacing) {
      add(start, start + 0.25, -inside, inside, YELLOW, MEDIAN.slant);
    }
  };

  // The crossing at the end of an arm, where `direction` leads away from the junction.
  const addCrossing = (mouth, direction) => {
    const range = ({ from, to }) =>
      [mouth + direction * from, mouth + direction * to].sort((a, b) => a - b);
    const reach = kerbHalfWidth - ZEBRA.edgeRoom;
    const count = Math.floor((2 * reach) / ZEBRA.gap);
    for (let i = 0; i <= count; i++) {
      const offset = (i - count / 2) * ZEBRA.gap;
      add(...range(ZEBRA), offset - ZEBRA.halfWidth, offset + ZEBRA.halfWidth);
    }
    if (paint.isOneWay && direction > 0) return;
    // They keep left, so those who come up to the junction are on this half.
    const outer = kerbHalfWidth - STOP_LINE.edgeRoom;
    const inner = paint.middle === 'median' ? MEDIAN.halfWidth + 0.2 : 0.2;
    const [near, far] = paint.isOneWay ? [-outer, outer] : [inner, outer];
    const [left, right] = paint.isOneWay || direction > 0 ? [near, far] : [-far, -near];
    add(...range(STOP_LINE), left, right);
  };

  for (const { from, to, startsBig, endsBig } of findArms(route, kinds)) {
    if (startsBig) addCrossing(from, 1);
    if (endsBig) addCrossing(to, -1);
    const start = from + (startsBig ? LINES_FROM.crossing : LINES_FROM.plain);
    const end = to - (endsBig ? LINES_FROM.crossing : LINES_FROM.plain);
    if (end <= start) continue;
    if (paint.middle === 'median') addMedian(start, end);
    else addDashes(start, end, 0);
    for (const offset of paint.lanes) addDashes(start, end, offset);
    if (paint.edge === null) continue;
    for (const side of [-1, 1]) addWornLine(start, end, side * paint.edge);
  }
  // Along the closed side of a junction the edge line carries on.
  if (paint.edge !== null) {
    for (const { from, to } of route.junctions) {
      for (const { side, ...kerb } of kerbs) {
        const isClosed = kerb.from < from + 0.5 && kerb.to > to - 0.5;
        if (isClosed && to > from) addWornLine(from, to, side * paint.edge);
      }
    }
  }
  return markings;
}
