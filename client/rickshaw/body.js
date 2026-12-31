import { createCabin, createControls } from './cabin.js';
import { createFront } from './front.js';
import { createHood } from './hood.js';
import { mergePieces } from './pieces.js';
import { createRear } from './rear.js';

// Everything of the rickshaw that does not turn or carry writing, as one mesh for each
// material.
export function createBody(materials) {
  return mergePieces(materials, [
    ...createFront(),
    createCabin(),
    createControls(),
    ...createHood(),
    ...createRear()
  ]);
}
