import { MATCH } from '../../shared/config.js';
import { describeEvent } from './matchLines.js';

const MESSAGE_TIME = 4000;
// Moods from which on the face looks happy, or at least calm.
const FACES = [
  { from: 70, name: 'happy' },
  { from: 40, name: 'calm' },
  { from: 0, name: 'angry' }
];
const find = (id) => document.getElementById(id);

// Seconds as they stand on the clock.
export function formatTime(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// Changes a text only if it is different, because this happens many times a second.
function setText(id, text) {
  const element = find(id);
  if (element.textContent !== text) element.textContent = text;
}

// What a driver sees of the match: the clock, the money, where to go, the passenger on board, who is
// ahead and short messages.
export function createMatchHud() {
  const hud = find('hud');
  const message = find('hud-message');
  let messageTimer = null;

  // Shows a view of shared/match/match.js to the player `myId`.
  function show({ players, trip }, myId) {
    const me = players.find(({ id }) => id === myId);
    setText('hud-money', `₹${me?.money ?? 0}`);
    const ranking = find('hud-ranking');
    // Alone there is nobody to compare with.
    ranking.hidden = players.length < 2;
    ranking.replaceChildren(
      ...players.map(({ id, name, money, rank }) => {
        const line = document.createElement('li');
        if (id === myId) line.className = 'is-me';
        for (const text of [rank, name, `₹${money}`]) {
          const part = document.createElement('span');
          part.textContent = text;
          line.append(part);
        }
        return line;
      })
    );
    find('hud-trip').hidden = !trip;
    if (!trip) return;
    setText('hud-fare', `₹${trip.amount}`);
    const face = FACES.find(({ from }) => trip.mood >= from).name;
    find('hud-mood').dataset.face = face;
    find('hud-mood').setAttribute('aria-label', `Passenger: ${face}`);
    find('hud-mood-bar').style.width = `${trip.mood}%`;
  }

  // Shows the clock, and the way of wayFinder.js with what is there, or null.
  function update(timeLeft, way, label) {
    setText('hud-clock', formatTime(timeLeft));
    hud.classList.toggle('is-rush', timeLeft <= MATCH.rushLength);
    find('hud-way').hidden = !way;
    if (!way) return;
    find('hud-arrow').style.transform = `rotate(${way.turn}rad)`;
    setText('hud-place', label);
    setText(
      'hud-distance',
      way.isThere ? 'Stop here' : `${way.kilometres.toFixed(1)} km`
    );
  }

  // Shows what has just happened for a few seconds.
  function tell(event) {
    message.textContent = describeEvent(event);
    message.dataset.type = event.type;
    message.hidden = false;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => (message.hidden = true), MESSAGE_TIME);
  }

  function setVisible(isVisible) {
    hud.hidden = !isVisible;
    if (isVisible) return;
    message.hidden = true;
    clearTimeout(messageTimer);
  }

  return { show, update, tell, setVisible };
}
