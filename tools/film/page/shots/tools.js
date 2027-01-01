import { easeBetween, lerp } from '../../../../shared/math.js';
import { createCurve } from '../track.js';

// A smooth way through `keys` [time, ...numbers]. Returns a function that gives the numbers at a time.
export function createWay(keys) {
  const times = keys.map(([time]) => time);
  const curves = keys[0].slice(1).map((_, i) =>
    createCurve(
      times,
      keys.map((key) => key[i + 1])
    )
  );
  return (time) => curves.map((read) => read(time));
}

// The place `share` of the way from one { x, y, z } to another.
export const mixPlaces = (from, to, share) => ({
  x: lerp(from.x, to.x, share),
  y: lerp(from.y, to.y, share),
  z: lerp(from.z, to.z, share)
});

// Slow motion: normal speed, softly down to `slow` between the seconds `from` and `to` of the film, and back.
export const slowDown =
  ({ from, to, slow, soft = 0.25, back = 0.45 }) =>
  (filmTime) =>
    lerp(1, slow, easeBetween(from, from + soft, filmTime)) +
    (1 - slow) * easeBetween(to, to + back, filmTime);

// Points at the sun, `height` degrees above the horizon and `west` degrees to the left of the street.
export function pointAtSun(height, west) {
  const [up, left] = [height, west].map((angle) => (angle * Math.PI) / 180);
  return {
    x: -Math.sin(left) * Math.cos(up),
    y: Math.sin(up),
    z: -Math.cos(left) * Math.cos(up)
  };
}

// Which vehicles of the traffic may stay: those that begin where `isWelcome` says of their place { along, offset } on the
// main road. The others would drive through the scene.
export function chooseTraffic({ stage, map }, isWelcome) {
  let welcome = null;
  return (vehicle) => {
    welcome ??= new Set(
      stage.traffic.vehicles.filter((other) => {
        if (other.isAway) return false;
        const { x, z } = stage.traffic.getPlacement(other);
        const { distance, offset } = map.road.nearest(x, z);
        return isWelcome({ along: distance, offset, kind: other.kind });
      })
    );
    return welcome.has(vehicle);
  };
}
