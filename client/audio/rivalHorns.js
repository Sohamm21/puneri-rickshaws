import { RIVALS } from '../../shared/config.js';
import { createHornRecordings, createHornSound } from './hornSound.js';

// The horns of the other players, each with a button of their own, so they can sound together.
export function createRivalHorns() {
  const recordings = createHornRecordings();
  const buttons = new Map();

  // Sounds the horn of the player `id`, quieter the more metres away they are.
  function play({ id, horn, distance }) {
    const { halfVolumeDistance, reach } = RIVALS.horn;
    if (distance > reach) return;
    if (!buttons.has(id)) buttons.set(id, createHornSound(recordings));
    buttons.get(id).play(horn, { share: 1 / (1 + distance / halfVolumeDistance) });
  }

  return { play };
}
