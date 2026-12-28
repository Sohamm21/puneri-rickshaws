import { PHYSICS, RICKSHAW } from '../../shared/config.js';
import { clamp, lerp } from '../../shared/math.js';

const GRAVITY = -PHYSICS.gravity;
const { wheelbase, rearWheelX, tilt: TILT } = RICKSHAW;
// It goes over around the line from the front wheel to the outer rear one. This is how much of
// something that points sideways points straight across that line.
const ACROSS_LINE = wheelbase / Math.hypot(rearWheelX, wheelbase);

// The mass of several loads { mass, height, back } together, and where its centre is.
function combineLoads(loads) {
  const mass = loads.reduce((sum, load) => sum + load.mass, 0);
  const average = (name) =>
    loads.reduce((sum, load) => sum + load[name] * load.mass, 0) / mass;
  return { mass, height: average('height'), back: average('back') };
}

// The centre of mass seen from the line that it goes over around: how far away it is, and how
// steeply above the ground, in radians. Straight above the line it would be about to fall over.
function placeCentre(loads) {
  const { mass, height, back } = combineLoads(loads);
  const inside = rearWheelX * (back / wheelbase) * ACROSS_LINE;
  return {
    mass,
    distance: Math.hypot(height, inside),
    angle: Math.atan2(height, inside)
  };
}

// Sideways acceleration that lifts the inner wheel, in metres a second squared.
export function getTippingAcceleration(loads = RICKSHAW.loads) {
  return GRAVITY / (Math.tan(placeCentre(loads).angle) * ACROSS_LINE);
}

// How much of a turn pushes the body over, in metres a second squared. `turnRate` is in radians a
// second, and the result is above 0 in a turn to the left.
export function getSidewaysAcceleration(speed, turnRate) {
  const { from, to } = TILT.heldSpeed;
  const { slow, fast } = TILT.heldShare;
  const share = lerp(slow, fast, clamp((speed - from) / (to - from), 0, 1));
  return speed * turnRate * share;
}

// Lets the rickshaw go up on two wheels when a turn throws it outwards harder than gravity holds
// it down, and fall back when it does not. `loads` are those of RICKSHAW in shared/config.js.
export function createTilt(loads = RICKSHAW.loads) {
  const { mass, distance, angle } = placeCentre(loads);
  const inertia = mass * (TILT.turningRadius ** 2 + distance ** 2);
  // Radians, above 0 when it leans to the right, and how fast that grows.
  let tilt = 0;
  let velocity = 0;

  // The driver feels it coming, and leans in and opens up the turn. Returns the share that is left.
  function getEasedShare(lean, leaning) {
    const expected = lean + leaning * TILT.driver.foresight;
    return 1 - clamp(expected * TILT.driver.caution, 0, 1);
  }

  // Call once per physics step, with what getSidewaysAcceleration returns.
  function update(acceleration, dt) {
    const side = Math.sign(tilt) || Math.sign(acceleration);
    const lean = Math.abs(tilt);
    const leaning = velocity * side;
    const thrown = acceleration * side * ACROSS_LINE * getEasedShare(lean, leaning);
    const overturning = mass * thrown * distance * Math.sin(angle + lean);
    const righting = mass * GRAVITY * distance * Math.cos(angle + lean);
    const nextLeaning = leaning + ((overturning - righting) / inertia) * dt;
    const nextLean = lean + nextLeaning * dt;
    // The wheel is on the road again. suspension.js lets the body feel that.
    const isDown = nextLean <= 0;
    tilt = isDown ? 0 : nextLean * side;
    velocity = isDown ? 0 : nextLeaning * side;
  }

  function reset() {
    tilt = 0;
    velocity = 0;
  }

  return { update, reset, get: () => tilt };
}
