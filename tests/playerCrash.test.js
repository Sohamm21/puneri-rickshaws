import { describe, expect, it, vi } from 'vitest';
import { createLead } from '../client/world/rivals/lead.js';
import { PHYSICS, RICKSHAW, RIVALS, PLAYER_CRASH, ROOM } from '../shared/config.js';
import {
  checkPlayerCrash,
  feelCrash,
  getVelocityAfter,
  fellsBike,
  judgeCrash,
  packPlayerCrash,
  readPlayerCrash
} from '../shared/playerCrash.js';
import { getVehicleNumbers } from '../shared/vehicles.js';
import { packPlace } from '../shared/moves.js';
import { createDriver } from '../server/driver.js';
import { letPlayersCrash } from '../server/playerCrashes.js';
import { drivePages, getGap } from './playerPages.js';

const dt = PHYSICS.timestep;
const TO_SIDE = { x: 1, z: 0 };

describe('players who run into each other', () => {
  const { halfWidth, halfLength } = getVehicleNumbers('auto');
  const PUSHING = () => ({ throttle: 1, steer: 0 });

  it('never pass through each other, on a slow line either', async () => {
    for (const delay of [0, 6]) {
      const { states } = await drivePages(
        [
          { place: { x: 0, z: 0, yaw: 0 }, speed: 10, drive: PUSHING },
          { place: { x: 0, z: -10, yaw: 0 }, speed: 0 }
        ],
        { delay, seconds: 3 }
      );
      expect(states[0].z).toBeGreaterThan(states[1].z + 1.5);
    }
  });

  it('do not come through the side of each other while both steer into it', async () => {
    for (const delay of [0, 4, 8]) {
      const { closest, states } = await drivePages(
        [-1, 1].map((side) => ({
          place: { x: 1.2 * side, z: 0, yaw: 0.25 * side },
          speed: 9,
          drive: () => ({ throttle: 1, steer: 0.3 * side })
        })),
        { delay }
      );
      // On a slow line they overlap a little, but nobody sees half of one inside the other.
      expect(closest).toBeGreaterThan(halfWidth);
      expect(states[0].x).toBeLessThan(states[1].x);
    }
  });

  it('stay in front of each other while both keep pushing', async () => {
    const { states, pages } = await drivePages(
      [
        { place: { x: 0, z: 0, yaw: 0 }, speed: 8, drive: PUSHING },
        { place: { x: 0, z: -12, yaw: Math.PI }, speed: 8, drive: PUSHING }
      ],
      { delay: 4, seconds: 2.5 }
    );
    expect(states[0].z - states[1].z).toBeGreaterThan(2.3);
    // Pushing on is not another crash.
    expect(pages.map(({ felt }) => felt.length)).toEqual([1, 1]);
  });

  it('feel a crash once each, and the one that stood is pushed on', async () => {
    const { states, pages } = await drivePages(
      [
        { place: { x: 0, z: 0, yaw: 0 }, speed: 12 },
        { place: { x: 0, z: -6, yaw: 0 }, speed: 0 }
      ],
      { delay: 4 }
    );
    expect(pages.map(({ felt }) => felt.length)).toEqual([1, 1]);
    expect(states[1].z).toBeLessThan(-7);
    // The one that ran into it rolls on behind it.
    expect(states[0].z).toBeLessThan(-5);
  });

  it('do not tell of it again and again while they scrape along or push for long', async () => {
    const scrape = (side) => ({
      place: { x: 1.2 * side, z: 0, yaw: 0.25 * side },
      speed: 9,
      drive: () => ({ throttle: 1, steer: 0.3 * side })
    });
    const push = (z, yaw, speed) => ({ place: { x: 0, z, yaw }, speed, drive: PUSHING });
    for (const delay of [0, 5]) {
      const scraping = await drivePages([scrape(-1), scrape(1)], { delay, seconds: 5 });
      const pushing = await drivePages([push(0, 0, 9), push(-12, Math.PI, 9)], {
        delay,
        seconds: 6
      });
      for (const { told } of scraping.pages) expect(told).toBe(1);
      // They are thrown so far apart that they meet once more.
      for (const { told } of pushing.pages) expect(told).toBeLessThanOrEqual(2);
    }
  });

  it('only stop each other when they come together slowly', async () => {
    const { pages, states } = await drivePages([
      { place: { x: 0, z: 0, yaw: 0 }, speed: 2 },
      { place: { x: 0, z: -3, yaw: 0 }, speed: 0 }
    ]);
    expect(pages.every(({ felt }) => felt.length === 0)).toBe(true);
    expect(states[0].z).toBeGreaterThan(states[1].z + 1.5);
  });

  describe('three at once', () => {
    // The fastest that somebody was in the sideways direction, how often they were thrown from one side to the other,
    // and their fastest speed.
    function measure({ past }) {
      const speeds = past.slice(1).map((state, i) => ({
        x: (state.x - past[i].x) / dt,
        z: (state.z - past[i].z) / dt
      }));
      const sides = speeds.map(({ x }) => x).filter((x) => Math.abs(x) > 1);
      return {
        shakes: sides.filter((x, i) => i > 0 && x * sides[i - 1] < 0).length,
        fastest: Math.max(...speeds.map(({ x, z }) => Math.hypot(x, z)))
      };
    }

    it('pass a push on along a row, and nobody jumps over another', async () => {
      for (const delay of [0, 6]) {
        const { pages, states } = await drivePages(
          [
            { place: { x: 0, z: 0, yaw: 0 }, speed: 13 },
            { place: { x: 0, z: -6, yaw: 0 }, speed: 0 },
            { place: { x: 0, z: -9.5, yaw: 0 }, speed: 0 }
          ],
          { delay, seconds: 4 }
        );
        const [first, second, third] = states.map(({ z }) => z);
        expect(first - second).toBeGreaterThan(2 * halfLength - 0.3);
        expect(second - third).toBeGreaterThan(2 * halfLength - 0.3);
        // The push has reached the last one, who was not touched by the first.
        expect(third).toBeLessThan(-10.5);
        expect(pages.map(({ felt }) => felt)).toEqual([[1], [0, 2], [1]]);
        for (const page of pages) expect(measure(page).fastest).toBeLessThan(13.5);
      }
    });

    it('hold one between them who is squeezed, and let go again', async () => {
      for (const delay of [0, 6]) {
        const squeeze = (side) => (time) => ({
          throttle: 1,
          steer: time < 1.2 ? 0.25 * side : -0.25 * side
        });
        const { pages, states, closest } = await drivePages(
          [
            { place: { x: -1.8, z: 0, yaw: -0.15 }, speed: 9, drive: squeeze(-1) },
            { place: { x: 0, z: 0, yaw: 0 }, speed: 9, drive: PUSHING },
            { place: { x: 1.8, z: 0, yaw: 0.15 }, speed: 9, drive: squeeze(1) }
          ],
          { delay, seconds: 4 }
        );
        expect(closest).toBeGreaterThan(halfWidth);
        expect(states[0].x).toBeLessThan(states[1].x);
        expect(states[1].x).toBeLessThan(states[2].x);
        expect(measure(pages[1]).shakes).toBeLessThan(4);
        // Free again, and driving on.
        expect(states[1].speed).toBeGreaterThan(10);
        for (const page of pages) {
          expect(measure(page).fastest).toBeLessThan(RICKSHAW.maxSpeed);
        }
      }
    });

    it('hit the same one from two sides at the same moment', async () => {
      for (const delay of [0, 6]) {
        const { pages, states, closest } = await drivePages(
          [
            { place: { x: -6, z: 0, yaw: -Math.PI / 2 }, speed: 11 },
            { place: { x: 0, z: 0, yaw: 0 }, speed: 0 },
            { place: { x: 0, z: 6.65, yaw: 0 }, speed: 11 }
          ],
          { delay, seconds: 3 }
        );
        expect(closest).toBeGreaterThan(halfWidth);
        expect(pages[1].felt.toSorted()).toEqual([0, 2]);
        // Pushed aside by the one and forward by the other.
        expect(states[1].x).toBeGreaterThan(0.5);
        expect(states[1].z).toBeLessThan(-0.5);
        for (const page of pages) expect(measure(page).fastest).toBeLessThan(12);
      }
    });
  });

  describe('bikes', () => {
    const LINES = [0, 6];
    const bike = getVehicleNumbers('bike');
    const EAST = -Math.PI / 2;
    const SOUTH = Math.PI;

    // A bike at { x, z } that comes with this `speed`.
    const ride = (x, z, yaw, speed, drive) => ({
      place: { x, z, yaw },
      speed,
      vehicle: 'bike',
      drive
    });
    const countFalls = (pages) => pages.map(({ falls }) => falls);
    const countCrashes = (pages) => pages.map(({ felt }) => felt.length);

    it.each(LINES)(
      'push another one on from behind without a fall, line %i',
      async (delay) => {
        const { pages, states } = await drivePages(
          [ride(0, 0, 0, 10), ride(0, -4, 0, 0)],
          { delay }
        );
        expect(countCrashes(pages)).toEqual([1, 1]);
        expect(countFalls(pages)).toEqual([0, 0]);
        expect(states[0].z - states[1].z).toBeGreaterThan(2 * bike.halfLength - 0.3);
      }
    );

    it.each(LINES)(
      'knock down another one from behind at speed, line %i',
      async (delay) => {
        const { pages } = await drivePages([ride(0, 0, 0, 17), ride(0, -8, 0, 0)], {
          delay
        });
        expect(countFalls(pages)).toEqual([0, 1]);
      }
    );

    it.each(LINES)('hold each other off side against side, line %i', async (delay) => {
      const { pages, states, closest } = await drivePages(
        [-1, 1].map((side) =>
          ride(0.9 * side, 0, 0.12 * side, 10, () => ({ throttle: 1, steer: 0.2 * side }))
        ),
        { delay }
      );
      expect(closest).toBeGreaterThan(bike.halfWidth);
      expect(states[0].x).toBeLessThan(states[1].x);
      expect(countFalls(pages)).toEqual([0, 0]);
    });

    it.each(LINES)(
      'fell the one that is hit hard in the side, line %i',
      async (delay) => {
        const hit = (speed) =>
          drivePages([ride(-6, 0, EAST, speed), ride(0, 0, 0, 0)], { delay });
        const hard = await hit(15);
        expect(countCrashes(hard.pages)).toEqual([1, 1]);
        expect(countFalls(hard.pages)).toEqual([0, 1]);
        const light = await hit(7);
        expect(countFalls(light.pages)).toEqual([0, 0]);
      }
    );

    it.each(LINES)(
      'both fall when they meet fast, also off centre, line %i',
      async (delay) => {
        for (const aside of [0, 0.35]) {
          const meet = (speed) =>
            drivePages([ride(0, 0, 0, speed), ride(aside, -20, SOUTH, speed)], { delay });
          const fast = await meet(17);
          expect(countCrashes(fast.pages)).toEqual([1, 1]);
          expect(countFalls(fast.pages)).toEqual([1, 1]);
          expect(fast.states[0].z).toBeGreaterThan(fast.states[1].z);
          expect(countFalls((await meet(8)).pages)).toEqual([0, 0]);
        }
      }
    );

    describe('a bike that is felled', () => {
      // A rammer from the west, a bike at the middle, and somebody who watches from far away.
      const ram = (vehicle, speed, drive, { delay, mute = false }) =>
        drivePages(
          [
            { ...ride(-14, 0, EAST, speed, drive ?? PUSHING), vehicle, mute },
            ride(0, 0, 0, 0),
            { place: { x: -5, z: 55, yaw: 0 }, speed: 0 }
          ],
          { delay }
        );
      // Does something else from `distance` metres on.
      const from =
        (distance, input) =>
        (time, [own, other]) => {
          const apart = other.driving.getState().x - own.driving.getState().x;
          return apart < distance ? input : { throttle: 0.6, steer: 0 };
        };
      const BRAKING = { throttle: 0, brake: 1, steer: 0 };

      it.each([
        [0, 0.3],
        [4, 0.3],
        [9, 0.7]
      ])('goes over when they are seen to touch, line %i', async (delay, most) => {
        for (const vehicle of ['auto', 'bike'])
          for (const drive of [
            null,
            from(4.5, BRAKING),
            from(7, { throttle: 1, steer: 1 })
          ]) {
            const { pages } = await ram(vehicle, 14, drive, { delay });
            expect(pages[1].falls).toBe(1);
            expect(pages[1].fallGaps[0]).toBeLessThan(0.2);
            for (const { seenGaps } of [pages[0], pages[2]]) {
              expect(seenGaps).toHaveLength(1);
              expect(seenGaps[0]).toBeLessThan(most);
            }
          }
      });

      it.each([0, 4, 9])(
        'stands if the other one just misses it, line %i',
        async (delay) => {
          let misses = 0;
          for (const vehicle of ['auto', 'bike'])
            for (const distance of [9, 10, 11, 12, 13]) {
              const swerve = from(distance, { throttle: 0.6, steer: 1 });
              const { pages } = await ram(vehicle, 14, swerve, { delay });
              const [own, other] = pages.map(({ past }) => past);
              const gaps = own.map((state, i) => getGap(state, other[i]));
              // Nobody notices less than that.
              if (Math.min(...gaps) < 0.25) continue;
              misses += 1;
              expect(pages[1].falls).toBe(0);
            }
          expect(misses).toBeGreaterThan(1);
        }
      );

      it('also falls if the page of the other one says nothing', async () => {
        const { pages } = await ram('auto', 14, null, { delay: 4, mute: true });
        expect(pages[1].falls).toBe(1);
      });
    });

    it.each(LINES)('pass a push on in a row, line %i', async (delay) => {
      const { pages, states } = await drivePages(
        [ride(0, 0, 0, 10), ride(0, -4, 0, 0), ride(0, -6.2, 0, 0)],
        { delay }
      );
      expect(countFalls(pages)).toEqual([0, 0, 0]);
      expect(pages.map(({ felt }) => felt)).toEqual([[1], [0, 2], [1]]);
      expect(states[0].z).toBeGreaterThan(states[1].z + 1.7);
      expect(states[1].z).toBeGreaterThan(states[2].z + 1.7);
    });

    it.each(LINES)('hold one between them who is squeezed, line %i', async (delay) => {
      const squeeze = (side) => () => ({ throttle: 1, steer: 0.15 * side });
      const { pages, states, closest } = await drivePages(
        [
          ride(-1.2, 0, -0.1, 10, squeeze(-1)),
          ride(0, 0, 0, 10, PUSHING),
          ride(1.2, 0, 0.1, 10, squeeze(1))
        ],
        { delay, seconds: 1.5 }
      );
      expect(closest).toBeGreaterThan(bike.halfWidth);
      expect(states[0].x).toBeLessThan(states[1].x);
      expect(states[1].x).toBeLessThan(states[2].x);
      expect(countFalls(pages)).toEqual([0, 0, 0]);
    });

    it.each(LINES)(
      'leave a third one alone when one falls beside it, line %i',
      async (delay) => {
        const { pages } = await drivePages(
          [ride(-6, 0, EAST, 15), ride(0, 0, 0, 0), ride(1.6, 0, 0, 0)],
          { delay }
        );
        expect(countFalls(pages)).toEqual([0, 1, 0]);
        // The one who rides on may still touch it, but not the one who slides past it on the road.
        expect(pages[2].felt).not.toContain(1);
      }
    );

    it.each(['bike', 'auto'])(
      'part gently from a %s that stands inside a fallen one when it can be hit again',
      async (vehicle) => {
        // Drives to where the other one lies and stops there.
        const drive = (time, [own, other]) => {
          const missing = other.driving.getState().x - own.driving.getState().x;
          if (time < 0.5) return PUSHING();
          const wanted = time < 5.5 ? Math.max(-1, Math.min(1, missing)) * 3 : 0;
          const { speed } = own.driving.getState();
          return { throttle: Math.sign(Math.round((wanted - speed) * 2)), steer: 0 };
        };
        const { pages, states } = await drivePages(
          [{ ...ride(-6, 0, EAST, 14, drive), vehicle }, ride(0, 0, 0, 0)],
          { delay: 4, seconds: 9 }
        );
        const crashAt = pages[1].past.findIndex(({ x }) => x > 0.02);
        const canBeHitAt = crashAt + 6 / dt;
        const [one, other] = pages.map(({ past }) => past[Math.round(canBeHitAt)]);
        expect(Math.abs(one.x - other.x)).toBeLessThan(0.6);
        expect(countCrashes(pages)).toEqual([1, 1]);
        expect(countFalls(pages)).toEqual([0, 1]);
        for (const { past } of pages) {
          const late = past.slice(Math.round(canBeHitAt));
          const steps = late
            .slice(1)
            .map(({ x, z }, i) => Math.hypot(x - late[i].x, z - late[i].z) / dt);
          expect(Math.max(...steps)).toBeLessThan(2);
        }
        const width = getVehicleNumbers(vehicle).halfLength + bike.halfWidth;
        expect(
          Math.hypot(states[0].x - states[1].x, states[0].z - states[1].z)
        ).toBeGreaterThan(Math.min(width, 1) - 0.3);
      }
    );
  });

  it('throws a bike further than an auto', () => {
    const half = { closing: 8, away: TO_SIDE, turn: 0 };
    const bike = feelCrash(half, 'bike', 'auto');
    const auto = feelCrash(half, 'auto', 'bike');
    expect(bike.push.x).toBeGreaterThan(2 * auto.push.x);
  });

  it('knocks a bike over from the side, but not with a light touch', () => {
    expect(fellsBike({ closing: 11, away: TO_SIDE }, 0)).toBe(true);
    expect(fellsBike({ closing: 5, away: TO_SIDE }, 0)).toBe(false);
  });

  it('knocks a bike down from behind at the speed of an auto, but not with a push', () => {
    const forwards = { x: 0, z: -1 };
    expect(fellsBike({ closing: 11, away: forwards }, 0)).toBe(true);
    expect(fellsBike({ closing: 7, away: forwards }, 0)).toBe(false);
  });

  it('costs an auto most of its speed to knock a bike down, but not to touch it', () => {
    const auto = { vehicle: 'auto', yaw: Math.PI / 2, velocity: { x: -14, z: 0 } };
    const bike = { vehicle: 'bike', yaw: 0, velocity: { x: 0, z: 0 } };
    const ram = getVelocityAfter({ closing: 14, away: TO_SIDE }, auto, bike);
    expect(ram.x).toBeCloseTo(-14 * PLAYER_CRASH.ramSpeedLeft);
    const slow = { ...auto, velocity: { x: -4, z: 0 } };
    const touch = getVelocityAfter({ closing: 4, away: TO_SIDE }, slow, bike);
    expect(touch.x).toBeLessThan(-2);
    // The bike is thrown ahead of it.
    const away = { x: -1, z: 0 };
    expect(getVelocityAfter({ closing: 14, away }, bike, auto).x).toBeLessThan(ram.x);
  });

  it('ignores somebody who only drives past', () => {
    const size = { halfWidth: 0.6, halfLength: 1.3, vehicle: 'auto', yaw: 0 };
    const first = { ...size, x: 1, z: 0, velocity: { x: 0, z: -14 } };
    const second = { ...size, x: 0, z: 0, velocity: { x: 0, z: 14 } };
    expect(judgeCrash(first, second, TO_SIDE)).toBeNull();
  });
});

