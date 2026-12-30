import { ROOM } from '../../shared/config.js';
import { cleanCode, cleanName } from '../../shared/room.js';
import { RANDOM_TIME } from '../timeSettings.js';
import { createChoice } from './choice.js';
import { createGarage } from './garageScreen.js';

const TIME_CHOICES = [
  { id: 'day', name: 'Day' },
  { id: 'golden', name: 'Sunset' },
  { id: 'blue', name: 'Night' },
  { id: RANDOM_TIME, name: 'Random' }
];

// What phones paint around the page: the sky of the drawing here, and black in the game.
const BAR_COLOURS = { home: '#cfe0e6', game: '#16140f' };

const find = (id) => document.getElementById(id);

// Scrolls just far enough to show an element, because a small phone cannot show the whole page.
const reveal = (element) => element.scrollIntoView({ block: 'nearest' });

// Shows the drawing behind the menu once all of its pictures are there, instead of one after the other.
async function showPoster(poster) {
  const pictures = [...poster.querySelectorAll('img')];
  // A picture that is missing must not hide the others.
  await Promise.allSettled(pictures.map((picture) => picture.decode()));
  poster.classList.add('is-ready');
}

// The landing page: name, time of day, the way to the garage, and ways to start. `player` fills in the last visit's
// choices. The actions get { name, plate, horn, vehicle, look }, and `onJoin` also gets the room code first. `onChange`
// gets any part of these as soon as it changes. `timeChoice` is one of TIME_CHOICES, and `onTimeChoice` gets each new
// one at once, so the street can get ready for it.
// `onVehicleChoice` does the same with the vehicle for practising, which can be chosen beside its button and in the garage.
// `invitedTo` is the code in the invite link, which may be incomplete, or null without one.
export function createHomeScreen({
  player,
  timeChoice,
  invitedTo,
  onOpen,
  onJoin,
  onStopWaiting,
  onAlone,
  onChange,
  onHorn,
  onTimeChoice,
  onVehicleChoice
}) {
  const screen = find('home');
  const barColour = document.querySelector('meta[name="theme-color"]');
  const nameInput = find('player-name');
  const codeInput = find('room-code');
  const joinForm = find('join-form');
  const nameError = find('name-error');
  const roomError = find('room-error');
  const waitNote = find('room-wait');
  const stopButton = find('stop-waiting');
  const aloneButton = find('drive-alone');
  const buttons = [...screen.querySelectorAll('button')].filter(
    (button) => button !== stopButton
  );

  showPoster(screen.querySelector('.poster'));
  nameInput.value = player.name;
  nameInput.maxLength = ROOM.maxNameLength;
  codeInput.value = invitedTo ?? '';
  if (invitedTo !== null && invitedTo.length < ROOM.codeLength) {
    roomError.textContent =
      'This invite link is not complete. Ask your friend for the room code.';
  }
  const garage = createGarage({ player, onChange, onHorn, onVehicleChoice });
  find('times').append(
    ...TIME_CHOICES.map((time) => createChoice('time', time, timeChoice))
  );

  // Makes joining the main button once a whole code is there.
  function showWhetherReady() {
    joinForm.classList.toggle('is-ready', codeInput.value.length === ROOM.codeLength);
  }
  showWhetherReady();
  // Whoever comes through a link finds joining first.
  joinForm.classList.toggle('is-invited', joinForm.classList.contains('is-ready'));

  // Puts a message under the field it is about, and takes the player there.
  function showProblem(output, input, message) {
    output.textContent = message;
    input.setAttribute('aria-invalid', String(message !== ''));
    if (!message) return;
    input.focus();
    reveal(output);
  }

  function clearProblems() {
    showProblem(nameError, nameInput, '');
    showProblem(roomError, codeInput, '');
  }

  // Returns the player's choices, or null after asking for the missing name.
  function readPlayer() {
    clearProblems();
    const name = cleanName(nameInput.value);
    if (name) return { name, ...garage.getChoices() };
    showProblem(nameError, nameInput, 'Enter your name first.');
    return null;
  }

  // Also when random is pressed again, which picks another one.
  find('times').addEventListener('click', ({ target }) => {
    if (target.matches('input')) onTimeChoice(target.value);
  });
  codeInput.addEventListener('input', () => {
    codeInput.value = cleanCode(codeInput.value);
    showWhetherReady();
    showProblem(roomError, codeInput, '');
  });
  nameInput.addEventListener('input', () => showProblem(nameError, nameInput, ''));
  // Some keyboards on phones ignore the longest length while they suggest words.
  nameInput.addEventListener('change', () => {
    nameInput.value = cleanName(nameInput.value);
    onChange({ name: nameInput.value });
  });

  find('open-room').addEventListener('click', () => {
    const chosen = readPlayer();
    if (chosen) onOpen(chosen);
  });
  stopButton.addEventListener('click', onStopWaiting);
  aloneButton.addEventListener('click', () => {
    clearProblems();
    onAlone({ name: cleanName(nameInput.value), ...garage.getChoices() });
  });
  joinForm.addEventListener('submit', (event) => {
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
    setVisible(isVisible) {
      screen.hidden = !isVisible;
      barColour.content = isVisible ? BAR_COLOURS.home : BAR_COLOURS.game;
    },
    // Says what the player is waiting for, or ends the wait without a message. Nothing can be
    // pressed twice in the meantime.
    setWaiting(message) {
      const isWaiting = Boolean(message);
      if (isWaiting) clearProblems();
      waitNote.textContent = message ?? '';
      stopButton.hidden = !isWaiting;
      aloneButton.hidden = isWaiting;
      for (const button of buttons) button.disabled = isWaiting;
      if (isWaiting) reveal(stopButton);
    },
    showCode: (code) => (codeInput.value = code),
    showRoomProblem(message) {
      roomError.textContent = message;
      reveal(roomError);
    }
  };
}
