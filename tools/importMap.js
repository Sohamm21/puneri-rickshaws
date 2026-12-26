// Downloads FC Road from OpenStreetMap and saves it as shared/map/fcRoad.json.
// Run with `npm run import-map`. Output is in metres: x is east, -z is north.
import { writeFile } from 'node:fs/promises';
import { createRoadPath } from '../shared/map/roadPath.js';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const OUTPUT = new URL('../shared/map/fcRoad.json', import.meta.url);
const MAIN_ROAD_ID = 281308015;
const MAIN_ROAD_NAME = 'Gopal Krushna Gokhale Path';
const BUILDING_RANGE = 45;
const MIN_BUILDING_OFFSET = 9.5;
const SIDE_STREET_LENGTH = 60;
const SIDE_STREET_TYPES = ['primary', 'secondary', 'tertiary', 'residential'];

const QUERY = `[out:json][timeout:50];
way(${MAIN_ROAD_ID})->.road;
.road out tags geom;
(way(around.road:60)["building"];way(around.road:5)["highway"];);
out tags geom;
node(around.road:12)["highway"="crossing"];
out;`;

const round = (value) => Math.round(value * 10) / 10;

async function download() {
  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': 'osm-road-import/1.0' },
    body: new URLSearchParams({ data: QUERY })
  });
  if (!response.ok) throw new Error(`Overpass replied ${response.status}`);
  return (await response.json()).elements;
}

function createProjection(origin) {
  const metresPerLat = 110574;
  const metresPerLon = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return ({ lat, lon }) => [
    round((lon - origin.lon) * metresPerLon),
    round(-(lat - origin.lat) * metresPerLat)
  ];
}

function importBuildings(ways, project, road) {
  return ways
    .filter((way) => way.tags.building)
    .map((way) => ({
      outline: way.geometry.slice(0, -1).map(project),
      levels: Number(way.tags['building:levels']) || null
    }))
    .filter(({ outline }) => {
      const spots = outline.map(([x, z]) => road.nearest(x, z));
      const closest = Math.min(...spots.map(({ offset }) => Math.abs(offset)));
      const isAlongside = spots.some(
        ({ distance }) => distance > 0 && distance < road.length
      );
      return isAlongside && closest > MIN_BUILDING_OFFSET && closest < BUILDING_RANGE;
    });
}

function trimPath(points, maxLength) {
  const path = [points[0]];
  let length = 0;
  for (let i = 1; i < points.length && length < maxLength; i++) {
    length += Math.hypot(
      points[i][0] - points[i - 1][0],
      points[i][1] - points[i - 1][1]
    );
    path.push(points[i]);
  }
  return path;
}

// A street can end at the main road or cross it, giving one or two branches.
function importSideStreets(ways, mainRoad, project, road) {
  const nodeKey = ({ lat, lon }) => `${lat},${lon}`;
  const mainNodes = new Set(mainRoad.geometry.map(nodeKey));

  return ways
    .filter((way) => SIDE_STREET_TYPES.includes(way.tags.highway))
    .filter((way) => way.tags.name !== MAIN_ROAD_NAME)
    .flatMap((way) => {
      const joint = way.geometry.findIndex((node) => mainNodes.has(nodeKey(node)));
      if (joint < 0) return [];
      const branches = [
        way.geometry.slice(joint),
        way.geometry.slice(0, joint + 1).reverse()
      ];
      return branches
        .filter((branch) => branch.length > 1)
        .map((branch) => {
          const path = trimPath(branch.map(project), SIDE_STREET_LENGTH);
          const end = road.nearest(...path.at(-1));
          return {
            name: way.tags.name ?? null,
            distance: round(road.nearest(...path[0]).distance),
            side: end.offset > 0 ? 'east' : 'west',
            path
          };
        });
    })
    .sort((a, b) => a.distance - b.distance);
}

function importCrossings(nodes, project, road) {
  const minGap = 10;
  const distances = nodes
    .map((node) => road.nearest(...project(node)).distance)
    .sort((a, b) => a - b);
  return distances
    .filter((distance, i) => i === 0 || distance - distances[i - 1] > minGap)
    .map(round);
}

const elements = await download();
const mainRoad = elements.find(({ id }) => id === MAIN_ROAD_ID);
const ways = elements.filter(({ type, id }) => type === 'way' && id !== MAIN_ROAD_ID);
const project = createProjection(mainRoad.geometry[0]);
const centreline = mainRoad.geometry.map(project);
const road = createRoadPath(centreline);

const map = {
  attribution: 'Map data © OpenStreetMap contributors, ODbL 1.0',
  centreline,
  buildings: importBuildings(ways, project, road),
  sideStreets: importSideStreets(ways, mainRoad, project, road),
  crossings: importCrossings(
    elements.filter(({ type }) => type === 'node'),
    project,
    road
  )
};
await writeFile(OUTPUT, `${JSON.stringify(map)}\n`);
console.log(
  `Saved ${Math.round(road.length)} m of road, ${map.buildings.length} buildings, ` +
    `${map.sideStreets.length} side streets and ${map.crossings.length} crossings.`
);
