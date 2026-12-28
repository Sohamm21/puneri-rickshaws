// What a player can drive, as { id, name }.
export const VEHICLES = [
  { id: 'auto', name: 'Auto' },
  { id: 'bike', name: 'Bike' }
];
export const DEFAULT_VEHICLE = 'auto';

// The id of a vehicle, or the default one for anything else.
export function cleanVehicle(id) {
  return VEHICLES.some((vehicle) => vehicle.id === id) ? id : DEFAULT_VEHICLE;
}
