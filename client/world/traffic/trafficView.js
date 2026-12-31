import * as THREE from 'three';
import { QUALITY, TRAFFIC } from '../../../shared/config.js';
import { createBrakeLight } from '../../../shared/traffic/brakeLight.js';
import { getSignal } from '../../../shared/traffic/givingWay.js';
import { clamp } from '../../../shared/math.js';
import { patientPause } from '../../patientPause.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { DRIVING_CAR_LOOKS } from '../street/carLooks.js';
import { createCarLevels } from '../street/carModel.js';
import { createVariants } from '../street/variants.js';
import { standStill } from '../standStill.js';
import { enableShadows } from '../sun.js';
import { createBus } from './busModel.js';
import { createBusPaint } from './busPaint.js';
import { createDrivingLights } from './drivingLights.js';
import { createIndicatorLights } from './indicatorLights.js';
import { makeWheelsRoll } from './rollingWheels.js';
import { TEMPO_LOOKS } from './tempoLooks.js';
import { createTempoLevels } from './tempoModel.js';
import { BIKE_TAXIS, DELIVERIES, SCOOTERS } from './twoWheelerLooks.js';
import { createRiddenTwoWheeler } from './twoWheelerModel.js';
import { createVehicleBounce } from './vehicleBounce.js';

const GRAVITY = 9.8;
const MAX_LEAN = 0.25;
// Metres a second that wheels seem to turn at, at most. Any faster and the spokes flicker,
// because they pass each other between two pictures.
const FASTEST_WHEELS = 4;

const BUSES = [
  { route: '98', name: 'SHIVAJINAGAR', marathi: 'शिवाजीनगर' },
  { route: '42', name: 'NIGDI', marathi: 'निगडी' }
];

let busPaint = null;

// One picture is enough for all buses. It is drawn the first time a bus needs it.
function getBusPaint() {
  busPaint ??= createBusPaint();
  return busPaint;
}

// A model for each distance, in the order of createDetailedInstances.
const LEVELS = {
  scooter: { looks: SCOOTERS, create: createTwoWheelerLevels },
  delivery: { looks: DELIVERIES, create: createTwoWheelerLevels },
  bikeTaxi: { looks: BIKE_TAXIS, create: createTwoWheelerLevels },
  car: { looks: DRIVING_CAR_LOOKS, create: createCarLevels },
  tempo: { looks: TEMPO_LOOKS, create: createTempoLevels },
  bus: {
    looks: BUSES,
    create: (look) => {
      const painted = { ...look, paint: getBusPaint() };
      return [
        { model: createBus(painted), upTo: 60 },
        { model: createBus(painted, false) }
      ];
    }
  }
};

// A two-wheeler with its riders, close by and further away.
function createTwoWheelerLevels(look) {
  return [
    { model: createRiddenTwoWheeler(look, 'near'), upTo: 24 },
    { model: createRiddenTwoWheeler(look, 'middle') }
  ];
}

// Balances a two-wheeler in a turn, leaning into it. Positive is to its left.
export function getLean({ cornering }) {
  return clamp(-Math.atan(cornering / GRAVITY), -MAX_LEAN, MAX_LEAN);
}

// Draws the moving vehicles on a road whose height comes from `surfaceHeightAt`, with holes
// as deep as `getHoleDepth` says, below 0 where a speed breaker stands up. `update` shows them part of the way between two physics steps.
// Builds one look at a time with a pause after each.
export async function createTrafficView(
  traffic,
  surfaceHeightAt,
  getHoleDepth = () => 0
) {
  // Metres from the player to where nothing is drawn any more.
  let reach = QUALITY.options.view.far.trafficDistance;
  const group = new THREE.Group();
  // The ground with its potholes, so that the springs also carry a body over the edge of the tar.
  const getGroundDepth = (x, z) => getHoleDepth(x, z) - surfaceHeightAt(x, z);
  const plans = Object.entries(LEVELS).flatMap(([kind, { looks, create }]) => {
    const vehicles = traffic.vehicles
      .filter((vehicle) => vehicle.kind === kind)
      .map((vehicle) => ({ vehicle, variant: vehicle.look }));
    return createVariants(looks, vehicles, (look, members) => ({
      look,
      members,
      create
    }));
  });
  const fleets = [];
  for (const { look, members, create } of plans) {
    const levels = create(look);
    for (const { model } of levels) makeWheelsRoll(model);
    const places = members.map(({ vehicle }) => traffic.getPlacement(vehicle));
    const instances = createDetailedInstances(levels, places, {
      isMoving: true,
      reach: members[0]?.vehicle.halfLength + 2
    });
    group.add(instances);
    const wheels = places.map(({ travelled }) => ({ travelled, turned: 0 }));
    const { indicators, lights } = levels[0].model.userData;
    const bounces = members.map(() => createVehicleBounce(getGroundDepth));
    const brakeLights = members.map(createBrakeLight);
    fleets.push({ instances, members, wheels, indicators, lights, bounces, brakeLights });
    await patientPause();
  }
  enableShadows(group);
  const indicatorLights = createIndicatorLights(traffic.vehicles.length);
  const drivingLights = createDrivingLights(traffic.vehicles.length);
  group.add(indicatorLights.points, drivingLights.group);

  // How far the wheels of a vehicle have visibly rolled.
  function rollWheels(wheel, travelled, frameTime) {
    const moved = Math.max(0, travelled - wheel.travelled);
    wheel.travelled = travelled;
    wheel.turned += Math.min(moved, FASTEST_WHEELS * frameTime);
    return wheel.turned;
  }

  // Those further from `viewer` than anybody can see through the haze are left out.
  function update(progress, frameTime, viewer = null) {
    const signalling = [];
    const driving = [];
    for (const fleet of fleets) {
      const { instances, members, wheels, indicators, lights, bounces } = fleet;
      members.forEach(({ vehicle }, i) => {
        const placement = traffic.getPlacement(vehicle, progress);
        const distance =
          viewer === null
            ? 0
            : Math.hypot(placement.x - viewer.x, placement.z - viewer.z);
        if (vehicle.isAway || distance > reach) {
          instances.moveCopy(i, { ...placement, y: 0, isHidden: true });
          return;
        }
        // A two-wheeler stands upright on a sloping road, and leans into a bend.
        const lean = TRAFFIC.kinds[vehicle.kind].isTwoWheeler ? getLean(placement) : 0;
        const bounce = bounces[i](placement, vehicle, frameTime);
        const place = {
          ...placement,
          y: bounce.height,
          pitch: bounce.pitch,
          roll: lean + bounce.roll
        };
        const side = getSignal(vehicle);
        driving.push({
          place,
          lights,
          look: vehicle.look,
          isBraking: fleet.brakeLights[i](vehicle.speed, frameTime),
          distance
        });
        // After an accident it has no side, and all of them blink.
        if (side !== 0 || vehicle.crash) {
          signalling.push({
            vehicle,
            place,
            lamps: indicators,
            side: vehicle.crash ? 0 : side
          });
        }
        instances.moveCopy(i, {
          ...place,
          travelled: rollWheels(wheels[i], place.travelled, frameTime),
          isHidden: false
        });
      });
    }
    indicatorLights.update(signalling, frameTime);
    drivingLights.update(driving);
  }

  update(1, 0);
  // Only the copies move.
  standStill(group);
  return {
    group,
    update,
    setNightfall: drivingLights.setNightfall,
    // Changes how far the haze lets anybody see.
    setQuality: ({ trafficDistance }) => (reach = trafficDistance)
  };
}
