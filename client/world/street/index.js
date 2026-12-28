import * as THREE from 'three';
import { createRoadCrossers } from '../../../shared/people/roadCrossers.js';
import { STREET } from '../../../shared/config.js';
import { placeGarbage } from '../../../shared/street/garbage.js';
import { createClearDistance } from '../../../shared/street/outlines.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { getMapModels } from '../../maps/index.js';
import { pause } from '../../pause.js';
import { keepDark } from '../nightfall.js';
import { createRoutesView } from '../routes/index.js';
import { applyScans } from '../scans.js';
import { applySplats } from '../splatting.js';
import { enableShadows } from '../sun.js';
import { weatherGroup } from '../weathering.js';
import { createBillboards } from './billboards.js';
import { createBuildings, findOpenFronts, planBuildings } from './buildings.js';
import { createArchGates, createCampuses, createCampusSigns } from './campuses.js';
import {
  createInfillBuildings,
  placeFamousShops,
  placeOrdinaryShops
} from './frontages.js';
import { createCornerPosts, createFurniture, createSignPosts } from './furniture.js';
import { createGarbageHeaps } from './garbageHeaps.js';
import { createGutkaStains } from './gutkaStains.js';
import { createGroundMix } from './groundMix.js';
import { createHedges } from './hedges.js';
import { createLaneBuildings, createLanePoles } from './laneScenery.js';
import { createLaneWalls } from './laneWalls.js';
import { createLamps } from './lamps.js';
import { createLandmarks } from './landmarks.js';
import { createLeafTexture } from './leafTextures.js';
import { createLitter, getDrawnHeight } from './litter.js';
import { createLitterBins } from './litterBins.js';
import { createCarView } from './parkedCarView.js';
import { createScooterView } from './parkedScooterView.js';
import { createPeople } from './people.js';
import { createPatiWall } from './patiWall.js';
import { createPotholeView } from './potholes.js';
import { createRoadWear } from './roadWear.js';
import { createShops } from './shops.js';
import { createSignals } from './signals.js';
import { createSigns } from './signs.js';
import { createBreakerSigns, createBreakerView } from './speedBreakers.js';
import { createSurfaces } from './surfaces.js';
import { createTrees } from './trees.js';
import { createTyreMarks } from './tyreMarks.js';
import { createWires } from './wires.js';

const STREET_SIGN_COLOUR = '#0b5a34';
// Metres from the end of the corner to the board.
const SIGN_ROOM = 0.3;
const END_SIGN = {
  name: 'Rickshaws turn back',
  marathi: 'रिक्षा परत फिरवा',
  colour: '#9a1f1a'
};
const SHOP_BUILDING_OFFSET = 25;
const GROUND_WEAR = { grime: 0.6, bump: 0.008 };
const WALL_WEAR = { grime: 0.5, splash: 0.5, bump: 0.01 };
const CLEAN_WALL_WEAR = { grime: 0.28, splash: 0.3, bump: 0.003 };
const BARK_WEAR = { grime: 0.6, splash: 0.2, bump: 0.008 };
// What shops sell whose customers drop cups and wrappers at the door.
const SNACKS = ['snacks', 'sweets'];
// Light, so that the pati can be read.
const PATI_WEAR = { grime: 0.3, splash: 0.35, bump: 0.003 };
const VEHICLE_WEAR = { grime: 0.16, splash: 0.4, bump: 0 };

// Name boards at the far corner of side streets, facing drivers coming up the one-way road, so
// that they never stand in front of the mouth. An arrow points into the lane.
function createStreetSigns({ road, lanes, kerbs, places }) {
  return Object.entries(places.streetNames).map(([mapName, label]) => {
    const { distance, side } = lanes.find(({ name }) => name === mapName);
    const { to } = kerbs.openings[side].find((opening) => opening.to > distance);
    const { x, z, yaw } = road.at(
      to + SIGN_ROOM,
      signedOffset(side, STREET.boundaryOffset - 1.1)
    );
    const arrow = side === 'east' ? 'right' : 'left';
    return { ...label, arrow, colour: STREET_SIGN_COLOUR, x, y: 2.6, z, yaw, width: 2.6 };
  });
}

// Boards at both ends of the playable road, where only the traffic may carry on.
function createEndSigns(road) {
  const { openEnds } = road;
  return [
    { distance: road.start, turn: Math.PI, isOpen: openEnds.start },
    { distance: road.end, turn: 0, isOpen: openEnds.end }
  ].flatMap(({ distance, turn, isOpen }) =>
    (isOpen ? [] : [-5.7, 5.7]).map((offset) => {
      const { x, z, yaw } = road.at(distance, offset);
      return { ...END_SIGN, x, y: 2.6, z, yaw: yaw + turn, width: 2.6 };
    })
  );
}

// Buildings that do not face the main road are homes.
function markHomes(buildings, road) {
  return buildings.map((building) => {
    const offsets = building.outline.map(([x, z]) => Math.abs(road.nearest(x, z).offset));
    return { ...building, isResidential: Math.min(...offsets) > SHOP_BUILDING_OFFSET };
  });
}

