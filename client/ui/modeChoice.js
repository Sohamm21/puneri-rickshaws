import { MATCH, TEAMS } from '../../shared/config.js';
import { MODES } from '../../shared/modes.js';
import { createChoice } from './choice.js';

// What a mode is about, for the lobby.
const NOTES = {
  autos:
    'Everybody drives an auto. Five minutes, most money wins. Stop beside a passenger, quote a fare, and drive gently.',
  mafia: `Two random teams race to a target: ₹${TEAMS.perMember.auto} for each auto, ${TEAMS.perMember.bike} trips for each bike. After ${MATCH.length / 60} minutes the closest team wins.`
};

// The choice between the modes in the lobby. Only the host can use it, and the others see what he chose.
// `onChoice` gets the id of each new mode.
export function createModeChoice({ onChoice }) {
  const set = document.getElementById('mode-set');
  const choices = document.getElementById('modes');
  choices.append(...MODES.map((mode) => createChoice('mode', mode, null)));
  choices.addEventListener('change', ({ target }) => onChoice(target.value));

  return {
    // Shows what is chosen in a room as in roomConnection.js.
    show({ mode, hostId, myId, isReconnecting, players }) {
      const isHost = hostId === myId;
      const host = players.find(({ id }) => id === hostId);
      set.disabled = !isHost || isReconnecting;
      document.getElementById('mode-title').textContent = isHost
        ? 'What do you play?'
        : `${host?.name ?? 'The host'} chooses the game`;
      for (const input of choices.querySelectorAll('input')) {
        input.checked = input.value === mode;
      }
      document.getElementById('mode-note').textContent = NOTES[mode];
    }
  };
}
