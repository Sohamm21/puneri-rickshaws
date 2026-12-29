import { hasTeams } from '../../shared/modes.js';

const TEAM_NAMES = { auto: 'Autos', bike: 'Bikes' };

// The teams of a match for the loading screen, the player's own first, as { title, names }. `room` is as in
// roomConnection.js, or null. The list is empty without teams.
export function describeTeams(room) {
  if (!room || !hasTeams(room.mode)) return [];
  const me = room.players.find(({ id }) => id === room.myId);
  if (!me) return [];
  const nameTeam = (vehicle) =>
    room.players
      .filter((player) => player.vehicle === vehicle)
      .map(({ id, name }) => (id === room.myId ? 'You' : name))
      .join(', ');
  const other = me.vehicle === 'bike' ? 'auto' : 'bike';
  return [
    { title: `Your team: ${TEAM_NAMES[me.vehicle]}`, names: nameTeam(me.vehicle) },
    { title: `Against: ${TEAM_NAMES[other]}`, names: nameTeam(other) || 'Nobody left' }
  ];
}
