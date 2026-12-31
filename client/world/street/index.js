import * as THREE from 'three';
import { createRoadCrossers } from '../../../shared/people/roadCrossers.js';
import { SHOP_LIGHT, STREET } from '../../../shared/config.js';
import { placeGarbage } from '../../../shared/street/garbage.js';
import { createClearDistance, getSquare } from '../../../shared/street/outlines.js';
import { signedOffset, TREE_TRUNK_RADIUS } from '../../../shared/street/streetLayout.js';
import { getMapModels } from '../../maps/index.js';
import { loadSignFont } from '../../signwriting.js';
import { patientPause } from '../../patientPause.js';
import { placeShopLight } from '../lampLight.js';
import { keepDark } from '../nightfall.js';
import { createRoutesView } from '../routes/index.js';
import { applyScans } from '../scans.js';
import { applySplats } from '../splatting.js';
import { standStill } from '../standStill.js';
import { enableShadows } from '../sun.js';
import { prepareTempoPicture, requestTempoPicture } from '../traffic/tempoPicture.js';
import { weatherGroup } from '../weathering.js';
import { createBreakerSigns } from './breakerSigns.js';
import { createBillboards } from './billboards.js';
import { prepareBoardPictures } from './boardPictures.js';
import { createBuildings, findOpenFronts, planBuildings } from './buildings.js';
import { createBusStopSigns } from './busShelters.js';
import { createArchGates, createCampuses, createCampusSigns } from './campuses.js';
import { updateBreeze } from './foliage.js';
import {
  createInfillBuildings,
  placeFamousShops,
  placeOrdinaryShops
} from './frontages.js';
import { createCornerPosts, createFurniture, createSignPosts } from './furniture.js';
import { createGarbageHeaps } from './garbageHeaps.js';
import { createGroundMix } from './groundMix.js';
import { loadGroundPictures } from './groundPictures.js';
import { createHedges } from './hedges.js';
import { createLaneBuildings, createLanePoles } from './laneScenery.js';
import { createLaneWalls } from './laneWalls.js';
import { createLamps } from './lamps.js';
import { createLandmarks } from './landmarks.js';
import { createLeafTexture } from './leafTextures.js';
import { createDecoration } from './decoration.js';
import { getDrawnHeight } from './litter.js';
import { createLitterBins } from './litterBins.js';
import { prepareCarPictures, requestCarPictures } from './carPicture.js';
import { createCarView } from './parkedCarView.js';
import { createScooterView } from './parkedScooterView.js';
import { createPeople } from './people.js';
import { createPatiWall } from './patiWall.js';
import { createPotholeView } from './potholes.js';
import { createRoadWear } from './roadWear.js';
import { createShops } from './shops.js';
import { createSignals } from './signals.js';
import { createSigns } from './signs.js';
import { createBreakerView } from './speedBreakers.js';
import { gatherStillThings } from './stillStreet.js';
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
// At a dead end not even the traffic does.
const DEAD_END_SIGN = {
  name: 'Work in progress since 2016',
  marathi: 'काम चालू, रस्ता बंद',
  colour: '#9a1f1a'
};
const SHOP_BUILDING_OFFSET = 25;
const GROUND_WEAR = { grime: 0.6, bump: 0.008 };
// Rain does not leave clouds on a wall. wallWear.js draws where it runs.
const WALL_WEAR = { grime: 0.5, splash: 0.55, bump: 0.006, clouds: 0.2 };
const CLEAN_WALL_WEAR = { grime: 0.28, splash: 0.3, bump: 0.003, clouds: 0.3 };
const BARK_WEAR = { grime: 0.6, splash: 0.2, bump: 0.008 };
// Light, so that the pati can be read.
const PATI_WEAR = { grime: 0.3, splash: 0.35, bump: 0.003, clouds: 0.2 };
const VEHICLE_WEAR = { grime: 0.16, splash: 0.4, bump: 0 };

// How high name boards hang, and beside a signal, whose lower lamps they would run into.
const SIGN_HEIGHT = { usual: 2.6, besideSignal: 4.4, reach: 15 };

// Name boards at the far corner of side streets, facing drivers coming up the one-way road, so
// that they never stand in front of the mouth. An arrow points into the lane.
function createStreetSigns({ road, lanes, kerbs, places, layout }) {
  return Object.entries(places.streetNames).map(([mapName, label]) => {
    const { distance, side } = lanes.find(({ name }) => name === mapName);
    const { to } = kerbs.openings[side].find((opening) => opening.to > distance);
    const { x, z, yaw } = road.at(
      to + SIGN_ROOM,
      signedOffset(side, STREET.boundaryOffset - 1.1)
    );
    const arrow = side === 'east' ? 'right' : 'left';
    const isBesideSignal = layout.signals.some(
      (signal) => Math.hypot(signal.x - x, signal.z - z) < SIGN_HEIGHT.reach
    );
    const y = isBesideSignal ? SIGN_HEIGHT.besideSignal : SIGN_HEIGHT.usual;
    return { ...label, arrow, colour: STREET_SIGN_COLOUR, x, y, z, yaw, width: 2.6 };
  });
}