// Builds everything that stands on or beside the road. `scans` are the pictures from scans.js, and
// without them the surfaces are plain. `crossers` are the people who cross, as in people.js, and
// `onWalkerKnockdown` is called when the player knocks over somebody on a footpath. It pauses now and
// then, so that the page does not freeze.
export async function createStreet(
  map,
  {
    crossers = createRoadCrossers(map.road, map.layout, map.crossings),
    scans = null,
    onWalkerKnockdown
  } = {}
) {
  const { road, lanes, layout, buildings, potholes, speedBreakers, network } = map;
  const models = getMapModels(map.id);
  const frontBuildings = [...markHomes(buildings, road), ...createInfillBuildings(map)];
  const plans = planBuildings([
    ...frontBuildings,
    ...createLaneBuildings(lanes, frontBuildings, network)
  ]);
  const streetSigns = [
    ...createStreetSigns(map),
    ...createEndSigns(road),
    ...createBreakerSigns(map)
  ];
  const famousShops = placeFamousShops(plans, map);
  const ordinaryShops = placeOrdinaryShops(plans, map, famousShops);
  const shops = createShops([
    ...famousShops.filter(({ hasOwnBuilding }) => !hasOwnBuilding),
    ...ordinaryShops
  ]);
  await pause();
  const garbage = placeGarbage(map);
  const litter = createLitter(
    map,
    garbage,
    ordinaryShops.filter(({ stock }) => SNACKS.includes(stock))
  );
  const getHeight = (x, z) => getDrawnHeight(map, x, z);
  const leafTexture = createLeafTexture();
  const landmarks = createLandmarks(famousShops, models.landmarks, road, leafTexture);
  await pause();
  const people = createPeople(
    map,
    garbage.wall ? [...plans, garbage.wall] : plans,
    crossers,
    { onWalkerKnockdown }
  );
  const signals = createSignals(layout.signals);
  const scooters = createScooterView(layout.parkedScooters);
  const cars = createCarView(layout.parkedCars);
  const parked = keepDark(new THREE.Group().add(scooters.group, cars.group));
  const lamps = createLamps(layout.lamps);
  const boards = new THREE.Group();
  for (const board of models.createBoards(map)) boards.add(board);
  if (garbage.wall) boards.add(createPatiWall(garbage.wall));

  await pause();
  const street = new THREE.Group();
  const surfaces = weatherGroup(
    new THREE.Group().add(
      createSurfaces(map),
      createBreakerView(speedBreakers),
      createPotholeView(road, potholes)
    ),
    GROUND_WEAR
  );
  await pause();
  const structures = new THREE.Group();
  structures.add(
    createBuildings(plans, road, lanes, landmarks.replaced),
    shops.group,
    createCampuses(map, models.gates),
    createLaneWalls(lanes),
    createFurniture(map),
    createCornerPosts(layout.cornerPosts)
  );
  await pause();
  street.add(
    weatherGroup(structures, WALL_WEAR),
    weatherGroup(landmarks.group, CLEAN_WALL_WEAR),
    weatherGroup(createArchGates(map, models.gates), CLEAN_WALL_WEAR),
    createBillboards(map),
    weatherGroup(createTrees(map, leafTexture), BARK_WEAR),
    createHedges(map, [...layout.hedges, ...landmarks.hedges], leafTexture),
    createLanePoles(lanes),
    lamps.group,
    signals.group,
    weatherGroup(parked, VEHICLE_WEAR),
    people.group,
    createWires(road),
    litter.group,
    createGutkaStains(map, plans, [...ordinaryShops, ...findOpenFronts(plans)]),
    createLitterBins(garbage.bins, getHeight),
    weatherGroup(boards, PATI_WEAR),
    weatherGroup(createGarbageHeaps(garbage.heaps, getHeight), VEHICLE_WEAR),
    createSignPosts(streetSigns),
    createSigns([...shops.signs, ...createCampusSigns(map), ...streetSigns])
  );
  await pause();
  enableShadows(street);
  enableShadows(surfaces, { cast: false });
  const roadWear = createRoadWear(road, lanes, potholes, speedBreakers);
  // Stains in the shade of a tree would glow without this.
  roadWear.add(createTyreMarks(map));
  enableShadows(roadWear, { cast: false });
  street.add(surfaces, roadWear);
  await pause();
  if (network.routes.length > 0) street.add(createRoutesView(map));
  await pause();
  if (scans) {
    applyScans(street, scans);
    applySplats(surfaces, createGroundMix(map), scans);
  }
  return {
    group: street,
    update(viewer, dt, vehicles = []) {
      people.update(viewer, dt, vehicles);
      litter.update(viewer, dt, vehicles);
    },
    honk: people.honk,
    lampHeads: lamps.heads,
    getPeopleNear: people.getPeopleNear,
    getPlacesNear: people.getPlacesNear,
    getPeopleOnRoad: people.getPeopleOnRoad,
    getPeopleInTraffic: people.getPeopleInTraffic,
    moveScooter: scooters.moveScooter,
    showMovedCars: cars.showMoved,
    showSignals: signals.show,
    setNightfall: lamps.setNightfall,
    getClearDistance: createClearDistance(plans)
  };
}
