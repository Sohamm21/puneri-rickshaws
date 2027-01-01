import { setText } from './boardParts.js';
import { describeGoalRace } from './goalLines.js';

const find = (id) => document.getElementById(id);

// How far somebody who drives alone is on the way to the goal, with a mark where they should be by now.
export function createGoalBoard() {
  const board = find('hud-goal');

  // Shows a view of shared/match/match.js, or nothing if it has no goal.
  return function show({ goal }) {
    board.hidden = !goal;
    if (!goal) return;
    const race = describeGoalRace(goal);
    board.classList.toggle('is-behind', race.isBehind);
    setText(find('goal-target'), race.target);
    setText(find('goal-missing'), race.missing);
    setText(find('goal-words'), race.words);
    find('goal-bar').style.width = `${race.filled * 100}%`;
    board.style.setProperty('--pace', `${race.pace * 100}%`);
  };
}
