import { createMotorbike } from '../street/motorbikeModel.js';
import { createScooter } from '../street/scooterModel.js';
import { createRiders } from './riderModel.js';

const MODELS = { scooter: createScooter, motorbike: createMotorbike };

// The two-wheeler of one of the looks in twoWheelerLooks.js, without anybody on it.
export function createEmptyTwoWheeler({ model, ...paint }) {
  return MODELS[model]({ ...paint, steering: 0, riders: null });
}

// The same with its riders, in 'near' or 'middle' detail.
export function createRiddenTwoWheeler({ model, riders, ...paint }, detail) {
  const people = createRiders(riders, detail === 'near', model);
  return MODELS[model]({ ...paint, steering: 0, riders: people }, detail);
}
