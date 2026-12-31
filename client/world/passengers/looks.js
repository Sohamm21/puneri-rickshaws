import { createLook } from '../../../shared/people/personLook.js';
import { createRandom } from '../../../shared/random.js';
import { PERSON_KINDS } from '../street/personModel.js';

// Which of PERSON_KINDS each kind of passenger looks like, at the kerb and on a bike.
export const PASSENGER_LOOKS = {
  kaku: PERSON_KINDS.find(({ isSaree }) => isSaree),
  office: PERSON_KINDS.find(({ hasPocket }) => hasPocket),
  tourist: PERSON_KINDS.find(({ isWoman, hasBackpack }) => isWoman && hasBackpack)
};

// Whether passengers of a kind are women.
export const isWomanKind = (kind) => Boolean(PASSENGER_LOOKS[kind]?.isWoman);

// Clothes, skin and build of the passenger numbered `id`, as from personLook.js. Always the same for
// the same passenger, wherever they are drawn.
export function getPassengerLook(id) {
  return { ...createLook(createRandom(id)), isOnPhone: false };
}