describe('what the server believes of it', () => {
  const crash = { closing: 9, away: { x: 0.6, z: -0.8 }, turn: 0.3 };
  const auto = { x: 0, z: 0, speed: 6, vehicle: 'auto', halfLength: 1.3 };

  it('gets through a message as it was', () => {
    const read = readPlayerCrash(packPlayerCrash(crash));
    expect(read.closing).toBeCloseTo(9);
    expect(read.away.x).toBeCloseTo(0.6, 2);
    expect(read.away.z).toBeCloseTo(-0.8, 2);
  });

  it('refuses nonsense', () => {
    for (const message of [null, 'crash', [1, 2], [1, 2, 0.5], [1, 2, NaN]])
      expect(readPlayerCrash(message)).toBeNull();
  });

  it('refuses a crash with somebody far away, or of two who hardly move', () => {
    expect(checkPlayerCrash(crash, auto, { ...auto, x: 20 })).toBeNull();
    expect(checkPlayerCrash({ ...crash, closing: 1 }, auto, auto)).toBeNull();
  });

  it('believes everybody in a pile-up of six, but counts each pair once at a time', () => {
    const players = Array.from({ length: ROOM.maxPlayers }, (_, i) => ({
      id: `player ${i}`,
      player: { vehicle: 'auto', ...packPlace({ x: i * 0.5, z: 0, yaw: 0 }), speed: 900 },
      driver: createDriver(null, 'auto', 0),
      match: { crash: vi.fn() }
    }));
    const message = packPlayerCrash(crash);
    let told = 0;
    // Each page tells of each of the others, three times over.
    for (const now of [0, 0.6, 1.2]) {
      for (const first of players)
        for (const second of players)
          if (first !== second && letPlayersCrash(first, second, message, now)) told += 1;
    }
    expect(told).toBe((3 * 6 * 5) / 2);
    // Their passengers mind each of the others only once.
    for (const { match } of players) expect(match.crash).toHaveBeenCalledTimes(5);
  });

  it('lets nobody wear down the passenger of a rival with made-up crashes', () => {
    const createPlayer = (id, speed) => ({
      id,
      player: { vehicle: 'auto', ...packPlace({ x: 0, z: 0, yaw: 0 }), speed },
      driver: createDriver(null, 'auto', 0),
      match: { crash: vi.fn() }
    });
    const message = packPlayerCrash({ ...crash, closing: 14 });
    const claimFor = (seconds, speed) => {
      const pair = [createPlayer('a', speed), createPlayer('b', 0)];
      for (let now = 0; now < seconds; now += 0.1) letPlayersCrash(...pair, message, now);
      return pair[1].match.crash.mock.calls.length;
    };
    // Beside somebody who stands, it costs nothing. While they drive it counts no more than real ones could.
    expect(claimFor(10, 0)).toBe(0);
    expect(claimFor(PLAYER_CRASH.moodPause - 0.2, 900)).toBe(1);
  });

  it('cuts it down to how fast they were', () => {
    const { closing } = checkPlayerCrash({ ...crash, closing: 90 }, auto, auto);
    expect(closing).toBeCloseTo(12 + PLAYER_CRASH.speedSlack);
  });
});