// Boards at both ends of the playable road, where only the traffic may carry on.
function createEndSigns(road) {
  const { openEnds, hasDeadEnds } = road;
  const sign = hasDeadEnds ? DEAD_END_SIGN : END_SIGN;
  return [
    { distance: road.start, turn: Math.PI, isOpen: openEnds.start },
    { distance: road.end, turn: 0, isOpen: openEnds.end }
  ].flatMap(({ distance, turn, isOpen }) =>
    (isOpen ? [] : [-5.7, 5.7]).map((offset) => {
      const { x, z, yaw } = road.at(distance, offset);
      return { ...sign, x, y: 2.6, z, yaw: yaw + turn, width: 2.6 };
    })
  );
}

// The light that falls out of a famous place with its own building, `lightFront` metres in front of its wall and
// `lightPower` times as bright as usual.
function getFamousLight({ x, z, yaw, width }, { lightFront = 0, lightPower = 1 }) {
  const place = { x: x + Math.sin(yaw) * lightFront, z: z + Math.cos(yaw) * lightFront };
  const power = width * SHOP_LIGHT.famousPower * lightPower;
  return { ...place, yaw, width, power, warmth: 1 };
}

// The light of all open shops and stalls in a group, which they keep in their `userData`.
function findGroundLights(group) {
  const lights = [];
  group.traverse(({ userData }) => lights.push(...(userData.groundLights ?? [])));
  return lights;
}

// Buildings that do not face the main road are homes.
function markHomes(buildings, road) {
  return buildings.map((building) => {
    const offsets = building.outline.map(([x, z]) => Math.abs(road.nearest(x, z).offset));
    return { ...building, isResidential: Math.min(...offsets) > SHOP_BUILDING_OFFSET };
  });
}

// Adds what each of `creators` builds to a group, in this order and with a pause after each.
async function addInSteps(group, creators) {
  for (const create of creators) {
    group.add(await create());
    await patientPause();
  }
}

