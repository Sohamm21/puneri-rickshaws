import { drawGoal } from '../../shared/match/goal.js';
import { createMatch } from '../../shared/match/match.js';

const ID = 'me';
// Seconds between two looks at the match. More often would only cost time.
const STEP = 0.1;

// The match of somebody who drives alone, which this page runs itself with the same rules as the room
// server, and with a random goal for the `vehicle`. `onNews` gets the view of the match and `onEvent` its events, as from roomConnection.js.
export function createLocalMatch(map, { name, vehicle }, { onNews, onEvent }) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const match = createMatch(map, {
    seed,
    players: [{ id: ID, name }],
    goal: drawGoal(Math.random, vehicle)
  });
  let waiting = 0;
  let lastTime = null;

  // Call every frame with the driving state and the time in seconds. It stands still while the page is
  // hidden, like the street.
  function move(state, now) {
    waiting += Math.min(now - (lastTime ?? now), STEP);
    lastTime = now;
    if (waiting < STEP || match.isOver()) return;
    match.update(waiting, new Map([[ID, state]]));
    waiting = 0;
    onNews(match.getView(ID));
    for (const event of match.takeEvents()) onEvent(event);
  }

  onNews(match.getView(ID));
  return {
    myId: ID,
    move,
    quote: (option) => match.quote(ID, option),
    hitPothole: (index) => match.hitPothole(ID, index),
    honk: () => match.honk(ID),
    crash: (hardness) => match.crash(ID, hardness),
    knockDown: () => match.knockDown(ID),
    runOver: (passenger) => match.runOver(ID, passenger),
    fall: () => match.fall(ID)
  };
}
