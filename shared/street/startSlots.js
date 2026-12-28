import { RICKSHAW, START_GRID } from '../config.js';
import { CAR_FOOTPRINT } from './carParking.js';
import { areTouching } from './footprint.js';
import { SCOOTER_FOOTPRINT } from './scooterParking.js';

// Places { x, z, yaw } where `count` rickshaws can start next to each other, in rows from the start
// of the map onwards. It leaves out places where something is parked or where people cross.
export function findStartSlots({ road, layout, crossings }, count) {
  const { rowGap, mostRows, offsets, parkedRoom, crossingRoom } = START_GRID;
  const parked = [
    ...layout.parkedScooters.map((scooter) => ({ ...scooter, ...SCOOTER_FOOTPRINT })),
    ...layout.parkedCars.map((car) => ({ ...car, ...CAR_FOOTPRINT }))
  ];
  const slots = [];
  for (let row = 0; row < mostRows && slots.length < count; row++) {
    const distance = road.spawn + row * rowGap;
    if (crossings.some((crossing) => Math.abs(crossing - distance) < crossingRoom)) {
      continue;
    }
    for (const offset of offsets) {
      const slot = road.at(distance, offset);
      const ground = {
        ...slot,
        halfWidth: RICKSHAW.halfWidth + parkedRoom,
        halfLength: RICKSHAW.halfLength + parkedRoom
      };
      if (!parked.some((thing) => areTouching(ground, thing))) slots.push(slot);
    }
  }
  if (slots.length < count) throw new Error(`No room for ${count} rickshaws to start`);
  return slots.slice(0, count);
}
