// Finds the roads of routes.js in OpenStreetMap and saves their paths, and the buildings beside them, as
// routeData.json of that map. Run with `npm run import-routes -- fcRoad`, after import-map. A second
// argument is a file with an answer that was downloaded before.
import { readFile, writeFile } from 'node:fs/promises';
import { ROUTES as SIZES } from '../shared/config.js';
import { createRoadPath } from '../shared/street/roadPath.js';
import { isInsideOutline } from '../shared/street/outlines.js';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const [mapId = 'fcRoad', savedAnswer] = process.argv.slice(2);
if (!/^\w+$/.test(mapId)) throw new Error(`"${mapId}" is not the id of a map`);
const MAP_FOLDER = new URL(`../shared/maps/${mapId}/`, import.meta.url);
const OUTPUT = new URL('routeData.json', MAP_FOLDER);
// The file has to be there before routes.js can be read.
await writeFile(OUTPUT, '{"paths":{},"buildings":[]}\n', { flag: 'wx' }).catch(() => {});
const { MAIN_ROAD_ID } = await import(new URL('osm.js', MAP_FOLDER));
const { ROUTE_PLANS } = await import(new URL('routes.js', MAP_FOLDER));

// Degrees around the main road that are looked at.
const MARGIN = { south: 0.004, north: 0.013, west: 0.008, east: 0.016 };
// What passes above or below the street.
const NOT_ON_THE_GROUND = /flyover|bridge|Morya Gosavi/i;
const NOT_FOR_VEHICLES = [
  'footway',
  'steps',
  'path',
  'cycleway',
  'pedestrian',
  'corridor'
];
// How far a place in routes.js may be from the street it means, in metres.
const MOST_OFF = 25;
// Buildings are kept this far from the walls, and none may stand further in than `intrusion`.
const BUILDING_RANGE = 24;
const INTRUSION = 0.5;

const round = (value) => Math.round(value * 10) / 10;
const getGap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

async function ask(query) {
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': 'osm-road-import/1.0' },
    body: new URLSearchParams({ data: `[out:json][timeout:50];${query}` })
  });
  if (!response.ok) throw new Error(`Overpass replied ${response.status}`);
  return response.json();
}

async function download() {
  if (savedAnswer) return JSON.parse(await readFile(savedAnswer, 'utf8'));
  const { elements } = await ask(`way(${MAIN_ROAD_ID});out bb;`);
  const { minlat, minlon, maxlat, maxlon } = elements[0].bounds;
  const area = [
    minlat - MARGIN.south,
    minlon - MARGIN.west,
    maxlat + MARGIN.north,
    maxlon + MARGIN.east
  ].join();
  return ask(`(way(${area})["highway"];way(${area})["building"];);out tags geom;`);
}

// The same metres as in importMap.js, from the start of the main road.
function createProjection(origin) {
  const metresPerLon = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return ({ lat, lon }) => [
    round((lon - origin.lon) * metresPerLon),
    round(-(lat - origin.lat) * 110574)
  ];
}

// Every street as places and the places next to them.
function createGraph(ways, project) {
  const nodes = new Map();
  const add = (point) => {
    const key = point.join();
    if (!nodes.has(key)) nodes.set(key, { key, point, next: new Map() });
    return nodes.get(key);
  };
  for (const { tags, geometry } of ways) {
    if (NOT_FOR_VEHICLES.includes(tags.highway)) continue;
    if (NOT_ON_THE_GROUND.test(tags.name ?? '')) continue;
    geometry.slice(1).forEach((place, i) => {
      const [from, to] = [add(project(geometry[i])), add(project(place))];
      const length = getGap(from.point, to.point);
      from.next.set(to, length);
      to.next.set(from, length);
    });
  }
  return [...nodes.values()];
}

function findNode(nodes, place) {
  const node = nodes.reduce((best, other) =>
    getGap(other.point, place) < getGap(best.point, place) ? other : best
  );
  if (getGap(node.point, place) > MOST_OFF) throw new Error(`No street at ${place}`);
  return node;
}

