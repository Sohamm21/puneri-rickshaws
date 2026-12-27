import * as THREE from 'three';
import { getCrossfall } from '../../../shared/map/roadSurface.js';
import { clamp } from '../../../shared/math.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { createCar, createDistantCar } from '../street/carModel.js';
import { createScooter } from '../street/scooterModel.js';
import { createVariants, pickVariant } from '../street/variants.js';
import { enableShadows } from '../sun.js';
import { createBus } from './busModel.js';
import { createBusPaint } from './busPaint.js';
import { createDrivingLights } from './drivingLights.js';
import { createIndicatorLights } from './indicatorLights.js';
import { createRiders } from './riderModel.js';
import { makeWheelsRoll } from './rollingWheels.js';
import { createTempo } from './tempoModel.js';
import { createVehicleBounce } from './vehicleBounce.js';

const GRAVITY = 9.8;
const MAX_LEAN = 0.25;
// Metres a second that wheels seem to turn at, at most. Any faster and the spokes flicker,
// because they pass each other between two pictures.
const FASTEST_WHEELS = 4;

const DENIM = 0x2f3e59;
const CHARCOAL = 0x2b2b2e;
const KHAKI = 0x7d6c52;
const SCOOTERS = [
  {
    colour: 0xd9d8d2,
    riders: [{ shirt: 0x35618a, trousers: CHARCOAL, wearing: 'helmet', cloth: 0x1f2226 }]
  },
  {
    colour: 0x7a1a1f,
    riders: [
      {
        shirt: 0xc77f8c,
        trousers: DENIM,
        isWoman: true,
        wearing: 'scarf',
        cloth: 0x4a6f8f
      }
    ]
  },
  {
    colour: 0x1d1f23,
    riders: [
      { shirt: 0xd8d3c6, trousers: KHAKI, wearing: 'nothing' },
      { shirt: 0xb5483f, trousers: DENIM, wearing: 'nothing' }
    ]
  },
  {
    colour: 0x2f6470,
    riders: [{ shirt: 0x6f8248, trousers: DENIM, wearing: 'nothing' }]
  },
  {
    colour: 0x7f8488,
    riders: [
      { shirt: 0x3f7d6d, trousers: CHARCOAL, wearing: 'helmet', cloth: 0x8a1f22 },
      {
        shirt: 0x7a4a76,
        trousers: CHARCOAL,
        isWoman: true,
        wearing: 'scarf',
        cloth: 0x8a2f4f
      }
    ]
  },
  {
    colour: 0x1f3a66,
    riders: [
      {
        shirt: 0xe0ddd2,
        trousers: DENIM,
        isWoman: true,
        wearing: 'scarf',
        cloth: 0xa83a6a
      }
    ]
  }
];
const CARS = [
  { shape: 'hatchback', colour: 0xdddcd6, steering: 0 },
  { shape: 'suv', colour: 0x8e9397, steering: 0 },
  { shape: 'sedan', colour: 0x2b2f34, steering: 0 },
  { shape: 'hatchback', colour: 0x74191c, steering: 0 },
  { shape: 'taxi', colour: 0xe6e6e1, steering: 0 }
];
const TEMPOS = [
  { colour: 0xd8d5c8, seed: 4 },
  { colour: 0xc08a1e, seed: 9 }
];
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
  scooter: {
    looks: SCOOTERS,
    create: (look) => [
      { model: createRiddenScooter(look, 'near'), upTo: 24 },
      { model: createRiddenScooter(look, 'middle') }
    ]
  },
  car: {
    looks: CARS,
    create: (look) => [
      { model: createCar(look), upTo: 60 },
      { model: createDistantCar(look) }
    ]
  },
  tempo: {
    looks: TEMPOS,
    create: (look) => [
      { model: createTempo(look), upTo: 45 },
      { model: createTempo(look, false) }
    ]
  },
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

// Scooter with its riders merged into the same meshes.
function createRiddenScooter({ colour, riders }, detail) {
  return createScooter(
    { colour, steering: 0, riders: createRiders(riders, detail === 'near') },
    detail
  );
}

// Whether a woman can be seen riding a vehicle. Nobody shows inside the closed ones.
export function carriesWoman({ kind, look }) {
  if (kind !== 'scooter') return false;
  return pickVariant(SCOOTERS, look).riders.some(({ isWoman }) => isWoman);
}

// Balances a two-wheeler in a turn, leaning into it.
function getLean({ cornering }) {
  return clamp(-Math.atan(cornering / GRAVITY), -MAX_LEAN, MAX_LEAN);
}

// Draws the moving vehicles on a road whose height comes from `surfaceHeightAt`, with holes
// as deep as `getHoleDepth` says. `update` shows them part of the way between two physics steps.
export function createTrafficView(traffic, surfaceHeightAt, getHoleDepth = () => 0) {
  const group = new THREE.Group();
  const fleets = Object.entries(LEVELS).flatMap(([kind, { looks, create }]) => {
    const vehicles = traffic.vehicles
      .filter((vehicle) => vehicle.kind === kind)
      .map((vehicle) => ({ vehicle, variant: vehicle.look }));
    return createVariants(looks, vehicles, (look, members) => {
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
      const bounces = members.map(() => createVehicleBounce(getHoleDepth));
      return { instances, members, wheels, indicators, lights, bounces };
    });
  });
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

  function update(progress, frameTime) {
    const signalling = [];
    const driving = [];
    for (const { instances, members, wheels, indicators, lights, bounces } of fleets) {
      members.forEach(({ vehicle }, i) => {
        const placement = traffic.getPlacement(vehicle, progress);
        // A two-wheeler stands upright on a sloping road.
        const roll =
          vehicle.kind === 'scooter'
            ? getLean(placement)
            : getCrossfall(surfaceHeightAt, placement, vehicle.halfWidth);
        const bounce = bounces[i](placement, vehicle, frameTime);
        const place = {
          ...placement,
          y: surfaceHeightAt(placement.x, placement.z) + bounce.height,
          pitch: bounce.pitch,
          roll: roll + bounce.roll
        };
        const side = vehicle.horn?.signal ?? 0;
        if (!vehicle.isAway) driving.push({ place, lights });
        if (side !== 0 && !vehicle.isAway) {
          signalling.push({ vehicle, place, lamps: indicators, side });
        }
        instances.moveCopy(i, {
          ...place,
          travelled: rollWheels(wheels[i], place.travelled, frameTime),
          isHidden: vehicle.isAway
        });
      });
    }
    indicatorLights.update(signalling, frameTime);
    drivingLights.update(driving);
  }

  update(1, 0);
  return { group, update, setNightfall: drivingLights.setNightfall };
}
