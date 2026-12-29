// What friends can play in a room, as { id, name }.
export const MODES = [
  { id: 'autos', name: 'Autos' },
  { id: 'mafia', name: 'Bike vs Auto Mafia' }
];
export const DEFAULT_MODE = 'autos';

// Whether a room can be set to this. Anything may come in here.
export function isMode(id) {
  return MODES.some((mode) => mode.id === id);
}

// The id of a mode, or the default one for anything else.
export function cleanMode(id) {
  return isMode(id) ? id : DEFAULT_MODE;
}

// Whether the mode has teams on different vehicles.
export function hasTeams(id) {
  return id === 'mafia';
}
