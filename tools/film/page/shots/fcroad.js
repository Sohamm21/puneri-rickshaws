import { easeBetween, lerp } from '../../../../shared/math.js';
import { createTripPath } from '../../../../shared/traffic/tripPath.js';
import { createWheelEffects, hangDust } from '../effects/driving.js';
import { createTrack } from '../track.js';
import { OURS } from './cast.js';
import { driftLong } from './driftLong.js';
import { createWay } from './tools.js';

// The words over the picture: their size, weight, letter spacing and the middle of the line, in pixels of the film.
const LINES = [
  { text: 'FC ROAD', weight: 600, size: 230, spacing: 7, y: 470 },
  { text: 'PUNE', weight: 500, size: 104, spacing: 52, y: 614 },
  { text: 'एफ सी रोड, पुणे', weight: 600, size: 84, spacing: 0, y: 716 }
];
const CHALK = '#f6f1e4';
// When they come and go. Meanwhile the letters move apart by a few pixels.
const COMES = [0.95, 1.3];
const GOES = [2.65, 2.95];
const OPENS = 7;

// Writes the words in the middle, clear and calm, with a soft shadow only.
function paintWords(context, time) {
  const share = easeBetween(...COMES, time) * (1 - easeBetween(...GOES, time));
  if (share === 0) return;
  const open = 1 - (1 - easeBetween(COMES[0], COMES[1] + 0.9, time)) ** 2;
  context.save();
  Object.assign(context, {
    globalAlpha: share,
    fillStyle: CHALK,
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'rgba(10, 10, 18, 0.7)',
    shadowBlur: 26
  });
  for (const { text, weight, size, spacing, y } of LINES) {
    // Marathi letters hang on one line at the top, which spacing would tear.
    const gap = spacing && spacing - OPENS * (1 - open);
    context.font = `${weight} ${size}px Teko`;
    context.letterSpacing = `${gap}px`;
    // The space after the last letter would push the word to the left.
    context.fillText(text, 540 + gap / 2, y);
  }
  context.restore();
}

// The auto that the flight ends behind: how fast it is, and where it is at the cut.
const PACE = 20;
const CUT = 5.07;
const AUTO_AT = 371.5;
// The autos at the junction, where the trips of the traffic do not go, as [look, metres along the road, offset, speed].
const AT_JUNCTION = [
  ['classic', 117, -1.7, 7],
  ['royal', 129, 1.5, 6.5],
  ['classic', 143, -2, 7],
  ['classic', 176, -1.7, 7.5]
];
// And the others there, as below.
const OTHERS_THERE = [
  ['scooter', 111, 1.4],
  ['bikeTaxi', 122, 0.3],
  ['car', 134, -0.6],
  ['scooter', 137, 2.6],
  ['delivery', 149, 2.2],
  ['car', 151, 0],
  ['scooter', 163, -2.6],
  ['car', 168, 2.1],
  ['scooter', 184, 0.6]
];
// Who drives where as the film begins, as [kind, metres along the road, offset]. The middle is left free for the auto.
const DRIVING = [
  ['scooter', 110, 0.6],
  ['car', 116, -2.2],
  ['delivery', 121, 2.4],
  ['tempo', 128, 0.4],
  ['scooter', 133, -2.6],
  ['bus', 145, -2],
  ['scooter', 148, 1.4],
  ['car', 156, 1.9],
  ['bikeTaxi', 163, -0.4],
  ['scooter', 168, -2.7],
  ['car', 175, -1.9],
  ['delivery', 179, 1.2],
  ['tempo', 187, 2],
  ['scooter', 195, -1],
  ['car', 203, 2.1],
  ['car', 212, -2.2],
  ['bikeTaxi', 218, 0.5],
  ['scooter', 225, 2.6],
  ['bus', 239, -2.1],
  ['delivery', 243, 2.2],
  ['car', 255, 2.2],
  ['scooter', 262, -2.6],
  ['car', 273, -2.3],
  ['tempo', 293, 2.3],
  ['bikeTaxi', 302, -2.6],
  ['car', 314, -2.3],
  ['delivery', 332, -2.7],
  ['car', 344, 2.3],
  ['scooter', 353, -2.7],
  ['car', 368, -2.3],
  ['scooter', 376, 2.7],
  ['car', 394, 2.3]
];

// Where a trip of the traffic has its place at `along` metres of the main road, as { distance, offset } of the trip for the
// middle of the road, or null if it does not go there in the direction of everybody else.
function findOnTrip(path, road, along) {
  const middle = road.at(along);
  let best = null;
  for (let distance = 0; distance < path.length; distance += 1) {
    const { x, z, yaw } = path.at(distance, 0);
    const away = Math.hypot(x - middle.x, z - middle.z);
    if (away < (best?.away ?? 5) && Math.cos(yaw - middle.yaw) > 0.95)
      best = { away, distance, offset: -road.nearest(x, z).offset };
  }
  return best;
}

// A trip along the main road only, with the lanes and limits that a `trip` of the traffic has halfway along it.
function createMainTrip(trip, road) {
  const middle = trip.read(findOnTrip(trip, road, 300).distance);
  const points = [];
  for (let along = 100; along < 600; along += 2) {
    const { x, z } = road.at(along);
    points.push({ ...middle, x, z });
  }
  return { ...trip, ...createTripPath(points), signals: [], breakers: [] };
}