// The shortest way between two places on the streets, as [x, z] points.
function findWay(from, to) {
  const lengths = new Map([[from, 0]]);
  const before = new Map();
  const open = new Set([from]);
  while (open.size > 0) {
    const node = [...open].reduce((a, b) => (lengths.get(b) < lengths.get(a) ? b : a));
    if (node === to) break;
    open.delete(node);
    for (const [next, step] of node.next) {
      const length = lengths.get(node) + step;
      if (length >= (lengths.get(next) ?? Infinity)) continue;
      lengths.set(next, length);
      before.set(next, node);
      open.add(next);
    }
  }
  if (!lengths.has(to)) throw new Error(`No way from ${from.key} to ${to.key}`);
  const points = [];
  for (let node = to; node; node = before.get(node)) points.unshift(node.point);
  return points;
}

// Carries on a line of [x, z] points in a straight line, `metres` beyond both of its ends.
function extend(points, metres) {
  const beyond = (end, next) =>
    end.map((value, axis) =>
      round(value + ((value - next[axis]) / getGap(end, next)) * metres)
    );
  return [beyond(points[0], points[1]), ...points, beyond(points.at(-1), points.at(-2))];
}

function importPath(nodes, { through, startsAt, overrun = 0 }) {
  const stops = through.map((place) => findNode(nodes, place));
  const points = stops.slice(1).flatMap((stop, i) => findWay(stops[i], stop));
  // Points closer than this would make the road twist.
  const line = points.filter((point, i) => i === 0 || getGap(point, points[i - 1]) > 0.5);
  if (startsAt) line[0] = startsAt;
  return overrun > 0 ? extend(line, overrun) : line;
}

function samplePath(points, step = 3) {
  const path = createRoadPath(points);
  const count = Math.ceil(path.length / step);
  return Array.from({ length: count + 1 }, (_, i) => {
    const { x, z } = path.at((i / count) * path.length);
    return [x, z];
  });
}

const { elements } = await download();
const ways = elements.filter(({ type }) => type === 'way');
const project = createProjection(ways.find(({ id }) => id === MAIN_ROAD_ID).geometry[0]);
const nodes = createGraph(
  ways.filter(({ tags }) => tags.highway),
  project
);
const paths = Object.fromEntries(
  ROUTE_PLANS.map((plan) => [plan.id, importPath(nodes, plan)])
);

const roads = ROUTE_PLANS.map(({ id, kind }) => ({
  path: createRoadPath(paths[id]),
  samples: samplePath(paths[id]),
  halfWidth: SIZES.kinds[kind].halfWidth
}));
const known = JSON.parse(await readFile(new URL('mapData.json', MAP_FOLDER), 'utf8'));
const knownKeys = new Set(known.buildings.map(({ outline }) => outline[0].join()));
const isBeside = (outline) =>
  roads.some(({ path, halfWidth }) =>
    outline.some(
      ([x, z]) => Math.abs(path.nearest(x, z).offset) < halfWidth + BUILDING_RANGE
    )
  );
const isInTheWay = (outline) =>
  roads.some(
    ({ path, samples, halfWidth }) =>
      samples.some(([x, z]) => isInsideOutline(outline, x, z)) ||
      samplePath([...outline, outline[0]], 2).some(
        ([x, z]) => Math.abs(path.nearest(x, z).offset) < halfWidth - INTRUSION
      )
  );
const beside = ways
  .filter(({ tags }) => tags.building)
  .map(({ geometry, tags }) => ({
    outline: geometry.slice(0, -1).map(project),
    levels: Number(tags['building:levels']) || null
  }))
  .filter(({ outline }) => outline.length > 2 && isBeside(outline))
  .filter(({ outline }) => !knownKeys.has(outline[0].join()));
const buildings = beside.filter(({ outline }) => !isInTheWay(outline));

await writeFile(
  OUTPUT,
  `${JSON.stringify({ attribution: known.attribution, paths, buildings })}\n`
);
for (const [id, path] of Object.entries(paths)) {
  console.log(id, Math.round(createRoadPath(path).length), 'm');
}
console.log(
  `${buildings.length} buildings, ${beside.length - buildings.length} left out`
);
