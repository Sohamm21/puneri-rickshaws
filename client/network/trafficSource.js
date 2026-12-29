import { readCrash } from '../../shared/traffic/crashMessage.js';
import { getSignalColour } from '../../shared/traffic/signalTimer.js';
import { createTraffic } from '../../shared/traffic/traffic.js';
import { getNow as getClock } from './clockGuess.js';
import { createTrafficFollower } from './trafficFollower.js';

// The traffic that the page shows, to be used like the one of shared/traffic/traffic.js. It is this
// page's own while somebody drives alone, and that of the room server while `share` is on. The
// vehicles are the same objects all the time, so nobody else has to know which one it is. `options` are those
// of createTraffic.
export function createTrafficSource(road, options, getNow = getClock) {
  const own = createTraffic(road, options);
  const { vehicles } = own;
  const follower = createTrafficFollower(vehicles);
  let isShared = false;
  let { isEvening = false } = options;

  // Changes between the traffic of the room and the page's own, which then starts afresh.
  function share(isOn) {
    if (isOn === isShared) return;
    isShared = isOn;
    if (isOn) {
      follower.reset();
      return;
    }
    const fresh = createTraffic(road, { ...options, isEvening }).vehicles;
    vehicles.forEach((vehicle, i) => Object.assign(vehicle, fresh[i]));
  }

  // Lets the page's own traffic have more vehicles in the evening. The server does that for a room.
  function setEvening(isOn) {
    isEvening = isOn;
    own.setEvening(isOn);
  }

  // Takes the bytes of snapshot.js from the server, which were `delay` seconds on their way.
  function receive(bytes, delay) {
    if (isShared) follower.receive(bytes, getNow(), delay);
  }

  // Takes the numbers of crashMessage.js from the server. Returns what of it still has to be shown,
  // as { vehicle, impact, rickshaw }, or null if this page has already shown that accident.
  function receiveCrash(numbers) {
    const crash = isShared && readCrash(numbers, vehicles.length);
    if (!crash) return null;
    const vehicle = vehicles[crash.index];
    const isKnown = follower.isHeld(vehicle) || vehicle.isAway;
    if (!isKnown) crashHere(vehicle, crash.impact);
    follower.confirm(vehicle);
    return isKnown ? null : { ...crash, vehicle };
  }

  function update(dt, surroundings) {
    if (isShared) follower.update(dt, getNow());
    else own.update(dt, surroundings);
  }

  // The server lets the others hear the horn, and decides who reacts.
  function honk(rickshaw, options) {
    if (!isShared) own.honk(rickshaw, options);
  }

  // Lets a vehicle have its accident at once, also before the server knows about it.
  function crashHere(vehicle, impact) {
    own.crash(vehicle, impact);
    if (isShared) follower.hold(vehicle, getNow());
  }

  // The server decides when somebody who fell over comes back.
  function bringBack(vehicle) {
    if (!isShared) own.bringBack(vehicle);
  }

  function getSignalColours() {
    if (!isShared) return own.getSignalColours();
    return road.signals.map((_, i) => getSignalColour(follower.getTime(), i));
  }

  return {
    vehicles,
    share,
    setEvening,
    isShared: () => isShared,
    getTiming: follower.getTiming,
    receive,
    receiveCrash,
    update,
    honk,
    crash: crashHere,
    bringBack,
    clearAccidents: own.clearAccidents,
    getPlacement: own.getPlacement,
    getMainRoadTraffic: own.getMainRoadTraffic,
    getSignalColours
  };
}
