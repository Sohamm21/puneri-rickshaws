import { ROOM } from '../../shared/config.js';
import { HORNS } from '../../shared/horns.js';
import { cleanCode, cleanName } from '../../shared/room.js';
import { RANDOM_TIME } from '../timeSettings.js';

const TIME_CHOICES = [
  { id: RANDOM_TIME, name: 'Random' },
  { id: 'day', name: 'Day' },
  { id: 'golden', name: 'Golden' },
  { id: 'blue', name: 'Blue' }
];

const find = (id) => document.getElementById(id);

// One of a `group` to choose from, as a radio button that looks like a push button.
function createChoice(group, { id, name }, chosen) {
  const label = document.createElement('label');
  label.className = 'choice';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = group;
  input.value = id;
  input.checked = id === chosen;
  label.append(input, name);
  return label;
}

// The landing page: name, horn, and ways to start. `player` fills in the last visit's choices.
// The actions get { name, horn }, and `onJoin` also gets the room code first. `timeChoice` is one of
// TIME_CHOICES, and `onTimeChoice` gets each new one at once, so the street behind can show it.
export function createHomeScreen({
  player,
  timeChoice,
  invitedTo,
  onOpen,
  onJoin,
  onAlone,
  onHorn,
  onTimeChoice
}) {
  const screen = find('home');
  const nameInput = find('player-name');
  const codeInput = find('room-code');
  const nameError = find('name-error');
  const roomError = find('room-error');
  const buttons = [...screen.querySelectorAll('button')];

  nameInput.value = player.name;
  nameInput.maxLength = ROOM.maxNameLength;
  codeInput.value = cleanCode(invitedTo);
  find('horns').append(...HORNS.map((horn) => createChoice('horn', horn, player.horn)));
  find('times').append(
    ...TIME_CHOICES.map((time) => createChoice('time', time, timeChoice))
  );

  const getHorn = () => screen.querySelector('input[name="horn"]:checked').value;

  // Puts a message under the field it is about, and takes the player there.
  function showProblem(output, input, message) {
    output.textContent = message;
    input.setAttribute('aria-invalid', String(message !== ''));
    if (message) input.focus();
  }

  function clearProblems() {
    showProblem(nameError, nameInput, '');
    showProblem(roomError, codeInput, '');
  }

  // Returns the player's choices, or null after asking for the missing name.
  function readPlayer() {
    clearProblems();
    const name = cleanName(nameInput.value);
    if (name) return { name, horn: getHorn() };
    showProblem(nameError, nameInput, 'Enter your name first.');
    return null;
  }

  // Reacts to a click, a tap or the arrow keys, also on the horn that is already chosen.
  find('horns').addEventListener('click', ({ target }) => {
    if (target.matches('input')) onHorn(target.value);
  });
  // Also when random is pressed again, which picks another one.
  find('times').addEventListener('click', ({ target }) => {
    if (target.matches('input')) onTimeChoice(target.value);
  });
  codeInput.addEventListener('input', () => {
    codeInput.value = cleanCode(codeInput.value);
    showProblem(roomError, codeInput, '');
  });
  nameInput.addEventListener('input', () => showProblem(nameError, nameInput, ''));

  find('open-room').addEventListener('click', () => {
    const chosen = readPlayer();
    if (chosen) onOpen(chosen);
  });
  find('drive-alone').addEventListener('click', () => {
    clearProblems();
    onAlone({ name: cleanName(nameInput.value), horn: getHorn() });
  });
  find('join-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const chosen = readPlayer();
    if (!chosen) return;
    if (codeInput.value.length < ROOM.codeLength) {
      const message = `Enter the ${ROOM.codeLength} letters your friend sent you.`;
      showProblem(roomError, codeInput, message);
      return;
    }
    onJoin(codeInput.value, chosen);
  });

  return {
    setVisible: (isVisible) => (screen.hidden = !isVisible),
    // Nothing can be pressed twice while the server is being asked.
    setBusy(isBusy) {
      screen.setAttribute('aria-busy', String(isBusy));
      for (const button of buttons) button.disabled = isBusy;
    },
    showRoomProblem: (message) => (roomError.textContent = message)
  };
}
