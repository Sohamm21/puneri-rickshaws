import { BUS_SHELTER, PEOPLE, STREET } from '../../../shared/config.js';
import { createLook } from '../../../shared/people/personLook.js';
import { createRandom } from '../../../shared/random.js';
import { SCOOTER_FOOTPRINT } from '../../../shared/street/scooterParking.js';
import { placeBusStopPeople } from '../../../shared/street/busStops.js';
import { placeStallPeople } from '../../../shared/street/stallPeople.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { HOLDS } from './walkCycle.js';

const { groups: GROUPS } = PEOPLE;
const SEED = 616;
const TAU = Math.PI * 2;
// How far somebody lifts their hands, as `pose` of walkCycle.js has it.
const LAP = 0.8;

// Each kind of group: its members, `along` the road and `out` away from it from the middle of the group,
// how far it reaches along the road, and what they do, which is one of HABITS.
const KINDS = [
  {
    reach: 0.8,
    members: [
      { along: -0.5, out: -0.1, does: 'chai' },
      { along: 0.5, out: -0.1, does: 'chai' },
      { along: 0.05, out: 0.6, does: 'talk' }
    ]
  },
  { reach: 0.3, members: [{ along: 0, out: 0.1, does: 'phone' }] },
  {
    reach: 0.7,
    members: [
      { along: -0.42, out: 0, does: 'talk' },
      { along: 0.42, out: 0.1, does: 'listen' }
    ]
  },
  {
    reach: 1.1,
    scooter: { along: 0.35, out: 0.55 },
    members: [
      { along: 0, out: 0.3, does: 'perch' },
      { along: -0.75, out: -0.05, does: 'talk' }
    ]
  },
  {
    reach: 0.8,
    members: [
      { along: -0.45, out: 0, does: 'chai' },
      { along: 0.45, out: 0, does: 'talk' }
    ]
  }
];

// A smooth bump from 0 to 1 and back for a `share` of every `period` seconds.
function getBump(time, period, share) {
  const part = (time / period) % 1;
  return part < share ? Math.sin((part / share) * Math.PI) ** 2 : 0;
}

// Slowly looks from one side to the other, in radians.
const lookAbout = (time, most) => most * Math.sin(time * 0.5) * Math.sin(time * 0.23 + 1);

// What everybody does with their hands and head at a time in seconds, as [right, left, head turn].
const HABITS = {
  chai: (time) => [1 + getBump(time, 7, 0.35), 0, lookAbout(time, 0.4)],
  talk: (time) => [
    0.9 * getBump(time, 5, 0.6) * (0.8 + 0.2 * Math.sin(time * 4)),
    0.6 * getBump(time + 2, 8, 0.4),
    lookAbout(time, 0.35)
  ],
  listen: (time) => [0, 0, lookAbout(time, 0.3)],
  phone: () => [0, 0, 0],
  perch: (time) => [LAP + 0.3 * getBump(time, 6, 0.4), LAP, lookAbout(time, 0.5)],
  sell: (time) => [getBump(time, 9, 0.5) * 1.1, 0, lookAbout(time, 0.6)],
  // The hands of a paan seller are always busy above his counter.
  paan: (time) => [
    1.05 + 0.25 * getBump(time, 3, 0.7),
    1.05 + 0.15 * getBump(time + 1, 4, 0.5),
    lookAbout(time, 0.3)
  ],
  sit: (time) => [LAP + 0.5 * getBump(time, 8, 0.4), LAP, lookAbout(time, 0.6)],
  browse: (time) => {
    const lifted = 1 + 0.55 * getBump(time, 8, 0.6);
    return [lifted, lifted, 0.3 * Math.sin(time * 0.6)];
  }
};
const HOLDING = { chai: HOLDS.chai, phone: HOLDS.phone, browse: HOLDS.goods };

// Somebody who stays at `place` { x, z, yaw }. `drop` is how many metres lower than standing they sit,
// and `lift` how far above the footpath.
function createBystander(
  { x, z, yaw },
  { side, distance, does, drop = 0, lift = 0 },
  random
) {
  return {
    ...createLook(random),
    side,
    distance,
    does,
    isSitting: drop > 0,
    holds: HOLDING[does] ?? HOLDS.nothing,
    isOnPhone: does === 'phone',
    stride: 0,
    pace: 0,
    run: 0,
    clock: random() * 60,
    pose: [drop, 0, 0, 0],
    place: { x, y: STREET.footpathHeight + lift, z, yaw }
  };
}

