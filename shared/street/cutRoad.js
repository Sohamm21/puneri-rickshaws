// Leaves out what belongs to the parts of a main road that are cut off, beyond its two dead ends. A map is
// read from the whole road, so that distances along it stay the same.

const isWithin = ({ distance }, { from, to }) => distance >= from && distance <= to;

// The parts of ranges along the road that lie between the ends.
function clipRanges(ranges, { from, to }) {
  return ranges
    .map((range) => ({
      ...range,
      from: Math.max(range.from, from),
      to: Math.min(range.to, to)
    }))
    .filter((range) => range.to > range.from);
}

// The places of a map between the ends, `range` { from, to } in metres along its road. `sideStreets` are the
// ones that are left.
export function cutPlaces(places, sideStreets, range) {
  const names = new Set(sideStreets.map(({ name }) => name));
  const cut = { ...places };
  for (const kind of [
    'shops',
    'billboards',
    'roadBreakers',
    'garbageHeaps',
    'paanStalls',
    'busStops'
  ])
    cut[kind] = places[kind].filter((place) => isWithin(place, range));
  for (const kind of ['campuses', 'stallZones', 'hedgeZones', 'carZones'])
    cut[kind] = clipRanges(places[kind], range);
  cut.signals = places.signals.filter((distance) => isWithin({ distance }, range));
  cut.streetNames = Object.fromEntries(
    Object.entries(places.streetNames).filter(([name]) => names.has(name))
  );
  cut.lanesWithHeap = places.lanesWithHeap.filter((name) => names.has(name));
  return cut;
}

// The side streets and zebra crossings of mapData.json between the ends.
export function cutData(data, range) {
  return {
    ...data,
    sideStreets: data.sideStreets.filter((street) => isWithin(street, range)),
    crossings: data.crossings.filter((distance) => isWithin({ distance }, range))
  };
}
