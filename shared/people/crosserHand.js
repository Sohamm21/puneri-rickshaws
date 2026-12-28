import { PEOPLE, RICKSHAW } from '../config.js';
import { clamp } from '../math.js';

const { waitOffset: ROAD_EDGE, hand: HAND } = PEOPLE.crossing;

// The hand of someone who is not crossing yet. `showsHand` is whether they are one of those who
// stop the traffic with it, told by their look so that it never changes. `hand` is how far an arm is stretched out
// towards the traffic: 1 for the right arm, -1 for the left one, 0 for neither. `side` is the arm
// they chose, and `keepLeft` for how many seconds they still stick to it.
export function createHand({ isOnPhone, pattern }) {
  const showsHand = !isOnPhone && pattern < HAND.share;
  return { showsHand, hand: 0, handChoice: { side: 0, keepLeft: 0 } };
}

// A player's rickshaw as one of the vehicles of shared/traffic, or null when it is not driving
// along the road. `rickshaw` is as in crosserRickshaws.js.
export function asVehicle(road, { x, z, forward, travel, speed }) {
  const { distance, offset } = road.nearest(x, z);
  if (Math.abs(offset) > ROAD_EDGE) return null;
  const { yaw } = road.at(distance, offset);
  const along = -(forward.x * Math.sin(yaw) + forward.z * Math.cos(yaw)) * travel;
  return {
    distance,
    direction: along < 0 ? -1 : 1,
    speed: speed * Math.abs(along),
    halfLength: RICKSHAW.halfLength
  };
}

// The nearest vehicle that is on its way to where somebody crosses.
function findOncoming({ distance }, vehicles) {
  let nearest = null;
  let shortest = HAND.reach;
  for (const vehicle of vehicles) {
    if (vehicle.isAway || vehicle.speed < HAND.slowSpeed) continue;
    const gap = (distance - vehicle.distance) * vehicle.direction - vehicle.halfLength;
    if (gap < 0 || gap > shortest) continue;
    nearest = vehicle;
    shortest = gap;
  }
  return nearest;
}

// Whether somebody walks so close beside them that a stretched arm would go through that person.
function hasCompanion(crosser, towards, crossers) {
  return crossers.some((other) => {
    const beside = (other.distance - crosser.distance) * towards;
    return (
      other !== crosser &&
      beside > 0 &&
      beside < HAND.room &&
      Math.abs(other.offset - crosser.offset) < HAND.room / 2
    );
  });
}

// Whether they are walking or standing upright on the road, looking across it with a free hand.
function canShowHand({ showsHand, isWaiting, fall, hornLeft, run, turn, direction }) {
  const isFacingAcross = -Math.sin(turn) * direction > 0.6;
  return (
    showsHand && !isWaiting && !fall && hornLeft === 0 && run < 0.1 && isFacingAcross
  );
}

// The arm on the side that the nearest vehicle comes from: 1 is right, -1 left, 0 neither.
export function chooseArm(crosser, vehicles, crossers) {
  const vehicle = findOncoming(crosser, vehicles);
  if (!vehicle || hasCompanion(crosser, -vehicle.direction, crossers)) return 0;
  // Someone walking east has the vehicles that head north on their right.
  return vehicle.direction * crosser.direction;
}

// Lets a crosser choose an arm, and moves their arms on by one frame.
export function updateHand(crosser, vehicles, crossers, dt) {
  const { handChoice: choice } = crosser;
  if (canShowHand(crosser)) {
    const side = chooseArm(crosser, vehicles, crossers);
    choice.keepLeft = Math.max(0, choice.keepLeft - dt);
    if (side !== 0 && side === choice.side) choice.keepLeft = HAND.keepTime;
    else if (choice.keepLeft === 0 && side !== choice.side) {
      Object.assign(choice, { side, keepLeft: HAND.keepTime });
    }
  } else {
    Object.assign(choice, { side: 0, keepLeft: 0 });
  }
  moveHand(crosser, dt);
}

// Moves the arms of a crosser towards what they chose. One arm goes down before the other goes up.
export function moveHand(crosser, dt) {
  const { side } = crosser.handChoice;
  const most = dt / HAND.raiseTime;
  const isChanging = crosser.hand * side < 0;
  const wanted = isChanging ? 0 : side;
  crosser.hand += clamp(wanted - crosser.hand, -most, most);
}
