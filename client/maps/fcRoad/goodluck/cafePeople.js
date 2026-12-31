import * as THREE from 'three';
import { box } from '../../../geometry.js';
import {
  AT_COUNTER,
  CARRYING,
  CLERK,
  createRoomPerson,
  EATING,
  getChairPlace,
  GIRL,
  LEANING_BACK,
  STUDENT
} from '../../../world/street/litRooms/roomPeople.js';
import { STREET_COUNTERS, TABLES } from './cafeRoom.js';
import { FLOOR, getPlace } from './frontLine.js';

// Who sits at which table, on which of its chairs, in which shirt. Those near an opening are drawn with a face.
const GUESTS = [
  { table: 0, chair: 1, kind: CLERK, shirt: 0x7d8f9c, pose: EATING },
  { table: 0, chair: 2, kind: GIRL, shirt: 0x9a5a4a, pose: LEANING_BACK },
  { table: 1, chair: 3, kind: STUDENT, shirt: 0x5d6b58, pose: EATING },
  { table: 2, chair: 2, kind: STUDENT, shirt: 0xb8ab8c, pose: EATING },
  { table: 2, chair: 3, kind: CLERK, shirt: 0x55637a, pose: LEANING_BACK },
  { table: 4, chair: 1, kind: GIRL, shirt: 0x3f6a6a, pose: EATING },
  { table: 5, chair: 2, kind: CLERK, shirt: 0xc4b79c, pose: EATING },
  { table: 5, chair: 3, kind: STUDENT, shirt: 0x6a3f3a, pose: LEANING_BACK },
  { table: 6, chair: 0, kind: STUDENT, shirt: 0x4a5870, pose: EATING }
];
const [firstCounter, secondCounter] = STREET_COUNTERS.map((along) => {
  const { x, z, turn } = getPlace(along, -1.05);
  return { x, z, yaw: turn + Math.PI };
});
const STAFF = [
  { ...firstCounter, kind: CLERK, shirt: 0xc9c2b0, pose: AT_COUNTER, isNear: true },
  { ...secondCounter, kind: STUDENT, shirt: 0x8d2b2a, pose: AT_COUNTER },
  { x: 1.2, z: -5.2, yaw: Math.PI, kind: CLERK, shirt: 0xb9b29c, pose: AT_COUNTER },
  { x: -1.35, z: -2.5, yaw: 2.7, kind: STUDENT, shirt: 0x8d2b2a, pose: CARRYING }
];

// The waiter's tray with two cups, in front of somebody who faces -z.
function createTray() {
  return {
    tray: [box(0.44, 0.015, 0.3, 0, 1.15, -0.42)],
    china: [-0.09, 0.09].map((x) =>
      new THREE.CylinderGeometry(0.036, 0.026, 0.06, 8).translate(x, 1.19, -0.42)
    )
  };
}

// Guests at the tables, two men who sell over the counters, one at the till and a waiter.
export function createCafePeople() {
  const guests = GUESTS.map(({ table, chair, ...guest }) => ({
    ...guest,
    ...getChairPlace(TABLES[table], chair)
  }));
  const put = (geometry, { x, z, yaw }) => geometry.rotateY(yaw).translate(x, FLOOR, z);
  const waiter = STAFF.at(-1);
  const tray = Object.entries(createTray()).map(([name, shapes]) => [
    name,
    shapes.map((shape) => put(shape, waiter))
  ]);
  return {
    person: [...guests, ...STAFF].map((person) => createRoomPerson(person, FLOOR)),
    ...Object.fromEntries(tray)
  };
}
