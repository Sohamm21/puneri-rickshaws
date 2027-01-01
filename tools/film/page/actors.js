import { PHYSICS } from '../../../shared/config.js';

// The steps of shared/moves.js, but not rounded, because a camera from close by would see that.
const STEPS = { x: 100, z: 100, yaw: 1000, speed: 100, steer: 100, tilt: 1000 };
// Not seen by the film camera.
const UNSEEN_LAYER = 7;

// Takes over everybody who drives: the vehicle of the player and the other players follow tracks of track.js instead of
// keys and messages. `stage` is that of client/inspector.js and `game` that of client/game.js.
export function createActors(stage, game) {
  const { driving, scene, traffic } = stage;
  let time = 0;
  let heroTrack = null;
  let rivals = [];
  let mayStay = () => false;
  // How the game draws the vehicle of the player.
  let drawRide = null;

  driving.update = () => {};

  // Starts a shot: the track of the `hero`, with its `look` and `plate` of the game, how its `body` moves on its springs
  // besides that at a time, as { lift, pitch, roll, wheels }, how much of the game's own leaning is left as `springs`
  // and of all that its springs do by `bouncing` at a time, how far the driver leans out by `lean`, from 0 to 1, and the
  // `passenger` { kind, id } on board. `others` are { id, vehicle, look, plate, track }, and `keepsTraffic` says which
  // vehicles of the traffic may stay on the road.
  function begin(cast, startTime) {
    const { hero, others = [], keepsTraffic = () => false } = cast;
    time = startTime;
    heroTrack = hero;
    mayStay = keepsTraffic;
    rivals = others.map((other) => ({ bangs: 0, falls: 0, fallSide: 1, ...other }));
    // The game draws the player one step late.
    driving.getState = () => heroTrack(time + PHYSICS.timestep);
    if (cast.look) game.setLook(cast.look);
    if (cast.plate) game.setPlate(cast.plate);
    game.putBack(hero(startTime));
    moveBody(cast);
    if (cast.passenger) stage.getRide().model.setPassenger(cast.passenger);
  }

  // Adds what a stunt does to the body of the hero to what its springs do.
  function moveBody({
    body = () => ({}),
    lean = () => 0,
    springs = 1,
    bouncing = () => 1
  }) {
    const ride = stage.getRide();
    drawRide ??= ride.draw;
    ride.draw = (state, { bump, ...more }, dt) => {
      const { lift = 0, pitch = 0, roll = 0, wheels = 0 } = body(time);
      const bounce = bouncing(time);
      const moved = {
        lift: bump.lift * bounce + lift,
        pitch: bump.pitch * bounce + pitch,
        roll: bump.roll * springs * bounce + roll
      };
      const pushed = Object.entries(bump.wheels).map(([name, up]) => [
        name,
        up * bounce + wheels
      ]);
      drawRide(
        { ...state, crossfall: (state.crossfall ?? 0) * springs },
        {
          ...more,
          bump: { ...moved, wheels: Object.fromEntries(pushed) },
          spitLean: lean(time)
        },
        dt
      );
    };
  }

  // Puts everybody in their place for a `newTime`. Call before each step of the game, with `now` of its clock.
  function move(newTime, now) {
    time = newTime;
    for (const vehicle of traffic.vehicles) if (!mayStay(vehicle)) vehicle.isAway = true;
    const players = rivals.map(({ track, ...rival }) => {
      const state = track(time);
      const sent = { time: now * 1000 };
      for (const [name, steps] of Object.entries(STEPS)) sent[name] = state[name] * steps;
      const counters = { horns: 0, smokes: 0, spits: 0, flashes: 0 };
      const news = { name: rival.id, colour: '#ffffff', ...counters };
      return { ...news, ...rival, move: sent };
    });
    game.showRivals(players);
    // Names belong to the game and not into the film.
    scene.traverse((object) => object.isSprite && object.layers.set(UNSEEN_LAYER));
  }

  // Changes one of the counters of a rival, such as `bangs`, which lets it happen.
  function count(id, name, more = {}) {
    const rival = rivals.find((other) => other.id === id);
    Object.assign(rival, more, { [name]: (rival[name] ?? 0) + 1 });
  }

  return {
    begin,
    move,
    getAll: () => [heroTrack(time), ...rivals.map(({ track }) => track(time))],
    getHero: () => heroTrack(time),
    getRival: (id) => rivals.find((rival) => rival.id === id).track(time),
    // Lets the bike of a rival go over to a `side`, 1 for its right.
    fall: (id, side) => count(id, 'falls', { fallSide: side }),
    bang: (id) => count(id, 'bangs'),
    spit: (id) => count(id, 'spits'),
    // Lets a rival flash its upper beam.
    flash: (id) => count(id, 'flashes'),
    // Who waits at the kerb as { id, kind, spot }, and who gets on board of the hero, as { kind, passenger, to }.
    showPassengers: (passengers, trip = null) => game.showMatch({ passengers, trip })
  };
}
