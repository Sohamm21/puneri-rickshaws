import { PHYSICS } from '../../shared/config.js';
import { clamp, easeBetween, lerp, smoothingFactor } from '../../shared/math.js';

// Below this speed, in metres a second, a tyre is treated as if it went this fast. Slip angles mean
// nothing at walking pace, and would make the forces shake.
const LEAST_ROLLING = 3;
// Less than this share of a slide cannot be felt, so normal driving takes over completely.
const LEAST_AMOUNT = 0.005;
// From this much steering on, the handbrake is meant for a drift and not for stopping.
const DRIFT_STEER = 0.25;
// Down to this much of a slide a bike still leans for it, because it only stands up once it is caught.
const LEANING_AMOUNT = 0.35;

// Share of its grip that a tyre uses at this slip. It holds best at `peakSlip`, and a bit less once it
// slides.
function getGripShare(slip, { peakSlip, slidingShare }) {
  const ratio = slip / peakSlip;
  if (ratio < 1) return ratio * (2 - ratio);
  return lerp(slidingShare, 1, Math.exp((1 - ratio) / 2));
}

// The slip at which a tyre uses this share of its grip, before it slides.
function getSlipFor(gripShare, { peakSlip }) {
  return peakSlip * (1 - Math.sqrt(1 - clamp(gripShare, 0, 1)));
}

// The force of a tyre on the road, against the way it slides: { along, across } the wheel. Both share
// one grip, so a locked wheel has little left to hold it sideways. `rolling` is how fast it goes.
function getTyreForce({ along, across }, rolling, mostForce, numbers) {
  const sliding = Math.hypot(along, across);
  if (sliding === 0) return { along: 0, across: 0 };
  const slip = sliding / Math.max(Math.abs(rolling), LEAST_ROLLING);
  const force = (mostForce * getGripShare(slip, numbers)) / sliding;
  return { along: -along * force, across: -across * force };
}

// Makes a force { along, across } no greater than what the tyre can hold.
function limitForce({ along, across }, mostForce) {
  const share = Math.min(1, mostForce / (Math.hypot(along, across) || 1));
  return { along: along * share, across: across * share };
}

