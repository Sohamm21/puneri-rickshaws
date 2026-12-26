import { PEOPLE } from '../../../shared/config.js';

// Clothes, skin and build, each picked by a number from 0 to 1.
export function createLook(random) {
  return {
    look: random(),
    shade: random(),
    pattern: random(),
    skinTone: random(),
    height: 0.93 + random() * 0.12,
    build: 0.92 + random() * 0.22,
    isOnPhone: random() < PEOPLE.phoneShare
  };
}
