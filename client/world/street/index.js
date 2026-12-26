import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { STREET_NAMES } from '../../../shared/map/fcRoadPlaces.js';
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

// Name boards at side streets, facing drivers coming up the one-way road.
function createStreetSigns(road, sideStreets) {
  return Object.entries(STREET_NAMES).map(([mapName, label]) => {
    const { distance, side } = sideStreets.find(({ name }) => name === mapName);
    const { x, z, yaw } = road.at(
      distance - STREET.sideStreetWidth,
      signedOffset(side, STREET.boundaryOffset - 1)
    );
    return { ...label, colour: STREET_SIGN_COLOUR, x, y: 2.6, z, yaw, width: 2.6 };
  });
}

export function createStreet({ road, layout, buildings, sideStreets, crossings }) {
  const plans = planBuildings([
    ...buildings,
    ...createInfillBuildings(buildings, road, layout.openings)
  ]);
  const streetSigns = createStreetSigns(road, sideStreets);
  const famousShops = placeFamousShops(plans, road);
  const shops = createShops([
    ...famousShops,
    ...placeOrdinaryShops(plans, road, layout.openings, famousShops)
  ]);
  const leafTexture = createLeafTexture();
  const people = createPeople(road, plans);

  const street = new THREE.Group();
  const surfaces = createSurfaces({ road, layout, sideStreets, crossings });
  street.add(
    createBuildings(plans, road),
    shops.group,
    createBillboards(road),
    createCampuses(road, layout.openings),
    createTrees(road, layout.trees, leafTexture),
    createHedges(road, layout.hedges, leafTexture),
    createLamps(layout.lamps),
    createSignals(layout.signals),
    createParkedVehicles(layout),
    people.group,
    createWires(road),
    createFurniture(road, layout),
    createSignPosts(streetSigns),
    createSigns([...shops.signs, ...createCampusSigns(road), ...streetSigns])
  );
  enableShadows(street);
  enableShadows(surfaces, { cast: false });
  street.add(surfaces);
  return { group: street, update: people.update };
}
