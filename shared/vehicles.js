import { BIKE, MOVES, RICKSHAW } from './config.js';

// What a player can drive, as { id, name }.
export const VEHICLES = [
  { id: 'auto', name: 'Auto' },
  { id: 'bike', name: 'Bike' }
];
export const DEFAULT_VEHICLE = 'auto';
const NUMBERS = { auto: RICKSHAW, bike: BIKE };

// The id of a vehicle, or the default one for anything else.
export function cleanVehicle(id) {
  return VEHICLES.some((vehicle) => vehicle.id === id) ? id : DEFAULT_VEHICLE;
}

// The size, speed and weight of a vehicle, as in config.js.
export function getVehicleNumbers(id) {
  return NUMBERS[cleanVehicle(id)];
}

// The fastest that a player with this vehicle is believed to go, in metres a second.
export function getBelievedSpeed(id) {
  return getVehicleNumbers(id).maxSpeed * MOVES.speedSlack;
}

// The one that can go fastest, for whoever does not know what somebody drives.
export const FASTEST_VEHICLE = VEHICLES.map(({ id }) => id).reduce((fastest, id) =>
  getBelievedSpeed(id) > getBelievedSpeed(fastest) ? id : fastest
);