// Where a group can stand on the paths of pedestrians.js, behind those who walk there. `getClearOffset(side,
// distance)` says how far out from the road it is clear.
function placeGroups({ road }, paths, getClearOffset, random) {
  const people = [];
  const scooters = [];
  let next = 0;
  for (const { side, from, to } of paths) {
    let distance = from + 2 + random() * GROUPS.spacing * 0.6;
    while (distance < to - 1.5) {
      const kind = KINDS[next % KINDS.length];
      const { members, reach, scooter } = kind;
      const deepest = Math.max(
        ...members.map(({ out }) => out),
        scooter ? scooter.out + SCOOTER_FOOTPRINT.halfWidth : 0
      );
      const needed = GROUPS.offset + deepest + GROUPS.wallRoom;
      const isClear = [-reach, 0, reach].every(
        (along) =>
          distance + along > from &&
          distance + along < to &&
          getClearOffset(side, distance + along) > needed
      );
      if (!isClear) {
        distance += 1;
        continue;
      }
      next++;
      const placeAt = ({ along, out }) =>
        road.at(distance + along, signedOffset(side, GROUPS.offset + out));
      const middle = placeAt({ along: 0, out: 0.15 });
      for (const member of members) {
        const place = placeAt(member);
        const toRoad = place.yaw + (side === 'east' ? Math.PI / 2 : -Math.PI / 2);
        const isFacingRoad = member.does === 'phone' || member.does === 'perch';
        const yaw = isFacingRoad
          ? toRoad
          : Math.atan2(place.x - middle.x, place.z - middle.z);
        const drop = member.does === 'perch' ? GROUPS.perchDrop : 0;
        const about = {
          side,
          distance: distance + member.along,
          does: member.does,
          drop
        };
        people.push(createBystander({ ...place, yaw }, about, random));
      }
      if (scooter) {
        // Upright on its main stand.
        const look = { variant: random(), lean: 1 };
        scooters.push({ ...placeAt(scooter), y: STREET.footpathHeight, side, ...look });
      }
      distance += GROUPS.spacing * (0.6 + random() * 0.8);
    }
  }
  return { people, scooters };
}

// Everybody who stays in one place on the main road: those at the stalls and bus stops, and small groups on the
// footpath. `scooters` are the ones that somebody sits on, which are not among those of the map because
// nobody can drive there. `getPlacement` and `update(viewer, dt)` are as in pedestrians.js.
export function createBystanders(map, paths, getClearOffset) {
  const random = createRandom(SEED);
  const groups = placeGroups(map, paths, getClearOffset, random);
  const atStalls = placeStallPeople(map).map((spot) => {
    const { role, side, distance, isSitting, lift, isAtPaan } = spot;
    const sells = isAtPaan ? 'paan' : isSitting ? 'sit' : 'sell';
    const buys = isAtPaan ? 'talk' : 'browse';
    const does = role === 'customer' ? buys : sells;
    const drop = isSitting ? PEOPLE.stalls.stoolDrop : 0;
    const person = createBystander(spot, { side, distance, does, drop, lift }, random);
    return { ...person, isAtWork: does === 'paan' };
  });
  const atBusStops = placeBusStopPeople(map).map((spot) => {
    const { side, distance, does, isSitting } = spot;
    const drop = isSitting ? BUS_SHELTER.benchDrop : 0;
    const person = createBystander(spot, { side, distance, does, drop }, random);
    return { ...person, isAtBusStop: true };
  });
  const bystanders = [...groups.people, ...atStalls, ...atBusStops];

  // Moves the hands and heads of those who are near enough for it to be seen.
  function update(viewer, dt) {
    for (const person of bystanders) {
      const { x, z } = person.place;
      if (Math.hypot(x - viewer.x, z - viewer.z) > GROUPS.movingReach) continue;
      person.clock += dt;
      const [right, left, head] = HABITS[person.does](person.clock);
      const { pose } = person;
      pose[1] = right;
      pose[2] = left;
      pose[3] = head;
      // A little weight goes from one leg to the other.
      if (!person.isSitting) person.stride = 0.5 * Math.sin((person.clock * TAU) / 9);
    }
  }

  return {
    bystanders,
    scooters: groups.scooters,
    update,
    getPlacement: ({ place }) => place
  };
}
