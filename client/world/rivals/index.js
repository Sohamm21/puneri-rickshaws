import * as THREE from 'three';
import { RIVALS, ROOM, SMOKE } from '../../../shared/config.js';
import { unpackPlayer } from '../../../shared/moves.js';
import { countBikes } from '../../../shared/teams.js';
import { getVehicleNumbers } from '../../../shared/vehicles.js';
import { createMoveTimeline } from '../../network/moveTimeline.js';
import { createNumberPlates } from '../../rickshaw/numberPlates.js';
import { createRideHeight } from '../../rickshaw/rideHeight.js';
import { createNameLabel } from './nameLabel.js';
import { createRivalBikes } from './rivalBikes.js';
import { createRivalModel } from './rivalModel.js';

// The autos and bikes of the other players. `getRoadHeight(x, z)` is what they stand on, and `onHorn` is
// called with { id, horn, distance } when one of them sounds theirs. `onBang` gets the { state, pipeEnd,
// distance } of a bike whose silencer bangs, and `onSmoking` the driving state of an auto that drove into the smoke of
// one, with the seconds since the last frame, for as long as it suffers. The rest is for riders who fall, as for thrownRiders.js.
export function createRivals({
  getRoadHeight,
  onHorn,
  onBang,
  onSmoking,
  getGroundHeight,
  getFreeWay
}) {
  const autos = createRivalModel(ROOM.maxPlayers - 1);
  const group = new THREE.Group().add(autos.group);
  const rivals = new Map();
  // Only built for a mode with bikes.
  let bikes = null;

  // Builds the bikes. `prepare` gets their group, to show it once it can be drawn.
  async function addBikes(prepare) {
    const built = await createRivalBikes(countBikes(ROOM.maxPlayers), {
      getGroundHeight,
      getFreeWay
    });
    group.add(built.group);
    await prepare(built.group);
    bikes = built;
  }

  // The plates of an auto. They are placed by rivalModel.js, which draws the autos themselves.
  function addPlates(plate) {
    const plates = createNumberPlates(plate);
    plates.mesh.matrixAutoUpdate = false;
    // The shape does not say where it is, so it would be hidden at the wrong time.
    plates.mesh.frustumCulled = false;
    plates.mesh.visible = false;
    group.add(plates.mesh);
    return plates;
  }

  function add(id, { name, colour, plate, vehicle, horns, bangs, falls, smokes }) {
    const label = createNameLabel({ name, colour, vehicle });
    group.add(label.sprite);
    rivals.set(id, {
      label,
      plate,
      // On a bike they are part of its labels.
      plates: vehicle === 'bike' ? null : addPlates(plate),
      vehicle,
      horns,
      bangs,
      falls,
      smokes,
      // Seconds that smoke still comes out of it.
      smokingFor: 0,
      timeline: createMoveTimeline(),
      applyRideHeight: createRideHeight(getRoadHeight, getVehicleNumbers(vehicle)),
      travelled: 0,
      state: null
    });
  }

  function remove(id) {
    const { label, plates } = rivals.get(id);
    group.remove(label.sprite);
    label.dispose();
    if (plates) group.remove(plates.mesh);
    plates?.dispose();
    bikes?.release(id);
    rivals.delete(id);
  }

  // Lets the bike of a rival bang or fall over, if one of the counters has moved on. `viewer` hears it.
  function showBikeNews(rival, { id, bangs, falls, fallSide }, viewer) {
    const hasBanged = bangs !== rival.bangs;
    const hasFallen = falls !== rival.falls;
    Object.assign(rival, { bangs, falls });
    const { state } = rival;
    const bike = state && rival.vehicle === 'bike' ? bikes?.get(id, rival.plate) : null;
    if (!bike) return;
    if (hasFallen) bike.fallOver(state, fallSide);
    if (!hasBanged) return;
    bike.bang();
    const distance = Math.hypot(state.x - viewer.x, state.z - viewer.z);
    onBang({ state, pipeEnd: bike.getPipeEnd(), distance });
  }

  // Takes the latest news about everybody else, as listed by roomConnection.js and with the
  // colours of rivalColours.js. Whoever is not in
  // the list any more disappears. `now` is in seconds, and `viewer` is where the horns are heard.
  function receive(players, now, viewer) {
    const ids = new Set(players.map(({ id }) => id));
    for (const id of rivals.keys()) if (!ids.has(id)) remove(id);
    for (const player of players) {
      const { id, horn, horns, vehicle, move } = player;
      if (!rivals.has(id)) add(id, player);
      const rival = rivals.get(id);
      const state = unpackPlayer({ vehicle, ...move });
      rival.timeline.add(state, now);
      showBikeNews(rival, player, viewer);
      if (player.smokes !== rival.smokes) rival.smokingFor = SMOKE.victim.time;
      rival.smokes = player.smokes;
      if (horns === rival.horns) continue;
      rival.horns = horns;
      const distance = Math.hypot(state.x - viewer.x, state.z - viewer.z);
      onHorn({ id, horn, distance });
    }
  }

  // Moves everybody on. Call once per frame, before the traffic looks at `getStates`.
  function update(now, dt) {
    for (const rival of rivals.values()) {
      const state = rival.timeline.read(now);
      rival.travelled += state.speed * dt;
      const { travelled } = rival;
      rival.state = { ...rival.applyRideHeight(state, dt), travelled };
      if (rival.smokingFor <= 0) continue;
      rival.smokingFor -= dt;
      onSmoking(rival.state, dt);
    }
  }

  // Where everybody is now, as driving states.
  function getStates() {
    return [...rivals.values()].map(({ state }) => state).filter(Boolean);
  }

  // Draws everybody as seen by the camera, which has to be in its place already.
  function draw(camera, screenHeight, dt) {
    const { x, z } = camera.position;
    const shownAutos = [];
    const shownPlates = [];
    for (const [id, { label, plate, plates, vehicle, state }] of rivals) {
      if (!state) continue;
      label.update(state, camera, screenHeight);
      const distance = Math.hypot(state.x - x, state.z - z);
      if (vehicle === 'bike') bikes?.get(id, plate)?.update(state, distance, dt);
      if (!plates) continue;
      plates.mesh.visible = distance < RIVALS.viewDistance;
      if (!plates.mesh.visible) continue;
      shownAutos.push(state);
      shownPlates.push(plates.mesh);
    }
    autos.show(shownAutos, shownPlates);
  }

  function setNightfall(amount) {
    autos.setNightfall(amount);
    bikes?.setNightfall(amount);
  }

  return { group, addBikes, receive, update, getStates, draw, setNightfall };
}
