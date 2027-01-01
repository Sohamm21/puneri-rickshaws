import { FRAME_RATE, planReel } from './reel.js';
import { JOINS, LEFT_OUT } from './joins.js';

// What is heard in each shot, as [second in the shot, what, side, how strong from 0 to 1, how many seconds].
const SOUNDS = {
  fcroad: [
    [0, 'evening street from the roofs, traffic, coming closer', 'middle', 0.4, 2.6],
    [2.15, 'black and yellow auto ahead, engine at speed', 'middle', 0.6, 2.4]
  ],
  driftLong: [
    [0, 'auto comes, engine high', 'left', 0.7, 0.6],
    [0.3, 'tyres screech broadside', 'middle', 0.9, 1.7],
    [1.9, 'auto tears past the lens, paper flutters', 'right', 0.8, 0.7]
  ],
  haggle: [
    [0, 'auto brakes hard, tyres', 'left', 0.8, 0.75],
    [1.07, 'PRICE, driver', 'right', 0.8, 0.75],
    [2.15, 'ANSWER, kaku', 'left', 0.8, 0.9],
    [3.1, 'LAST LINE, driver', 'right', 0.9, 1.4],
    [3.62, 'auto shoots off past the lens, dust', 'right', 0.8, 1]
  ],
  steal: [
    [0, 'red auto close by, engine; passes the black one at 0.5', 'right', 0.7, 0.9],
    [0.95, 'tyres slide, grit on the road', 'left', 0.9, 0.9],
    [2.3, 'she gets in, seat creaks at 3.0', 'middle', 0.35, 0.8],
    [3.25, 'red auto pulls off, wheels spin', 'right', 0.8, 0.9]
  ],
  race: [
    [0, 'two engines side by side', 'middle', 0.7, 3.2],
    [0.8, 'HIT, metal on metal', 'middle', 0.7, 0.3],
    [1.78, 'HIT, metal scrapes, sparks', 'middle', 1, 1.2]
  ],
  breaker: [
    [0.3, 'HIT, wheels on the breaker, then quiet in the air', 'middle', 0.8, 0.25],
    [1.23, 'LANDING, body and springs', 'middle', 1, 0.5]
  ],
  pothole: [[0.6, 'HIT, wheel drops into the hole, passenger shouts', 'middle', 1, 0.6]],
  spitLong: [
    [1.37, 'SPIT', 'left', 0.7, 0.2],
    [1.8, 'LANDING of the gutka on the helmet', 'right', 0.8, 0.2]
  ],
  visor: [
    [0.1, 'wet splash on the visor', 'middle', 0.9, 0.3],
    [0.9, 'hand wipes twice', 'middle', 0.5, 1]
  ],
  bang: [[0.92, 'BANG of the silencer, after a short silence', 'middle', 1, 0.6]],
  soot: [
    [0.12, 'BANG from inside the auto', 'middle', 1, 0.4],
    [0.45, 'dull in the black smoke, cough', 'middle', 0.5, 0.9]
  ],
  dropLong: [
    [0.7, 'wind on the roofs, then the camera falls', 'middle', 0.5, 2.6],
    [3.4, 'LANDING of the camera beside the auto, engine', 'middle', 0.7, 0.9]
  ],
  knockdownLong: [
    [0.86, 'HIT, auto into the bike', 'middle', 1, 0.4],
    [1.96, 'LANDING, metal scrapes on the road', 'middle', 0.9, 2.04]
  ],
  gap: [
    [0.3, 'bike at full throttle, front wheel up', 'middle', 0.8, 2.4],
    [2.45, 'HIT, the two autos close behind it', 'middle', 0.8, 0.3],
    [2.84, 'LANDING of the front wheel', 'middle', 0.7, 0.3]
  ],
  wave: [[0.3, 'auto slides in and stops', 'left', 0.7, 1.4]],
  ending: [[0, 'engine idles, street far away, happy passenger', 'middle', 0.3, 3.6]]
};
// The seconds of a shot in slow motion, with the share of the normal speed.
const SLOW_MOTION = {
  driftLong: [0.6, 1.65, 0.35],
  steal: [0.98, 1.6, 0.34],
  race: [1.72, 3.07, 0.2],
  breaker: [0.3, 1.15, 0.42],
  pothole: [0.27, 1.7, 0.24],
  spitLong: [1.2, 1.83, 0.5],
  bang: [0.95, 1.95, 0.42],
  knockdownLong: [0.72, 2.5, 0.3],
  gap: [0.88, 2.65, 0.26]
};

const round = (seconds) => Math.round(seconds * 1000) / 1000;

// The list for whoever makes the sound: each cut, sound and slow motion with its second in the reel.
export function getCues() {
  return planReel().map(({ name, from, count }) => {
    const at = from / FRAME_RATE;
    const place = (seconds) => round(at + seconds - (LEFT_OUT[name] ?? 0) / FRAME_RATE);
    const slow = SLOW_MOTION[name];
    return {
      shot: name,
      from: round(at),
      to: round(at + count / FRAME_RATE),
      join: JOINS[name]?.kind ?? 'start',
      slowMotion: slow
        ? { from: place(slow[0]), to: place(slow[1]), speed: slow[2] }
        : null,
      sounds: (SOUNDS[name] ?? []).map(([second, what, side, strength, length]) => ({
        at: place(second),
        what,
        side,
        strength,
        length
      }))
    };
  });
}
