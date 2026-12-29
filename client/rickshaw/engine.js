import { ENGINE, RICKSHAW } from '../../shared/config.js';
import { clamp, lerp, smoothingFactor } from '../../shared/math.js';

// From this share of its top speed it only holds that speed.
const AT_TOP = 0.97;

// The engine behind the sound: how fast it turns and how hard it pulls. It only listens to the
// driving and never changes it. `vehicle` and `engine` are the numbers of what is driven.
export function createEngine(vehicle = RICKSHAW, engine = ENGINE) {
  let gear = 0;
  let revs = engine.idleRevs;
  let load = 0;
  let shiftTime = 0;

  function reset() {
    gear = 0;
    revs = engine.idleRevs;
    load = 0;
    shiftTime = 0;
  }

  // Changes down later than up, so it does not keep jumping between two gears.
  function chooseGear(speed) {
    const { gearTopSpeeds, changeUpAt, changeDownAt } = engine;
    const previous = gear;
    while (gear < gearTopSpeeds.length - 1 && speed > gearTopSpeeds[gear] * changeUpAt) {
      gear++;
    }
    while (gear > 0 && speed < gearTopSpeeds[gear - 1] * changeDownAt) gear--;
    if (gear > previous) shiftTime = engine.shiftTime;
  }

  // Revs the wheels force on the engine. Pulling away, the clutch slips and lets it turn faster.
  function getWantedRevs(speed, isPulling) {
    const fromWheels = (speed / engine.gearTopSpeeds[gear]) * engine.topRevs;
    const least = isPulling ? engine.clutchRevs : engine.idleRevs;
    return clamp(fromWheels, least, engine.topRevs);
  }

  // How hard it pulls with the throttle open, from 1 down to `cruiseLoad`. Holding top speed takes less
  // than getting there, and forwards the last bit of speed comes slowly, so it eases off on the way.
  function getPull(speed, isReversing) {
    const { usualSpeed, maxSpeed, maxReverseSpeed } = vehicle;
    if (isReversing) return speed > maxReverseSpeed * AT_TOP ? engine.cruiseLoad : 1;
    const share = clamp((speed - usualSpeed) / (maxSpeed * AT_TOP - usualSpeed), 0, 1);
    return lerp(1, engine.cruiseLoad, share);
  }

  // `speed` is metres a second and `controls` what the driver presses. Returns { revs, load }.
  function update(speed, { throttle, brake }, dt) {
    const isPulling = !brake && throttle !== 0 && speed * throttle >= 0;
    const distancePerSecond = Math.abs(speed);
    if (speed < 0) gear = 0;
    else chooseGear(distancePerSecond);

    shiftTime = Math.max(0, shiftTime - dt);
    const pull = getPull(distancePerSecond, throttle < 0);
    // The driver lets go of the throttle while changing gear.
    const wantedLoad = isPulling && shiftTime === 0 ? pull : 0;
    load = lerp(load, wantedLoad, smoothingFactor(engine.loadResponse, dt));

    const wantedRevs = getWantedRevs(distancePerSecond, isPulling);
    const response = wantedRevs > revs ? engine.revUpResponse : engine.revDownResponse;
    revs = lerp(revs, wantedRevs, smoothingFactor(response, dt));
    return { revs, load };
  }

  return { update, reset };
}