// Fills the road for a flight over it, which the game does only near a player: puts the vehicles of the traffic in their
// places above, and lets them drive on from there. Returns what `keepsTraffic` of actors.js wants.
function fillRoad({ stage, map }) {
  let staying = null;
  function start(vehicle, path, distance, offset) {
    const { cruiseSpeed } = vehicle;
    const there = {
      distance,
      offset,
      homeOffset: offset,
      wantedOffset: offset,
      heading: 0
    };
    Object.assign(vehicle, there, { path, speed: cruiseSpeed, velocity: cruiseSpeed });
    Object.assign(vehicle, { previous: { ...vehicle.previous, ...there } });
    Object.assign(vehicle, { isEveningOnly: false, isAway: false, isDown: false });
    vehicle.place = path.at(distance, offset);
    staying.add(vehicle);
  }
  function place() {
    const free = new Set(stage.traffic.vehicles);
    staying = new Set();
    for (const [kind, along, aside] of DRIVING) {
      for (const vehicle of free) {
        const found = vehicle.kind === kind && findOnTrip(vehicle.path, map.road, along);
        if (!found) continue;
        start(vehicle, vehicle.path, found.distance, found.offset + aside);
        free.delete(vehicle);
        break;
      }
    }
    const { path } = stage.traffic.vehicles.find((other) =>
      findOnTrip(other.path, map.road, 300)
    );
    const mainTrip = createMainTrip(path, map.road);
    for (const [kind, along, offset] of OTHERS_THERE) {
      const vehicle = [...free].find((other) => other.kind === kind && !other.isWrongWay);
      if (!vehicle) continue;
      start(vehicle, mainTrip, along - 100, offset);
      free.delete(vehicle);
    }
  }
  return (vehicle) => {
    if (!staying) place();
    return staying.has(vehicle);
  };
}

// Shot 0: where all of this happens. A drone at the height of the roofs before Cafe Goodluck sinks towards the full road,
// flies along it with the traffic to Hotel Roopali, and ends low behind an auto that is as fast.
export const fcroad = {
  timeOfDay: driftLong.timeOfDay,
  daylight: driftLong.daylight,
  // What stands between the camera and the cafe, and in the way of the flight.
  clears: {
    trees: ['E100', 'W102', 'E111', 'W112', 'W123', 'E125', 'E159', 'W163', 'E368'],
    lamps: ['W129', 'W163', 'E365']
  },
  finish: driftLong.finish,
  looks: 64,
  direct(kit) {
    const { onRoad, over, effects } = kit;
    const ahead = createTrack({
      points: onRoad(
        [-2, 0, 2, 4, 7].map((t) => ({
          t,
          along: AUTO_AT + PACE * (t - CUT),
          offset: 0
        }))
      )
    });
    const others = AT_JUNCTION.map(([look, along, offset, pace], i) => ({
      id: `junction${i}`,
      vehicle: 'auto',
      plate: 'पुणे',
      look: { auto: look, bike: 'classic' },
      track: createTrack({
        points: onRoad(
          [-2, 0, 2, 4, 6].map((t) => ({ t, along: along + pace * t, offset }))
        )
      })
    }));
    const wheels = createWheelEffects(effects, { index: 0, dust: 1.6 });
    // Along the road, to its right and above it, by the seconds of the film.
    const readPlace = createWay([
      [-0.3, 100.6, 4.6, 8.6],
      [0, 101.5, 4.6, 8.5],
      [0.9, 106, 4.3, 8.3],
      [1.7, 119, 3.1, 7.9],
      [2.45, 145, 1.8, 7.1],
      [3.12, 189, 0.9, 5.4],
      [3.82, 266, 0.4, 3.1],
      [4.42, 329, 0.15, 1.8],
      [5.07, 366, 0, 1.2],
      [5.42, 373.5, 0, 1.15]
    ]);
    const readAim = createWay([
      [-0.3, 137, -6.4, 4.3],
      [0, 137.5, -6.4, 4.3],
      [0.9, 142, -7.4, 4.1],
      [1.7, 160, -4, 3.4],
      [2.45, 184, -0.8, 2.7],
      [3.12, 225, 0.8, 2],
      [3.82, 305, 2.4, 1.6],
      [4.42, 362, 3.4, 1.7],
      [5.07, 390, 1.6, 1.5],
      [5.42, 397, 1, 1.4]
    ]);
    // People are only there round the vehicle of the player. So that flies along too, unseen and beside the street.
    const unseen = createTrack({
      points: onRoad(
        [-2, 0, 0.9, 1.7, 2.45, 3.12, 3.82, 4.42, 5.07, 5.6].map((t) => ({
          t,
          along: readPlace(Math.max(0, t))[0] + 25 + t,
          offset: 40
        }))
      )
    });
    return {
      cast: {
        hero: unseen,
        others: [...others, { id: 'ahead', vehicle: 'auto', ...OURS, track: ahead }],
        keepsTraffic: fillRoad(kit)
      },
      prepare() {
        kit.stage.getRide().model.root.visible = false;
        hangDust(effects, over(350), { count: 400, reach: 14 });
      },
      act: (time, dt) => wheels.update(ahead(time), dt),
      view: (time, filmTime) => ({
        from: over(...readPlace(filmTime)),
        at: over(...readAim(filmTime)),
        // Closer at the board of the cafe, and wide for the flight.
        lens: lerp(35, 23, easeBetween(0.7, 2, filmTime)),
        aperture: 8
      }),
      paint: paintWords
    };
  }
};
