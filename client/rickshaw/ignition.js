import { IGNITION } from '../../shared/config.js';
import { lerp } from '../../shared/math.js';

// Starting the engine, which takes a few seconds before the rickshaw can move. `onStarted` is
// called when the engine runs. `ignition` says how long that takes, as IGNITION does.
export function createIgnition(onStarted, ignition = IGNITION) {
  let time = 0;
  let isCranking = false;

  function start() {
    time = 0;
    isCranking = true;
  }

  // Gives up, for a driver who leaves before the engine runs.
  function cancel() {
    isCranking = false;
  }

  function update(dt) {
    if (!isCranking) return;
    time += dt;
    if (time < ignition.length) return;
    isCranking = false;
    onStarted();
  }

  // How hard the engine smokes: one cough after another, each thicker than the last.
  function getSmoke() {
    if (!isCranking) return 0;
    const cough = (1 - Math.cos((time / ignition.coughGap) * Math.PI * 2)) / 2;
    return cough * lerp(ignition.firstCough, ignition.lastCough, time / ignition.length);
  }

  return { start, cancel, update, getSmoke, isCranking: () => isCranking };
}
