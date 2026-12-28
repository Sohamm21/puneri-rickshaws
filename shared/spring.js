// A weight on a damped spring. `swings` is how many times a second it swings, and `calming` the
// share of the damping that would stop it without any swing. It is at `start` to begin with.
export function createSpring({ swings, calming }, start = 0) {
  const pace = 2 * Math.PI * swings;
  let place = start;
  let speed = 0;
  return {
    // Gives it a sudden change of speed.
    kick(push) {
      speed += push;
    },
    // Moves on by `dt` seconds, pulled towards `target`. Returns where it is.
    update(target, dt) {
      speed += ((target - place) * pace ** 2 - 2 * calming * pace * speed) * dt;
      place += speed * dt;
      return place;
    }
  };
}
