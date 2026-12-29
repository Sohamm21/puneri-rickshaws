import { getHitChange, judgeHit } from '../bikeFall.js';
import { ACCIDENT, BIKE, RICKSHAW, TRAFFIC } from '../config.js';
import { clamp } from '../math.js';

const dot = (first, second) => first.x * second.x + first.z * second.z;
const scale = ({ x, z }, amount) => ({ x: x * amount, z: z * amount });

// Directions of the nose and the right-hand side of something that faces `yaw`.
export function getDirections(yaw) {
  return {
    forward: { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    right: { x: Math.cos(yaw), z: -Math.sin(yaw) }
  };
}

// The point of a box { x, z, yaw, halfWidth, halfLength } that is closest to `point`.
function getClosestPoint({ x, z, yaw, halfWidth, halfLength }, point) {
  const { forward, right } = getDirections(yaw);
  const apart = { x: point.x - x, z: point.z - z };
  const along = clamp(dot(apart, forward), -halfLength, halfLength);
  const across = clamp(dot(apart, right), -halfWidth, halfWidth);
  return {
    x: x + forward.x * along + right.x * across,
    z: z + forward.z * along + right.z * across
  };
}

// Roughly where two boxes touch.
export function getTouchPoint(first, second) {
  const onFirst = getClosestPoint(first, second);
  const onSecond = getClosestPoint(second, first);
  return { x: (onFirst.x + onSecond.x) / 2, z: (onFirst.z + onSecond.z) / 2 };
}

// How fast a box starts turning to the left, in radians a second, when its speed is changed by
// `push` at `point`. A hit beside its middle turns it, and one through the middle does not.
export function getTurn(box, push, point, { turnShare, hardestTurn }) {
  const arm = { x: point.x - box.x, z: point.z - box.z };
  const inertia = (box.halfWidth ** 2 + box.halfLength ** 2) / 3;
  const turn = ((arm.z * push.x - arm.x * push.z) / inertia) * turnShare;
  return clamp(turn, -hardestTurn, hardestTurn);
}

// Whether a two-wheeler stays on its wheels when a bike runs into it, or the other way round. It falls as
// easily as the bike of the player does, for its weight.
function staysUpright({ yaw }, mass, { closing, away, otherMass }) {
  const change = getHitChange({ closing, away: scale(away, -1), otherMass }, mass);
  return judgeHit(change, yaw).result !== 'fall';
}

// Decides whether a rickshaw and a vehicle that touch have had an accident. Both are boxes
// { x, z, yaw, halfWidth, halfLength } with their `velocity` { x, z } just before, and the vehicle
// also has its `kind`. It can have a `mass` and a `rebound` that differ from others of its kind, as
// a parked car does, and the rickshaw a `mass` and `maxKnock`, as a bike does, which
// also says `isTwoWheeler`: two of those shove each other from a lower speed on. `away` is the direction in which the rickshaw is pushed out of the vehicle.
//
// Only the speed at which they come together counts, so brushing past at full speed is no
// accident. Returns null for a light touch, or else:
//   hardness           from just above 0 to 1
//   closing            how fast they come together, in metres a second
//   isRickshawAtFault  whether the rickshaw drove into the vehicle, and not the other way round
//   rickshaw, vehicle  { push, turn } for each: the change of its velocity, and how fast it
//                      starts turning to the left, in radians a second. The vehicle also has its
//                      new `velocity` { x, z }, and `isUpright` if it is a two-wheeler that a bike
//                      only shoves
export function judgeImpact(rickshaw, vehicle, away) {
  const rickshawSpeed = dot(rickshaw.velocity, away);
  const vehicleSpeed = dot(vehicle.velocity, away);
  const closing = vehicleSpeed - rickshawSpeed;
  const isMeeting = rickshaw.isTwoWheeler && !!TRAFFIC.kinds[vehicle.kind].isTwoWheeler;
  const least = isMeeting
    ? BIKE.meeting.leastClosing
    : ACCIDENT.leastClosing[vehicle.kind];
  if (closing < least) return null;

  // The heavier one keeps more of its speed.
  const { mass = TRAFFIC.kinds[vehicle.kind].mass, rebound = ACCIDENT.rebound } = vehicle;
  const { mass: ownMass = RICKSHAW.mass } = rickshaw;
  const { maxKnock = RICKSHAW.maxKnock } = isMeeting ? BIKE.meeting : rickshaw;
  const exchanged = (closing * (1 + rebound)) / (mass + ownMass);
  const thrownAt = Math.min(rickshawSpeed + exchanged * mass, maxKnock);
  const rickshawAfter = Math.max(rickshawSpeed, thrownAt);
  // The rickshaw may not be thrown away, so whatever hits it has to give up the rest.
  const vehicleAfter = Math.min(vehicleSpeed - exchanged * ownMass, rickshawAfter);
  const rickshawPush = scale(away, rickshawAfter - rickshawSpeed);
  const vehiclePush = scale(away, vehicleAfter - vehicleSpeed);
  const point = getTouchPoint(rickshaw, vehicle);
  return {
    hardness: clamp(closing / ACCIDENT.hardestClosing, 0, 1),
    closing,
    isRickshawAtFault: -rickshawSpeed > vehicleSpeed,
    rickshaw: {
      push: rickshawPush,
      turn: getTurn(rickshaw, rickshawPush, point, ACCIDENT.rickshaw)
    },
    vehicle: {
      push: vehiclePush,
      velocity: {
        x: vehicle.velocity.x + vehiclePush.x,
        z: vehicle.velocity.z + vehiclePush.z
      },
      turn: getTurn(vehicle, vehiclePush, point, ACCIDENT.vehicle),
      isUpright:
        isMeeting && staysUpright(vehicle, mass, { closing, away, otherMass: ownMass })
    }
  };
}
