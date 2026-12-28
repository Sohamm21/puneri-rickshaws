// Downloads the street of a map from OpenStreetMap and saves it as the mapData.json of that map.
// Run with `npm run import-map -- fcRoad`, or the id of another map with an osm.js. Output is in metres: x is east, -z is north.
import { writeFile } from 'node:fs/promises';
import { createRoadPath } from '../shared/street/roadPath.js';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const [mapId = 'fcRoad'] = process.argv.slice(2);
if (!/^\w+$/.test(mapId)) throw new Error(`"${mapId}" is not the id of a map`);
const MAP_FOLDER = new URL(`../shared/maps/${mapId}/`, import.meta.url);
const { MAIN_ROAD_ID, MAIN_ROAD_NAME } = await import(new URL('osm.js', MAP_FOLDER));
const OUTPUT = new URL('mapData.json', MAP_FOLDER);
const BUILDING_RANGE = 45;
const MIN_BUILDING_OFFSET = 9.5;
const SIDE_STREET_LENGTH = 110;
const SIDE_STREET_BUILDING_RANGE = 22;
const MIN_CONTINUATION_SCORE = 0.6;
const SIDE_STREET_TYPES = ['primary', 'secondary', 'tertiary', 'residential'];

const QUERY = `[out:json][timeout:50];
way(${MAIN_ROAD_ID})->.road;
.road out tags geom;
(way(around.road:140)["building"];way(around.road:140)["highway"];);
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

// Keeps buildings beside the main road or beside one of its side streets.
function importBuildings(ways, project, road, sideStreets) {
  const sidePaths = sideStreets.map(({ path }) => createRoadPath(path));
  const getGap = (path, outline) =>
    Math.min(...outline.map(([x, z]) => Math.abs(path.nearest(x, z).offset)));

  return ways
    .filter((way) => way.tags.building)
    .map((way) => ({
      outline: way.geometry.slice(0, -1).map(project),
      levels: Number(way.tags['building:levels']) || null
    }))
    .filter(({ outline }) => {
      const isAlongside = outline
        .map(([x, z]) => road.nearest(x, z))
        .some(({ distance }) => distance > 0 && distance < road.length);
      const mainGap = getGap(road, outline);
      if (!isAlongside || mainGap <= MIN_BUILDING_OFFSET) return false;
      const sideGaps = sidePaths.map((path) => getGap(path, outline));
      return (
        mainGap < BUILDING_RANGE || Math.min(...sideGaps) < SIDE_STREET_BUILDING_RANGE
      );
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

const nodeKey = ({ lat, lon }) => `${lat},${lon}`;

// Maps split one street into several ways, so this carries on along the way that continues in
// the most similar direction, preferring one with the same name.
function extendBranch(nodes, name, ways, project) {
  const extended = [...nodes];
  const used = new Set();
  const getLength = () => createRoadPath(extended.map(project).filter(isNewPoint)).length;

  while (getLength() < SIDE_STREET_LENGTH) {
    const end = extended.at(-1);
    const heading = getHeading(project(extended.at(-2)), project(end));
    const next = ways
      .filter((way) => !used.has(way.id) && way.tags.name !== MAIN_ROAD_NAME)
      .flatMap((way) => {
        const joint = way.geometry.findIndex((node) => nodeKey(node) === nodeKey(end));
        if (joint < 0) return [];
        return [way.geometry.slice(joint), way.geometry.slice(0, joint + 1).reverse()]
          .filter((branch) => branch.length > 1)
          .filter((branch) => nodeKey(branch[1]) !== nodeKey(extended.at(-2)))
          .map((branch) => {
            const direction = getHeading(project(branch[0]), project(branch[1]));
            const straightness = Math.cos(direction - heading);
            const isSameStreet = Boolean(name) && way.tags.name === name;
            return { way, branch, score: straightness + (isSameStreet ? 0.5 : 0) };
          });
      })
      .filter(({ score }) => score > MIN_CONTINUATION_SCORE)
      .sort((a, b) => b.score - a.score)[0];
    if (!next) break;
    used.add(next.way.id);
    extended.push(...next.branch.slice(1));
  }
  return extended;
}

function getHeading([fromX, fromZ], [toX, toZ]) {
  return Math.atan2(toZ - fromZ, toX - fromX);
}

function isNewPoint([x, z], i, points) {
  return i === 0 || x !== points[i - 1][0] || z !== points[i - 1][1];
}

// Cuts the last stretch short so every street is at most `maxLength`.
function cutPath(points, maxLength) {
  const path = createRoadPath(points);
  if (path.length <= maxLength) return points;
  const end = path.at(maxLength);
  return [...trimPath(points, maxLength).slice(0, -1), [round(end.x), round(end.z)]];
}

// A street can end at the main road or cross it, giving one or two branches.
function importSideStreets(ways, mainRoad, project, road) {
  const mainNodes = new Set(mainRoad.geometry.map(nodeKey));

  const streets = ways.filter((way) => SIDE_STREET_TYPES.includes(way.tags.highway));
  return streets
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
          const nodes = extendBranch(branch, way.tags.name, streets, project);
          const path = cutPath(nodes.map(project).filter(isNewPoint), SIDE_STREET_LENGTH);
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

const sideStreets = importSideStreets(ways, mainRoad, project, road);
const map = {
  attribution: 'Map data © OpenStreetMap contributors, ODbL 1.0',
  centreline,
  buildings: importBuildings(ways, project, road, sideStreets),
  sideStreets,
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
