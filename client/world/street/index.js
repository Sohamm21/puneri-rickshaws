import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { STREET_NAMES } from '../../../shared/map/fcRoadPlaces.js';
import { createClearDistance } from '../../../shared/map/outlines.js';
import { signedOffset } from '../../../shared/map/streetLayout.js';
import { enableShadows } from '../sun.js';
import { createBillboards } from './billboards.js';
import { createBuildings, planBuildings } from './buildings.js';
import { createCampuses, createCampusSigns } from './campuses.js';
import {
  createInfillBuildings,
  placeFamousShops,
  placeOrdinaryShops
} from './frontages.js';
import { createLeafTexture } from './foliage.js';
import { createFurniture, createSignPosts } from './furniture.js';
import { createHedges } from './hedges.js';
import { createLaneBuildings, createLanePoles } from './laneScenery.js';
import { createLaneWalls } from './laneWalls.js';
import { createLamps } from './lamps.js';
import { createParkedVehicles } from './parked.js';
import { createPeople } from './people.js';
import { createShops } from './shops.js';
import { createSignals } from './signals.js';
import { createSigns } from './signs.js';
import { createSurfaces } from './surfaces.js';
import { createTrees } from './trees.js';
import { createWires } from './wires.js';

const STREET_SIGN_COLOUR = '#0b5a34';
const SHOP_BUILDING_OFFSET = 25;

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

// Buildings that do not face FC Road are homes.
function markHomes(buildings, road) {
  return buildings.map((building) => {
    const offsets = building.outline.map(([x, z]) => Math.abs(road.nearest(x, z).offset));
    return { ...building, isResidential: Math.min(...offsets) > SHOP_BUILDING_OFFSET };
  });
}

export function createStreet({ road, lanes, layout, buildings, crossings }) {
  const frontBuildings = [
    ...markHomes(buildings, road),
    ...createInfillBuildings(buildings, road, layout.openings, lanes)
  ];
  const plans = planBuildings([
    ...frontBuildings,
    ...createLaneBuildings(lanes, frontBuildings)
  ]);
  const streetSigns = createStreetSigns(road, lanes, layout.openings);
  const famousShops = placeFamousShops(plans, road);
  const shops = createShops([
    ...famousShops,
    ...placeOrdinaryShops(plans, road, layout.openings, famousShops)
  ]);
  const leafTexture = createLeafTexture();
  const people = createPeople(road, plans, layout.openings);

  const street = new THREE.Group();
  const surfaces = createSurfaces({ road, layout, lanes, crossings });
  street.add(
    createBuildings(plans, road, lanes),
    shops.group,
    createBillboards(road),
    createCampuses(road, layout.openings),
    createTrees(road, layout.trees, lanes, leafTexture),
    createHedges(road, layout.hedges, lanes, leafTexture),
    createLaneWalls(lanes),
    createLanePoles(lanes),
    createLamps(layout.lamps),
    createSignals(layout.signals),
    createParkedVehicles(layout),
    people.group,
    createWires(road),
    createFurniture(road, layout, lanes),
    createSignPosts(streetSigns),
    createSigns([...shops.signs, ...createCampusSigns(road), ...streetSigns])
  );
  enableShadows(street);
  enableShadows(surfaces, { cast: false });
  street.add(surfaces);
  return {
    group: street,
    update: people.update,
    getClearDistance: createClearDistance(plans)
  };
}
