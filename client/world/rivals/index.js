import * as THREE from 'three';
import { BIKE, RIVALS, ROOM, SMOKE } from '../../../shared/config.js';
import { unpackPlayer } from '../../../shared/moves.js';
import { countBikes } from '../../../shared/teams.js';
import { cleanLook } from '../../../shared/looks.js';
import { getLyingFootprint, isFlat } from '../../../shared/lyingBike.js';
import { createBrakeLight } from '../../../shared/traffic/brakeLight.js';
import { getVehicleNumbers } from '../../../shared/vehicles.js';
import { createMoveTimeline } from '../../network/moveTimeline.js';
import { createBackText } from '../../rickshaw/backText.js';
import { createNumberPlates } from '../../rickshaw/numberPlates.js';
import { createRideHeight } from '../../rickshaw/rideHeight.js';
import { createUpperBeamFlash } from '../upperBeamFlash.js';
import { createLead } from './lead.js';
import { createNameLabel } from './nameLabel.js';
import { createRivalBikes } from './rivalBikes.js';
import { createRivalBumps } from './rivalBumps.js';
import { createRivalModel } from './rivalModel.js';

// The autos and bikes of the other players. `getRoadHeight(x, z)` is what they stand on, and `onHorn` is
// called with { id, horn, distance } when one of them sounds theirs. `onBang` gets the { state, pipeEnd,
// distance } of a bike whose silencer bangs, and `onSmoking` the driving state of an auto that drove into the smoke of
// one, with the seconds since the last frame, for as long as it suffers. `onSpit` gets { getState, distance } when the
// driver of an auto spits, where the first returns how the auto is drawn, and `onFlash` the
// { distance } of one who flashes their upper beam. The rest is for riders who fall, as for thrownRiders.js.
export function createRivals({
  getRoadHeight,
  onHorn,
  onBang,
  onSmoking,
  onSpit,
  onFlash,
  getGroundHeight,
  getFreeWay
}) {
  const autos = createRivalModel(ROOM.maxPlayers - 1);
  const group = new THREE.Group().add(autos.group);
  const rivals = new Map();
  // Only built for a mode with bikes.
  let bikes = null;
  // The player's own vehicle, as a driving state.
  let ownVehicle = null;
  // Whose upper beam is on in this picture, as for upperBeams.js.
  let flashing = [];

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

  // The plates of an auto and the text on its back. They are placed by rivalModel.js, which draws the autos themselves.
  function addSigns(plate) {
    const plates = createNumberPlates(plate);
    const text = createBackText();
    const root = new THREE.Group().add(plates.mesh, text.mesh);
    root.matrixAutoUpdate = false;
    root.visible = false;
    // Their shapes do not say where they are, so they would be hidden at the wrong time.
    for (const { mesh } of [plates, text]) mesh.frustumCulled = false;
    group.add(root);
    return {
      root,
      setLook(look) {
        plates.setLook(look);
        text.setLook(look);
      },
      dispose() {
        plates.dispose();
        text.dispose();
      }
    };
  }

  // Gives a rival the look that they have chosen, if it is another one than before.
  function dress(id, rival, look) {
    if (rival.sentLook === look && rival.look) return;
    rival.sentLook = look;
    rival.look = cleanLook(look);
    rival.signs?.setLook(rival.look);
    if (rival.signs) autos.prepare(rival.look.auto);
    bikes?.dress(id, rival.look);
  }

  // Builds what a look of shared/looks.js needs before it is first seen. Returns whether something was new.
  function prepareLook(look) {
    const chosen = cleanLook(look);
    const isNewAuto = autos.prepare(chosen.auto);
    return bikes?.prepare(chosen) || isNewAuto;
  }

  function add(id, player) {
    const { name, colour, plate, vehicle } = player;
    const { horns, bangs, falls, smokes, spits, flashes } = player;
    const label = createNameLabel({ name, colour, vehicle });
    group.add(label.sprite);
    rivals.set(id, {
      label,
      plate,
      // On a bike they are part of its labels.
      signs: vehicle === 'bike' ? null : addSigns(plate),
      // As it came, to see whether it is another one, and tidied up. See dress.
      sentLook: null,
      look: null,
      vehicle,
      horns,
      bangs,
      falls,
      smokes,
      spits,
      flashes,
      upperBeam: createUpperBeamFlash(),
      // Seconds that smoke still comes out of it.
      smokingFor: 0,
      // Seconds since their bike fell over.
      sinceFall: Infinity,
      // The fall that is to be shown next, as { side, left } with the seconds until then, or null.
      nextFall: null,
      // The side that it lies on, 1 for its right and -1 for its left.
      fallSide: 1,
      timeline: createMoveTimeline(),
      lead: createLead(),
      bumps: createRivalBumps(vehicle),
      // Nobody sends their pedals, so it is guessed from the speed.
      readBrake: createBrakeLight(),
      applyRideHeight: createRideHeight(getRoadHeight, getVehicleNumbers(vehicle)),
      travelled: 0,
      state: null
    });
  }

  function remove(id) {
    const { label, signs } = rivals.get(id);
    group.remove(label.sprite);
    label.dispose();
    if (signs) group.remove(signs.root);
    signs?.dispose();
    bikes?.release(id);
    rivals.delete(id);
  }

  // Lets the bike of a rival go over, once whatever hit it is drawn there as well.
  function showFall(id, rival, dt) {
    if (!rival.nextFall) return;
    rival.nextFall.left -= dt;
    if (rival.nextFall.left > 0) return;
    const { side } = rival.nextFall;
    Object.assign(rival, { nextFall: null, sinceFall: 0, fallSide: side });
    if (rival.vehicle === 'bike') bikes?.get(id, rival)?.fallOver(rival.state, side);
  }

  // Lets the bike of a rival bang, or notes that it fell, if one of the counters has moved on. `viewer` hears it.
  function showBikeNews(rival, { id, bangs, falls, fallSide }, viewer) {
    const hasBanged = bangs !== rival.bangs;
    const hasFallen = falls !== rival.falls;
    Object.assign(rival, { bangs, falls });
    const { state } = rival;
    // Everybody is drawn a moment late, and the news of a fall is not.
    if (hasFallen) rival.nextFall = { side: fallSide, left: rival.lead.getBehind() };
    const bike = state && rival.vehicle === 'bike' ? bikes?.get(id, rival) : null;
    if (!bike || !hasBanged) return;
    bike.bang();
    const distance = Math.hypot(state.x - viewer.x, state.z - viewer.z);
    onBang({ state, pipeEnd: bike.getPipeEnd(), distance });
  }

  // Lets the driver of an auto spit, if the counter has moved on.
  function showSpit(rival, { spits }, viewer) {
    if (spits === rival.spits) return;
    rival.spits = spits;
    const getState = () => rival.state;
    const state = getState();
    if (!state) return;
    onSpit({ getState, distance: Math.hypot(state.x - viewer.x, state.z - viewer.z) });
  }

  // Lets a rival flash their upper beam, if the counter has moved on.
  function showFlash(rival, { flashes }, viewer) {
    if (flashes === rival.flashes) return;
    rival.flashes = flashes;
    rival.upperBeam.start();
    const { state } = rival;
    if (!state) return;
    onFlash({ distance: Math.hypot(state.x - viewer.x, state.z - viewer.z) });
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
      dress(id, rival, player.look);
      const state = unpackPlayer({ vehicle, ...move });
      rival.timeline.add(state, now);
      showBikeNews(rival, player, viewer);
      showSpit(rival, player, viewer);
      showFlash(rival, player, viewer);
      if (player.smokes !== rival.smokes) rival.smokingFor = SMOKE.victim.time;
      rival.smokes = player.smokes;
      if (horns === rival.horns) continue;
      rival.horns = horns;
      const distance = Math.hypot(state.x - viewer.x, state.z - viewer.z);
      onHorn({ id, horn, distance });
    }
  }

  // Everybody who lies on the road beside a bike, as { x, z, direction }.
  const getPeopleOnRoad = () => bikes?.getPeopleOnRoad() ?? [];

  // The bikes of the others that lie there, for suspension.js.
  function getLyingBikes() {
    return [...rivals.values()]
      .filter(({ state, sinceFall }) => state && isFlat(sinceFall))
      .map(({ state, lead, fallSide }) => ({
        ...getLyingFootprint(state, fallSide),
        velocity: lead.getVelocity(),
        isBike: true
      }));
  }

  // Moves everybody on. Call once per frame, before the traffic looks at `getStates`. `viewer` is the driving state of
  // the player, and `lies` is what lies on the road beside the bikes of the others and their riders, as for suspension.js.
  function update(now, dt, viewer, lies = []) {
    ownVehicle = viewer;
    const allLying = [...lies, ...getLyingBikes(), ...getPeopleOnRoad()];
    for (const [id, rival] of rivals) {
      const heard = rival.timeline.read(now);
      const distance = Math.hypot(heard.x - viewer.x, heard.z - viewer.z);
      const state = rival.lead.apply(heard, distance, dt);
      rival.sinceFall += dt;
      rival.travelled += state.speed * dt;
      const { travelled } = rival;
      rival.state = { ...rival.applyRideHeight(state, dt), travelled };
      const isDown = rival.sinceFall < BIKE.fall.downTime;
      const bump = rival.bumps.update(state, isDown ? [] : allLying, dt);
      rival.state.bump = isDown ? null : bump;
      rival.state.isBraking = rival.readBrake(heard.speed, dt) && !isDown;
      showFall(id, rival, dt);
      rival.upperBeam.update(dt);
      if (isDown) rival.upperBeam.stop();
      if (rival.smokingFor <= 0) continue;
      rival.smokingFor -= dt;
      onSmoking(rival.state, dt);
    }
  }

  // Where everybody is now, as driving states.
  function getStates() {
    return [...rivals.values()].map(({ state }) => state).filter(Boolean);
  }

  // Everybody as { id, vehicle, state, velocity, fallSide, isSolid, isLying, isFlat, hasJustFallen }. A bike that has fallen is
  // not solid for a while: it cannot be hit like one that stands.
  function getBodies() {
    const { downTime, protectedTime } = BIKE.fall;
    return [...rivals]
      .filter(([, { state }]) => state)
      .map(([id, { vehicle, state, lead, sinceFall, fallSide }]) => ({
        id,
        vehicle,
        state,
        velocity: lead.getVelocity(),
        fallSide,
        isLying: sinceFall < downTime,
        isFlat: isFlat(sinceFall),
        isSolid: sinceFall > downTime + protectedTime,
        hasJustFallen: sinceFall < RIVALS.lead.newsTime
      }));
  }

  // A crash with the player has given this one a new `velocity` { x, z }, and the news of it takes a moment.
  function knock(id, velocity) {
    rivals.get(id)?.lead.knock(velocity);
  }

  // The vehicles that the people of the rival `id` cannot go through once they have come off their bike.
  function getBoxes(id) {
    const others = [...rivals].filter(([other, { state }]) => other !== id && state);
    return [ownVehicle, ...others.map(([, { state }]) => state)];
  }

  // Draws everybody as seen by the camera, which has to be in its place already.
  function draw(camera, screenHeight, dt) {
    const { x, z } = camera.position;
    const shownAutos = [];
    const shownSigns = [];
    const flashingAutos = [];
    flashing = [];
    for (const [id, rival] of rivals) {
      const { label, signs, vehicle, state, look } = rival;
      if (!state) continue;
      label.update(state, camera, screenHeight);
      const distance = Math.hypot(state.x - x, state.z - z);
      const strength = rival.upperBeam.getStrength();
      const flash = { yaw: state.yaw, roadHeight: state.y, strength };
      if (vehicle === 'bike') {
        const bike = bikes?.get(id, rival);
        bike?.update(state, distance, dt, getBoxes(id));
        if (bike && strength > 0) flashing.push({ ...flash, ...bike.getHeadlamps() });
      }
      if (!signs) continue;
      signs.root.visible = distance < RIVALS.viewDistance;
      if (!signs.root.visible) continue;
      if (strength > 0) flashingAutos.push({ ...flash, index: shownAutos.length });
      shownAutos.push({ ...state, look: look.auto });
      shownSigns.push(signs.root);
    }
    autos.show(shownAutos, shownSigns);
    for (const { index, ...flash } of flashingAutos)
      flashing.push({ ...flash, lamps: autos.getHeadlamps(index) });
  }

  function setNightfall(amount) {
    autos.setNightfall(amount);
    bikes?.setNightfall(amount);
  }

  return {
    group,
    addBikes,
    prepareLook,
    receive,
    update,
    getStates,
    getBodies,
    getPeopleOnRoad,
    knock,
    draw,
    // After draw.
    getFlashing: () => flashing,
    setNightfall
  };
}