// Slides a vehicle round a bend while the handbrake is held: a front and a rear tyre that push against
// the way they slide, and a mass that takes time to turn round. The brake locks the rear only to
// break it loose, and then the engine spins it, which carries the vehicle round. Without steering the
// rear stays locked and stops it. It only works out motion, { speed, slip, yawRate }: metres a second
// forwards and to its right, and radians a second to the left. `vehicle` is RICKSHAW or BIKE.
export function createDrift(vehicle) {
  const numbers = vehicle.drift;
  const { mass, wheelbase, usualSpeed } = vehicle;
  const toFront = wheelbase * (1 - numbers.frontWeight);
  const toRear = wheelbase - toFront;
  const inertia = mass * numbers.turningRadius ** 2;
  const frontGrip = mass * numbers.grip * numbers.frontWeight;
  const rearGrip = mass * numbers.grip - frontGrip;
  // How far the rear wheels are locked, and how much of the motion is a slide, both from 0 to 1.
  let lock = 0;
  // How hard the brake is kicking the tail out, from 0 to 1.
  let kick = 0;
  let amount = 0;
  // Seconds that the drift has been held, and how far that made it a handbrake turn, from 0 to 1.
  let held = 0;
  let depth = 0;
  // The share of the grip that he asks of the tyres.
  let usedGrip = 1;
  let yawRate = 0;
  // Where the front wheel points, in radians to the left of the nose.
  let wheelAngle = 0;
  // Sideways acceleration to its left, and how hard the rear tyres slide, for the others.
  let sideways = 0;
  // The share of its grip with which the rear pulls to the left.
  let rearPull = 0;
  let skid = 0;
  // How far a bike leans in the slide, in radians to its right.
  let lean = 0;
  // What really pushes it to its left, with the tyres that find their grip again.
  let pushed = 0;

  function reset() {
    lock = 0;
    kick = 0;
    amount = 0;
    held = 0;
    depth = 0;
    usedGrip = 1;
    yawRate = 0;
    wheelAngle = 0;
    sideways = 0;
    rearPull = 0;
    skid = 0;
    lean = 0;
    pushed = 0;
  }

  // How much of the handbrake is for a drift instead of for stopping, from 0 to 1.
  function getDriftShare(speed, steer) {
    const { from, to } = numbers.sliding;
    return Math.min(1, Math.abs(steer) / DRIFT_STEER) * easeBetween(from, to, speed);
  }

  // The longer a drift is held, the more it becomes a handbrake turn. Letting go or steering straight
  // ends that at once, and steering to the other side starts it again.
  function deepen({ speed, slip }, { steer, brake }, dt) {
    const share = brake * getDriftShare(Math.hypot(speed, slip), steer);
    const isSwinging = slip * steer < 0;
    held = share > 0.5 && !isSwinging ? held + dt : 0;
    const { from, to } = numbers.deep.hold;
    const wanted = easeBetween(from, to, held) * Math.min(1, Math.abs(steer));
    depth =
      wanted > depth
        ? wanted
        : lerp(depth, wanted, smoothingFactor(numbers.lockRate, dt));
  }

  // How hard a deep drift scrubs off speed, from 0 to 1. It stops while it still rolls on.
  function getScrub(speed, slip) {
    const { from, to } = numbers.deep.pace;
    return depth * easeBetween(from, to, Math.hypot(speed, slip));
  }

  // How far the nose points into the bend at full steer. Once a deep drift has lost its speed, the nose
  // waits for the way it travels to come round as well.
  function getFullAngle({ speed, slip }) {
    return lerp(numbers.angle, numbers.deep.angle, getScrub(speed, slip));
  }

  // How far the rear should be locked: to stop, and to scrub off speed in a deep drift. In any other
  // drift it has to keep spinning.
  function getWantedLock(motion, { steer, brake, throttle }) {
    if (throttle < 0) return brake;
    const share = getDriftShare(Math.hypot(motion.speed, motion.slip), steer);
    return (
      brake * lerp(1, numbers.deep.lock * getScrub(motion.speed, motion.slip), share)
    );
  }

  // How hard the tail is being kicked out, from 0 to 1, until it is as far out as it should be.
  function getWantedKick({ speed, slip }, { steer, brake }) {
    const wanted = steer * getFullAngle({ speed, slip });
    const missing = 1 - Math.atan2(slip, Math.abs(speed)) / (wanted || 1);
    const share = getDriftShare(Math.hypot(speed, slip), steer);
    // Only once, or it would lose its grip again at the slow end of a handbrake turn.
    const first = 1 - depth + getScrub(speed, slip);
    return (
      brake * share * first * easeBetween(numbers.kick.to, numbers.kick.from, missing)
    );
  }

  // Where the driver points the front wheel. His hands balance the push of the rear tyres, and add
  // what it takes to reach the angle that he steers for and to stay there.
  function getHeldWheelAngle({ speed, slip }, frontSlip, steer) {
    const { hands, mostSteerAngle } = numbers;
    const rolling = Math.max(Math.abs(speed), LEAST_ROLLING);
    const slideAngle = Math.atan2(slip, rolling);
    const pathTurn = sideways / Math.max(Math.hypot(speed, slip), LEAST_ROLLING);
    const pull =
      Math.sign(rearPull) * getSlipFor(Math.abs(rearPull), numbers) +
      hands.reach * (steer * getFullAngle({ speed, slip }) - slideAngle) -
      hands.calming * (yawRate - pathTurn);
    const wanted = clamp(pull, -hands.most, hands.most) - Math.atan2(frontSlip, rolling);
    return clamp(wanted, -mostSteerAngle, mostSteerAngle);
  }

  // How much faster the engine spins the rear wheels than they roll, in metres a second. It gives less
  // towards the usual speed, so that a slide never gets faster than that.
  function getWheelSpin({ speed, slip }, rearSlip, { throttle, steer }) {
    const ground = Math.hypot(speed, slip);
    const usual = lerp(numbers.spin.idle, numbers.spin.throttle, Math.max(0, throttle));
    // The engine pulls it out of a handbrake turn.
    const share = lerp(usual, numbers.deep.spin, depth);
    const left = clamp((usualSpeed - ground) / numbers.spin.fade, 0, 1);
    const spinning = (1 - lock) * (1 - getScrub(speed, slip));
    // With the throttle it never comes to a stop in there.
    const { most, from, to } = numbers.deep.pull;
    const pull = most * depth * Math.max(0, throttle) * easeBetween(from, to, ground);
    const spin = Math.abs(rearSlip) * share + pull;
    return spin * left * getDriftShare(ground, steer) * spinning;
  }

  // The share of the grip that he should ask of the tyres. The slower the drift, the gentler, or it
  // would turn on the spot.
  function getWantedGrip({ speed, slip }, { steer }) {
    const ground = Math.hypot(speed, slip);
    const fullGripFrom = lerp(numbers.fullGripFrom, numbers.deep.fullGripFrom, depth);
    const gentle = clamp(ground / fullGripFrom, 0, 1);
    return lerp(1, gentle, getDriftShare(ground, steer));
  }

  // Moves on by one step from `motion` with the forces of the tyres.
  function slideOn(motion, controls, dt) {
    const { speed, slip } = motion;
    const { steer, brake } = controls;
    const frontSlip = slip - toFront * yawRate;
    const rearSlip = slip + toRear * yawRate;
    wheelAngle = getHeldWheelAngle(motion, frontSlip, steer);
    const [cos, sin] = [Math.cos(wheelAngle), Math.sin(wheelAngle)];
    const frontRolling = speed * cos - frontSlip * sin;
    // He lets go of the foot brake to steer.
    const straight = 1 - Math.min(1, Math.abs(steer) / DRIFT_STEER);
    const footBrake = brake * straight * numbers.frontBraking * mass;
    // Full grip comes back bit by bit, or it would stop turning with a jerk.
    const wantedGrip = getWantedGrip(motion, controls);
    usedGrip =
      wantedGrip < usedGrip
        ? wantedGrip
        : lerp(usedGrip, wantedGrip, smoothingFactor(numbers.releaseRate, dt));
    const cornering = getTyreForce(
      { along: 0, across: speed * sin + frontSlip * cos },
      frontRolling,
      frontGrip * usedGrip,
      numbers
    );
    const front = limitForce(
      { along: -Math.sign(frontRolling) * footBrake, across: cornering.across },
      frontGrip
    );

    const rearAlong =
      speed * (lock + kick * numbers.kick.lock) -
      getWheelSpin(motion, rearSlip, controls);
    // A kicked tyre hops, and holds little in any direction.
    const rear = getTyreForce(
      { along: rearAlong, across: rearSlip },
      speed,
      rearGrip * usedGrip * lerp(1, numbers.kick.grip, kick),
      numbers
    );

    const frontAcross = front.across * cos - front.along * sin;
    const along = front.along * cos + front.across * sin + rear.along;
    const across = frontAcross + rear.across;
    yawRate += ((toRear * rear.across - toFront * frontAcross) / inertia) * dt;
    sideways = -across / mass;
    rearPull = -rear.across / (rearGrip * usedGrip);
    const { from, to } = numbers.skid;
    skid = clamp((Math.hypot(rearAlong, rearSlip) - from) / (to - from), 0, 1);
    const next = {
      speed: speed + (along / mass) * dt,
      slip: slip + (across / mass) * dt
    };
    // Without the throttle the engine only makes up for part of what the slide costs.
    const most = controls.throttle > 0 ? Infinity : Math.hypot(speed, slip);
    const share = Math.min(1, most / (Math.hypot(next.speed, next.slip) || 1));
    return { speed: next.speed * share, slip: next.slip * share };
  }

  // Tyres that find their grip again pull it round to where the nose points, without slowing it down.
  function catchSlide(motion, normal, dt) {
    if (motion.speed <= 0) return normal;
    const slip = motion.slip * (1 - smoothingFactor(numbers.catchRate, dt));
    const ground = Math.hypot(motion.speed, motion.slip);
    const kept = Math.sqrt(ground ** 2 - slip ** 2);
    // Never past its usual speed, but a vehicle that already goes faster is not held back here.
    const speed = Math.max(
      Math.min(kept + normal.speed - motion.speed, usualSpeed),
      normal.speed
    );
    return { ...normal, speed, slip };
  }

  // Call once per physics step. `motion` is how it moves now, and `normal` how it would move on with
  // tyres that hold. `controls` has `steer`, `brake` and `throttle`. Returns `normal` itself while
  // nothing slides.
  function update(motion, normal, controls, dt) {
    const { sliding, lockRate, releaseRate, stopRate = releaseRate } = numbers;
    const { brake } = controls;
    const groundSpeed = Math.hypot(motion.speed, motion.slip);
    const wanted = brake > 0 ? easeBetween(sliding.from, sliding.to, groundSpeed) : 0;
    if (amount === 0) {
      if (wanted === 0) return normal;
      yawRate = normal.yawRate;
    }
    deepen(motion, controls, dt);
    lock = lerp(lock, getWantedLock(motion, controls), smoothingFactor(lockRate, dt));
    kick = lerp(kick, getWantedKick(motion, controls), smoothingFactor(lockRate, dt));
    amount = lerp(
      amount,
      wanted,
      smoothingFactor(wanted > amount ? lockRate : brake > 0 ? stopRate : releaseRate, dt)
    );
    if (amount < LEAST_AMOUNT) {
      reset();
      return normal;
    }
    const slid = slideOn(motion, controls, dt);
    const caught = catchSlide(motion, normal, dt);
    // The tyres find their grip again bit by bit, instead of snapping it straight.
    yawRate = lerp(normal.yawRate, yawRate, amount);
    const slip = lerp(caught.slip, slid.slip, amount);
    pushed = (motion.slip - slip) / dt;
    return { speed: lerp(caught.speed, slid.speed, amount), slip, yawRate };
  }

  // The turn that throws it over or that it leans into. `turn` is that of normal driving. In a slide
  // only what the tyres hold counts, however fast the nose comes round.
  function getHeldTurn(speed, turn) {
    const held = (sideways * speed) / (speed ** 2 + 1);
    return lerp(turn, held, amount);
  }

  // The steering as it is seen, from -1 to 1. In a slide the front wheel points the way it travels.
  // `fullAngle` is how far the wheel is drawn turned at 1. For a bike at speed that is so little that a
  // slide goes well beyond 1.
  function getShownSteer(steer, fullAngle = numbers.mostSteerAngle) {
    return lerp(steer, wheelAngle / fullAngle, amount);
  }

  // Leans a bike as far as the push of its tyres needs, or it would fall over. Call once per physics
  // step after `update`, with the lean of normal driving, from which the slide starts.
  function updateLean(normalLean, dt) {
    if (amount === 0) {
      lean = normalLean;
      return;
    }
    const { most, rate } = numbers.lean;
    const balanced = clamp(Math.atan(pushed / PHYSICS.gravity), -most, most);
    lean = lerp(lean, balanced, smoothingFactor(rate, dt));
  }

  // The lean as it is seen, which goes over into that of normal driving as the tyres grip again.
  function getShownLean(normalLean) {
    return lerp(normalLean, lean, easeBetween(0, LEANING_AMOUNT, amount));
  }

  return {
    update,
    reset,
    getDriftShare,
    getHeldTurn,
    getShownSteer,
    updateLean,
    getShownLean,
    getSkid: () => skid * amount
  };
}