// Builds everything that stands on or beside the road. `scans` are the pictures from scans.js, and
// without them the surfaces are plain. `crossers` are the people who cross, as in people.js, and
// without `hasDecoration` there is no litter and no dried gutka. `onWalkerKnockdown` is called when the player knocks over somebody on a footpath. It pauses now and
// then, so that the page does not freeze.
export async function createStreet(
  map,
  {
    crossers = createRoadCrossers(map.road, map.layout, map.crossings),
    scans = null,
    hasDecoration = true,
    onWalkerKnockdown
  } = {}
) {
  const { road, lanes, layout, buildings, potholes, speedBreakers, network } = map;
  // These arrive while the rest is built.
  const groundPictures = loadGroundPictures(map);
  requestCarPictures();
  requestTempoPicture();
  const models = getMapModels(map.id);
  const frontBuildings = [...markHomes(buildings, road), ...createInfillBuildings(map)];
  const plans = planBuildings([
    ...frontBuildings,
    ...createLaneBuildings(lanes, frontBuildings, network)
  ]);
  const streetSigns = [...createStreetSigns(map), ...createEndSigns(road)];
  const busStopSigns = createBusStopSigns(layout.busStops);
  const famousShops = placeFamousShops(plans, map);
  const ordinaryShops = placeOrdinaryShops(plans, map, famousShops);
  await Promise.all([prepareBoardPictures(), loadSignFont()]);
  const shops = createShops([
    ...famousShops.filter(({ hasOwnBuilding }) => !hasOwnBuilding),
    ...ordinaryShops
  ]);
  await patientPause();
  const garbage = placeGarbage(map);
  const getHeight = (x, z) => getDrawnHeight(map, x, z);
  await patientPause();
  const leafTexture = createLeafTexture();
  const landmarks = createLandmarks(famousShops, models.landmarks, road, leafTexture);
  await patientPause();
  const people = createPeople(
    map,
    garbage.wall ? [...plans, garbage.wall] : plans,
    crossers,
    { onWalkerKnockdown }
  );
  await patientPause();
  const signals = createSignals(layout.signals);
  const parkedScooters = [...layout.parkedScooters, ...people.scooters];
  const scooters = createScooterView(parkedScooters);
  await prepareCarPictures(patientPause);
  // The traffic is made after the street, all at once, and then finds this ready.
  await prepareTempoPicture(patientPause);
  const cars = await createCarView(layout.parkedCars);
  await patientPause();
  const parked = keepDark(new THREE.Group().add(scooters.group, cars.group));
  const lamps = createLamps(layout.lamps);
  const boards = new THREE.Group();
  for (const board of models.createBoards(map)) boards.add(board);
  if (garbage.wall) boards.add(createPatiWall(garbage.wall));

  await patientPause();
  const street = new THREE.Group();
  const ground = new THREE.Group();
  await addInSteps(ground, [
    () => createSurfaces(map),
    () => createBreakerView(speedBreakers),
    async () => createPotholeView(road, potholes, await groundPictures)
  ]);
  const surfaces = weatherGroup(ground, GROUND_WEAR);
  await patientPause();
  const structures = new THREE.Group();
  await addInSteps(structures, [
    () => createBuildings(plans, road, lanes, landmarks.replaced),
    () => shops.group,
    () => createCampuses(map, models.gates),
    () => createLaneWalls(lanes),
    () => createFurniture(map),
    () => createCornerPosts(layout.cornerPosts)
  ]);
  await patientPause();
  let decoration = null;
  // Builds the litter and the dried gutka, when they are first wanted.
  async function buildDecoration() {
    decoration = await createDecoration(map, {
      garbage,
      shops: ordinaryShops,
      buildings: plans,
      fronts: [...ordinaryShops, ...findOpenFronts(plans)]
    });
    return decoration.group;
  }
  await addInSteps(street, [
    () => weatherGroup(structures, WALL_WEAR),
    () => weatherGroup(landmarks.group, CLEAN_WALL_WEAR),
    () => weatherGroup(createArchGates(map, models.gates), CLEAN_WALL_WEAR),
    () => weatherGroup(createBillboards(map), PATI_WEAR),
    () => weatherGroup(createTrees(map, leafTexture), BARK_WEAR),
    () => createHedges(map, layout.hedges, landmarks.hedges, leafTexture),
    () => createLanePoles(lanes),
    () => lamps.group,
    () => signals.group,
    () => weatherGroup(parked, VEHICLE_WEAR),
    () => people.group,
    () => createWires(road),
    ...(hasDecoration ? [buildDecoration] : []),
    () => createLitterBins(garbage.bins, getHeight),
    () => weatherGroup(boards, PATI_WEAR),
    () => weatherGroup(createGarbageHeaps(garbage.heaps, getHeight), VEHICLE_WEAR),
    () => createSignPosts(streetSigns),
    () => createBreakerSigns(map),
    () =>
      createSigns([
        ...shops.signs,
        ...createCampusSigns(map),
        ...streetSigns,
        ...busStopSigns
      ])
  ]);
  await patientPause();
  enableShadows(street);
  enableShadows(surfaces, { cast: false });
  const roadWear = createRoadWear(road, lanes, potholes, speedBreakers);
  // Stains in the shade of a tree would glow without this.
  roadWear.add(createTyreMarks(map));
  enableShadows(roadWear, { cast: false });
  street.add(surfaces, roadWear);
  await patientPause();
  if (network.routes.length > 0) street.add(await createRoutesView(map));
  await patientPause();
  placeShopLight([
    ...findGroundLights(street),
    ...famousShops
      .filter(({ hasOwnBuilding }) => hasOwnBuilding)
      .map((shop) => getFamousLight(shop, models.landmarks[shop.name]))
  ]);
  await patientPause();
  const moving = [parked, people.group, decoration?.group];
  street.add(
    await gatherStillThings(street.children.filter((group) => !moving.includes(group)))
  );
  if (scans) {
    applyScans(street, scans);
    applySplats(surfaces, await createGroundMix(map, (await groundPictures).mix), scans);
  }
  standStill(street);
  return {
    group: street,
    update(viewer, dt, vehicles = []) {
      people.update(viewer, dt, vehicles);
      if (decoration?.group.visible) decoration.update(viewer, dt, vehicles);
      updateBreeze(dt);
    },
    hasBuiltDecoration: () => decoration !== null,
    // Builds what was left out without `hasDecoration`. It stays hidden, and is returned.
    async addDecoration() {
      const group = await buildDecoration();
      group.visible = false;
      street.add(standStill(group));
      return group;
    },
    showDecoration: (isOn) => (decoration.group.visible = isOn),
    honk(rickshaw) {
      people.honk(rickshaw);
    },
    hearBang: people.hearBang,
    lampHeads: lamps.heads,
    // By their number, as in `moveScooter`.
    parkedScooters,
    getPeopleNear: people.getPeopleNear,
    getPlacesNear: people.getPlacesNear,
    getPeopleOnRoad: people.getPeopleOnRoad,
    getPeopleInTraffic: people.getPeopleInTraffic,
    moveScooter: scooters.moveScooter,
    showMovedCars: cars.showMoved,
    showSignals: signals.show,
    setNightfall: lamps.setNightfall,
    // For the camera, which a trunk hides just as much as a wall.
    getClearDistance: createClearDistance([
      ...plans,
      ...layout.trees.map((tree) => ({
        outline: getSquare(tree, TREE_TRUNK_RADIUS * tree.scale)
      }))
    ])
  };
}
