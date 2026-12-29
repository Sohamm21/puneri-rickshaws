import { BIKE } from '../../shared/config.js';
import { easeBetween, lerp, moveTowards, smoothingFactor } from '../../shared/math.js';
import { createSteps, fromPlace, toPlace } from './remount.js';

const SIDES = [-1, 1];
// The bike leans on this foot at a stop. It comes down first and goes up last.
const HEAVY_SIDE = Math.sign(BIKE.lean.standing);

// Whether the rider wants his feet on the road. `slowing` is how much speed the bike loses in a second,
// and `areDown` what he wanted until now.
export function wantsFeetDown(areDown, { speed, slowing, lean }, numbers = BIKE.feet) {
  if (speed < numbers.downBelow) return true;
  const { fastest, lower, keep, mostLean } = numbers.stopping;
  const secondsLeft = slowing > 0 ? speed / slowing : Infinity;
  return (
    speed < fastest && Math.abs(lean) < mostLean && secondsLeft < (areDown ? keep : lower)
  );
}

// Whether both `feet` of createFeet are on their pegs.
export const isOnPegs = (feet) => feet.every(({ down }) => down === 0);

// The feet of the rider of a bike: on the pegs while he drives, on the road at a stop, and pushing the
// bike back in reverse, when a foot stays where it was put down until its next step. It knows places
// and times only, and nothing of what they look like.
export function createFeet(numbers = BIKE.feet) {
  const { planting } = numbers;
  const steps = createSteps(numbers.steps);
  let feet;
  let areWanted;
  let sinceChange;
  let slowing;
  let before;
  let back;

  // Back on the pegs at once.
  function reset() {
    back = numbers.back.standing;
    feet = SIDES.map((side) => ({
      side,
      down: 0,
      isPlanted: false,
      floating: 0,
      // Where a foot in the air is, seen from the bike.
      at: { ...getHome(side), yaw: 0 }
    }));
    steps.reset({ [-1]: { x: 0, z: 0 }, 1: { x: 0, z: 0 } });
    areWanted = false;
    sinceChange = Infinity;
    slowing = 0;
    before = null;
  }

  // Where a foot stands beside the bike, as seen from it.
  function getHome(side) {
    return { right: side * numbers.steps.apart, back };
  }

  // The same in the world.
  const placeHome = (bike, side) => ({
    ...fromPlace(bike, getHome(side)),
    yaw: bike.yaw
  });

  // Notices how the bike slows down, and decides where the feet belong.
  function decide({ speed, lean }, dt) {
    const lost = before ? (before.speed - speed) / dt : 0;
    slowing = lerp(slowing, lost, smoothingFactor(numbers.stopping.noticeRate, dt));
    sinceChange += dt;
    const isWanted = wantsFeetDown(areWanted, { speed, slowing, lean }, numbers);
    if (isWanted === areWanted || sinceChange < numbers.hold) return;
    areWanted = isWanted;
    sinceChange = 0;
  }

  // Moves both feet towards the road or the pegs, one after the other.
  function moveUpOrDown(dt) {
    const first = feet.find(({ side }) => (side === HEAVY_SIDE) === areWanted);
    const time = areWanted ? numbers.lowerTime : numbers.raiseTime;
    for (const foot of feet) {
      const gone = areWanted ? first.down : 1 - first.down;
      if (foot === first || gone >= numbers.followAt) {
        foot.down = moveTowards(foot.down, areWanted ? 1 : 0, dt / time);
      }
    }
  }

  // Sets a foot down on the road, or takes it off.
  function plant(foot, bike, last) {
    const { side } = foot;
    const canStand = areWanted && foot.down === 1;
    if (!foot.isPlanted && canStand && bike.speed < planting.below) {
      foot.isPlanted = true;
      steps.put(side, {
        ...fromPlace(bike, foot.at),
        yaw: bike.yaw + foot.at.yaw
      });
    } else if (foot.isPlanted && (!canStand || bike.speed > planting.release)) {
      foot.isPlanted = false;
      foot.at = { ...toPlace(bike, last), yaw: last.yaw - bike.yaw };
    }
  }

  // Lets a foot in the air go back to its place beside the bike.
  function goHome({ side, at }, dt) {
    const share = smoothingFactor(numbers.returnRate, dt);
    const home = getHome(side);
    at.right = lerp(at.right, home.right, share);
    at.back = lerp(at.back, home.back, share);
    at.yaw = lerp(at.yaw, 0, share);
  }

  // Follows a bike { x, z, yaw, speed, lean }. Returns both feet as { side, x, z, yaw, lift, down,
  // floating }: the place on the road below or under a foot, how far a step is `lift`ed and how far
  // it is `down` from its peg, both from 0 to 1, and how many metres it floats above the road.
  function update(bike, dt) {
    const { standing, pushing } = numbers.back;
    back = lerp(standing, pushing, easeBetween(0, 1, -bike.speed));
    if (dt > 0) {
      decide(bike, dt);
      moveUpOrDown(dt);
    }
    const isElsewhere =
      before && Math.hypot(bike.x - before.x, bike.z - before.z) > numbers.lost;
    if (isElsewhere) {
      steps.reset(Object.fromEntries(SIDES.map((side) => [side, placeHome(bike, side)])));
    }
    const lasts =
      before && !isElsewhere ? before.feet : SIDES.map((side) => placeHome(bike, side));
    for (const [i, foot] of feet.entries()) {
      plant(foot, bike, lasts[i]);
      if (!foot.isPlanted) steps.put(foot.side, placeHome(bike, foot.side));
    }
    const middle = fromPlace(bike, { right: 0, back });
    const stepping = steps.update({ ...middle, yaw: bike.yaw }, dt);
    const floating =
      planting.floating * easeBetween(planting.below, planting.floatFrom, bike.speed);
    const shown = feet.map((foot, i) => {
      if (!foot.isPlanted) goHome(foot, dt);
      const wanted = foot.isPlanted ? 0 : floating;
      foot.floating = lerp(foot.floating, wanted, smoothingFactor(planting.rate, dt));
      const { side, down } = foot;
      const place = foot.isPlanted
        ? stepping[i]
        : { ...fromPlace(bike, foot.at), yaw: bike.yaw + foot.at.yaw, lift: 0 };
      return { ...place, side, down, floating: foot.floating };
    });
    before = { x: bike.x, z: bike.z, speed: bike.speed, feet: shown };
    return shown;
  }

  reset();
  return { reset, update };
}
