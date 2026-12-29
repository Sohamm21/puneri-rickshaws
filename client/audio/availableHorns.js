import { DEFAULT_HORN, HORNS } from '../../shared/horns.js';

// The horns that can be chosen here. The page online leaves out those whose recordings it does not have.
export const AVAILABLE_HORNS = listAvailableHorns(import.meta.env.DEV);

// The horns to choose from. `hasAll` is whether this is the computer with all the recordings.
export function listAvailableHorns(hasAll) {
  return HORNS.filter(({ isPrivate }) => hasAll || !isPrivate);
}

// Falls back to the usual horn for one that is not among `horns`.
export function pickHorn(id, horns = AVAILABLE_HORNS) {
  return horns.some((horn) => horn.id === id) ? id : DEFAULT_HORN;
}
