import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { STREET_NAMES } from '../../../shared/map/fcRoadPlaces.js';
import { createClearDistance } from '../../../shared/map/outlines.js';
import { signedOffset } from '../../../shared/map/streetLayout.js';
import { keepDark } from '../nightfall.js';
import { applyScans } from '../scans.js';
import { applySplats } from '../splatting.js';
import { enableShadows } from '../sun.js';
import { weatherGroup } from '../weathering.js';
import { createBillboards } from './billboards.js';
import { createBuildings, planBuildings } from './buildings.js';
import { createArchGates, createCampuses, createCampusSigns } from './campuses.js';
import {
  createInfillBuildings,
  placeFamousShops,
  placeOrdinaryShops
} from './frontages.js';
import { createFurniture, createSignPosts } from './furniture.js';
import { createGroundMix } from './groundMix.js';
import { createHedges } from './hedges.js';
import { createLaneBuildings, createLanePoles } from './laneScenery.js';
import { createLaneWalls } from './laneWalls.js';
import { createLamps } from './lamps.js';
import { createLandmarks } from './landmarks.js';
import { createLeafTexture } from './leafTextures.js';
import { createCarView } from './parkedCarView.js';
import { createScooterView } from './parkedScooterView.js';
import { createPeople } from './people.js';
import { createPotholeView } from './potholes.js';
import { createRoadWear } from './roadWear.js';
import { createShops } from './shops.js';
import { createSignals } from './signals.js';
import { createSigns } from './signs.js';
import { createBreakerSigns, createBreakerView } from './speedBreakers.js';
import { createSurfaces } from './surfaces.js';
import { createTrees } from './trees.js';
import { createWires } from './wires.js';

const STREET_SIGN_COLOUR = '#0b5a34';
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
const VEHICLE_WEAR = { grime: 0.16, splash: 0.4, bump: 0 };

// Name boards at side streets, facing drivers coming up the one-way road.
function createStreetSigns(road, lanes, openings) {
  return Object.entries(STREET_NAMES).map(([mapName, label]) => {
    const { distance, side } = lanes.find(({ name }) => name === mapName);
    const { from } = openings[side].find(({ to }) => to > distance - 3);
    const { x, z, yaw } = road.at(
      from - 1.5,
      signedOffset(side, STREET.boundaryOffset - 1)
    );
    return { ...label, colour: STREET_SIGN_COLOUR, x, y: 2.6, z, yaw, width: 2.6 };
  });
}

// Boards at both ends of the playable road, where only the traffic may carry on.
function createEndSigns(road) {
  return [
    { distance: STREET.startDistance, turn: Math.PI },
    { distance: STREET.endDistance, turn: 0 }
  ].flatMap(({ distance, turn }) =>
    [-5.7, 5.7].map((offset) => {
      const { x, z, yaw } = road.at(distance, offset);
      return { ...END_SIGN, x, y: 2.6, z, yaw: yaw + turn, width: 2.6 };
    })
  );
}

// Buildings that do not face FC Road are homes.
function markHomes(buildings, road) {
  return buildings.map((building) => {
    const offsets = building.outline.map(([x, z]) => Math.abs(road.nearest(x, z).offset));
    return { ...building, isResidential: Math.min(...offsets) > SHOP_BUILDING_OFFSET };
  });
}

// Builds everything that stands on or beside the road. `scans` are the pictures from scans.js, and
// without them the surfaces are plain.
export function createStreet(map, { onKnockdown, scans = null } = {}) {
  const { road, lanes, layout, buildings, crossings, potholes, speedBreakers } = map;
  const frontBuildings = [
    ...markHomes(buildings, road),
    ...createInfillBuildings(buildings, road, layout.openings, lanes)
  ];
  const plans = planBuildings([
    ...frontBuildings,
    ...createLaneBuildings(lanes, frontBuildings)
  ]);
  const streetSigns = [
    ...createStreetSigns(road, lanes, layout.openings),
    ...createEndSigns(road),
    ...createBreakerSigns(road)
  ];
  const famousShops = placeFamousShops(plans, road);
  const shops = createShops([
    ...famousShops.filter(({ hasOwnBuilding }) => !hasOwnBuilding),
    ...placeOrdinaryShops(plans, road, layout.openings, famousShops)
  ]);
  const leafTexture = createLeafTexture();
  const landmarks = createLandmarks(famousShops, road, leafTexture);
  const people = createPeople(map, plans, onKnockdown);
  const signals = createSignals(layout.signals);
  const scooters = createScooterView(layout.parkedScooters);
  const cars = createCarView(layout.parkedCars);
  const parked = keepDark(new THREE.Group().add(scooters.group, cars.group));
  const lamps = createLamps(layout.lamps);

  const street = new THREE.Group();
  const surfaces = weatherGroup(
    new THREE.Group().add(
      createSurfaces({ road, layout, lanes, crossings, speedBreakers }),
      createBreakerView(speedBreakers),
      createPotholeView(road, potholes)
    ),
    GROUND_WEAR
  );
  const structures = new THREE.Group();
  structures.add(
    createBuildings(plans, road, lanes, landmarks.replaced),
    shops.group,
    createCampuses(road, layout.openings),
    createLaneWalls(lanes),
    createFurniture(road, layout, lanes)
  );
  street.add(
    weatherGroup(structures, WALL_WEAR),
    weatherGroup(landmarks.group, CLEAN_WALL_WEAR),
    weatherGroup(createArchGates(road), CLEAN_WALL_WEAR),
    createBillboards(road),
    weatherGroup(createTrees(road, layout.trees, lanes, leafTexture), BARK_WEAR),
    createHedges(road, [...layout.hedges, ...landmarks.hedges], lanes, leafTexture),
    createLanePoles(lanes),
    lamps.group,
    signals.group,
    weatherGroup(parked, VEHICLE_WEAR),
    people.group,
    createWires(road),
    createSignPosts(streetSigns),
    createSigns([...shops.signs, ...createCampusSigns(road), ...streetSigns])
  );
  enableShadows(street);
  enableShadows(surfaces, { cast: false });
  const roadWear = createRoadWear(road, lanes, potholes, speedBreakers);
  // Stains in the shade of a tree would glow without this.
  enableShadows(roadWear, { cast: false });
  street.add(surfaces, roadWear);
  if (scans) {
    applyScans(street, scans);
    applySplats(surfaces, createGroundMix(map), scans);
  }
  return {
    group: street,
    update: people.update,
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
