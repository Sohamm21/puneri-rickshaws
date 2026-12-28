import * as THREE from 'three';
import { RIVALS, ROOM } from '../../../shared/config.js';
import { unpackMove } from '../../../shared/moves.js';
import { createMoveTimeline } from '../../network/moveTimeline.js';
import { createRideHeight } from '../../rickshaw/rideHeight.js';
import { createNameLabel } from './nameLabel.js';
import { createRivalModel } from './rivalModel.js';

// The rickshaws of the other players. `getRoadHeight(x, z)` is what they stand on, and `onHorn` is
// called with { id, horn, distance } when one of them sounds theirs.
export function createRivals({ getRoadHeight, onHorn }) {
  const model = createRivalModel(ROOM.maxPlayers - 1);
  const group = new THREE.Group().add(model.group);
  const rivals = new Map();

  function add(id, { name, horns }) {
    const label = createNameLabel(name);
    group.add(label.sprite);
    rivals.set(id, {
      label,
      horns,
      timeline: createMoveTimeline(),
      applyRideHeight: createRideHeight(getRoadHeight),
      travelled: 0,
      state: null
    });
  }

  function remove(id) {
    const { label } = rivals.get(id);
    group.remove(label.sprite);
    label.dispose();
    rivals.delete(id);
  }

  // Takes the latest news about everybody else, as listed by roomConnection.js. Whoever is not in
  // the list any more disappears. `now` is in seconds, and `viewer` is where the horns are heard.
  function receive(players, now, viewer) {
    const ids = new Set(players.map(({ id }) => id));
    for (const id of rivals.keys()) if (!ids.has(id)) remove(id);
    for (const player of players) {
      const { id, horn, horns, move } = player;
      if (!rivals.has(id)) add(id, player);
      const rival = rivals.get(id);
      const state = unpackMove(move);
      rival.timeline.add(state, now);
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
    }
  }

  // Where everybody is now, as driving states.
  function getStates() {
    return [...rivals.values()].map(({ state }) => state).filter(Boolean);
  }

  // Draws everybody as seen by the camera, which has to be in its place already.
  function draw(camera, screenHeight) {
    for (const { label, state } of rivals.values()) {
      if (state) label.update(state, camera, screenHeight);
    }
    const { x, z } = camera.position;
    model.show(
      getStates().filter(
        (state) => Math.hypot(state.x - x, state.z - z) < RIVALS.viewDistance
      )
    );
  }

  return { group, receive, update, getStates, draw, setNightfall: model.setNightfall };
}
