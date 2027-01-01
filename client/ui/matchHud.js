import { MATCH } from '../../shared/config.js';
import { setText } from './boardParts.js';
import { createCountdownOverlay } from './countdownOverlay.js';
import { formatTime } from './formatTime.js';
import { createGoalBoard } from './goalBoard.js';
import { describeEvent } from './matchLines.js';
import { createRankingBoard } from './rankingBoard.js';
import { describeNews } from './roomNews.js';
import { createTeamBoard } from './teamBoard.js';
import { describeOwnPart } from './teamNames.js';

const MESSAGE_TIME = 4000;
// Nobody waits for these, so they stay a little longer.
const NEWS_TIME = 5000;
// Moods from which on the face looks happy, or at least calm.
const FACES = [
  { from: 70, name: 'happy' },
  { from: 40, name: 'calm' },
  { from: 0, name: 'angry' }
];
const find = (id) => document.getElementById(id);

// What a driver sees of the match: the clock, the money, the passenger on board, who is ahead and
// short messages. Where to go is on the mini map.
export function createMatchHud() {
  const hud = find('hud');
  const message = find('hud-message');
  const newsLine = find('hud-news');
  const showTeams = createTeamBoard();
  const showRanking = createRankingBoard();
  const showGoal = createGoalBoard();
  const packets = [...find('hud-gutka').children];
  const countdown = createCountdownOverlay();
  let messageTimer = null;
  let newsTimer = null;

  // Shows a view of shared/match/match.js to the player `myId`.
  function show(view, myId) {
    const { players, trip, teams, spits } = view;
    const me = players.find(({ id }) => id === myId);
    // With teams, bikers are not after the money.
    setText(
      find('hud-money'),
      teams && me ? describeOwnPart(me.vehicle, me) : `₹${me?.money ?? 0}`
    );
    find('hud-gutka').hidden = spits === undefined;
    find('hud-gutka').setAttribute('aria-label', `Gutka: ${spits}`);
    packets.forEach((packet, i) => packet.classList.toggle('is-full', i < spits));
    showTeams(view, myId);
    showRanking(view, myId);
    showGoal(view);
    find('hud-trip').hidden = !trip;
    if (!trip) return;
    setText(find('hud-fare'), `₹${trip.amount}`);
    const face = FACES.find(({ from }) => trip.mood >= from).name;
    find('hud-mood').dataset.face = face;
    find('hud-mood').setAttribute('aria-label', `Passenger: ${face}`);
    find('hud-mood-bar').style.width = `${trip.mood}%`;
  }

  // Shows the clock of a match that lasts `length` seconds. It stands still until every engine runs.
  function update(timeLeft, length = MATCH.length) {
    setText(find('hud-clock'), formatTime(Math.min(timeLeft, length)));
    hud.classList.toggle('is-rush', timeLeft <= MATCH.rushLength);
  }

  // Shows what has just happened for a few seconds.
  function tell(event) {
    message.textContent = describeEvent(event);
    message.dataset.type = event.type;
    message.hidden = false;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => (message.hidden = true), MESSAGE_TIME);
  }

  // Shows for a few seconds what has happened to somebody else in the room.
  function announce(event) {
    const words = describeNews(event);
    if (!words) return;
    newsLine.textContent = words;
    newsLine.hidden = false;
    clearTimeout(newsTimer);
    newsTimer = setTimeout(() => (newsLine.hidden = true), NEWS_TIME);
  }

  function setVisible(isVisible) {
    hud.hidden = !isVisible;
    if (isVisible) return;
    countdown.hide();
    message.hidden = newsLine.hidden = true;
    clearTimeout(messageTimer);
    clearTimeout(newsTimer);
  }

  return { show, update, tell, announce, count: countdown.show, setVisible };
}