describe('the lead of a rival who is near', () => {
  const state = { x: 0, z: 0, yaw: 0, speed: 10 };
  // What is shown after two seconds of news that they drive straight on and come by here now.
  function driveUp(lead, distance) {
    let shown;
    for (let time = -2; time < 1e-6; time += dt)
      shown = lead.apply({ ...state, z: -10 * time }, distance, dt);
    return shown;
  }

  it('shows them further on, but only close by', () => {
    expect(driveUp(createLead(), 5).z).toBeLessThan(-1.5);
    expect(driveUp(createLead(), 60).z).toBeCloseTo(0);
  });

  it('knows which way they really go, also when that is not where their nose points', () => {
    const lead = createLead();
    for (let time = 0; time < 1; time += dt)
      lead.apply({ ...state, x: 3 * time, z: -10 * time }, 5, dt);
    expect(lead.getVelocity().x).toBeCloseTo(3);
    expect(lead.getVelocity().z).toBeCloseTo(-10);
  });

  it('moves them on as a crash threw them until the news is here, and never lets them jump', () => {
    const lead = createLead();
    let shown = driveUp(lead, 5);
    const crashAt = shown.z;
    const thrown = { x: 0, z: 4 };
    lead.knock(thrown);
    expect(lead.getVelocity()).toEqual(thrown);
    // The news says for another fifth of a second that they drive on.
    for (let time = dt; time < 1; time += dt) {
      const heard =
        time < 0.2
          ? { ...state, z: -10 * time }
          : { ...state, z: -2 + 4 * (time - 0.2), speed: -4 };
      const before = shown.z;
      shown = lead.apply(heard, 5, dt);
      expect(Math.abs(shown.z - before)).toBeLessThan(
        (4 + RIVALS.lead.shiftSpeed) * dt + 0.001
      );
      if (time < 0.25) expect(shown.z).toBeCloseTo(crashAt + 4 * time);
    }
  });
});
