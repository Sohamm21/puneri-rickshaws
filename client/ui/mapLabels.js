// Pixels between two names, and how high the letters are.
const ROOM = 4;
const LETTERS = { road: 12, place: 12 };
const PLACE_DOT = 3.5;
// Famous places are named beside their side of the main road, this many metres from its middle.
const PLACE_OFFSET = 12;

// The names on the full map, as { name, x, z, kind, side }: the roads around the main road, the main road
// itself, and the famous places with a building of their own. `side` is -1 for text to the left.
export function listLabels({ name, road, network, places }) {
  const middle = road.at((road.start + road.end) / 2);
  const roads = network.routes.flatMap(({ name: routeName, path }) => {
    const { x, z } = path.at(path.length / 2);
    return routeName ? [{ name: routeName, x, z, kind: 'road', side: 0 }] : [];
  });
  const famous = [
    ...places.shops.filter(({ hasOwnBuilding }) => hasOwnBuilding),
    ...places.campuses.map((campus) => ({ ...campus, distance: campus.gate }))
  ].map(({ name: placeName, side, distance }) => {
    const direction = side === 'west' ? -1 : 1;
    const { x, z } = road.at(distance, direction * PLACE_OFFSET);
    return { name: placeName, x, z, kind: 'place', side: direction };
  });
  // The main road first, because names that find no room are left out.
  return [{ name, x: middle.x, z: middle.z, kind: 'road', side: 0 }, ...famous, ...roads];
}

const isTouching = (one, other) =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom;

// Writes the names on the full map, for `toMap` of wholeMapView in miniMapMath.js.
export function drawLabels(context, labels, toMap, colours) {
  const written = [];
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  for (const { name, kind, side, ...place } of labels) {
    const { x, y } = toMap(place);
    const height = LETTERS[kind];
    context.font = `600 ${height}px system-ui, sans-serif`;
    const width = context.measureText(name).width;
    const start = side === 0 ? x - width / 2 : x + side * (PLACE_DOT + ROOM);
    const left = side < 0 ? start - width : start;
    const box = {
      left: left - ROOM,
      right: left + width + ROOM,
      top: y - height / 2 - 1,
      bottom: y + height / 2 + 1
    };
    if (written.some((other) => isTouching(box, other))) continue;
    written.push(box);
    if (kind === 'place') {
      context.beginPath();
      context.arc(x, y, PLACE_DOT, 0, 2 * Math.PI);
      context.fillStyle = colours.chalk;
      context.fill();
    }
    context.textAlign = 'left';
    context.lineWidth = 4;
    context.strokeStyle = colours.body;
    context.strokeText(name, left, y);
    context.fillStyle = colours.chalk;
    context.fillText(name, left, y);
  }
}
