import { BIKE } from '../../shared/config.js';
import { startFall, isSliding, updateFall } from '../../shared/people/fallenPerson.js';
import { fromPlace } from './remount.js';

const { sliding: SLIDING, remount: REMOUNT, thrown: THROWN } = BIKE.fall;
// Seconds of a fall between two looks at it, and the longest one that is looked at: then the rider gets up.
const STEP = 1 / 60;
const LONGEST = REMOUNT.lie.most;
// How often the speed is halved in on.
const TRIES = 9;

// How many metres somebody slides who is thrown at `speed`. `how` are the other numbers of startFall.
function measureSlide(speed, how) {
  const fall = startFall({ ...how, velocity: { x: 0, z: -speed } });
  let metres = 0;
  for (let time = 0; time < LONGEST && isSliding(fall); time += STEP)
    metres -= updateFall(fall, STEP).z;
  return metres;
}

// The speed that makes somebody slide so many metres, up to `fastest`.
function findSpeed(metres, fastest, how) {
  let [slow, fast] = [THROWN.gentlest, fastest];
  if (measureSlide(slow, how) >= metres) return slow;
  for (let i = 0; i < TRIES; i++) {
    const speed = (slow + fast) / 2;
    if (measureSlide(speed, how) < metres) slow = speed;
    else fast = speed;
  }
  return fast;
}

// Lets somebody land near enough to their bike to walk back to it. `person` { x, z } comes off at `velocity`, and the
// bike at `place` { x, z, yaw } slides on at `bikeVelocity` and lies on its `side`. `back` is how far behind the place
// to pick it up they should be, `reach` how far from there they may lie, and `how` the other numbers of startFall.
// Returns the velocity { x, z } to throw them at.
export function aimThrow(
  { person, velocity, place, bikeVelocity, side, back, reach },
  how
) {
  const bikeSpeed = Math.hypot(bikeVelocity.x, bikeVelocity.z);
  const slide = bikeSpeed / (2 * SLIDING.slowing);
  const rest = {
    x: place.x + bikeVelocity.x * slide,
    z: place.z + bikeVelocity.z * slide,
    yaw: place.yaw
  };
  const middle = fromPlace(rest, {
    right: side * REMOUNT.aside.lying,
    back: REMOUNT.behind + back
  });
  const speed = Math.hypot(velocity.x, velocity.z);
  const metres = measureSlide(speed, how);
  const end = {
    x: person.x + (velocity.x / speed) * metres,
    z: person.z + (velocity.z / speed) * metres
  };
  const away = Math.hypot(end.x - middle.x, end.z - middle.z);
  if (away <= reach) return velocity;
  const way = {
    x: middle.x + ((end.x - middle.x) * reach) / away - person.x,
    z: middle.z + ((end.z - middle.z) * reach) / away - person.z
  };
  const length = Math.hypot(way.x, way.z) || 1;
  // Somebody who has to keep up with a bike that is hit from behind may be as fast as that.
  const wanted = findSpeed(length, Math.max(THROWN.fastest, bikeSpeed), how);
  return { x: (way.x / length) * wanted, z: (way.z / length) * wanted };
}
