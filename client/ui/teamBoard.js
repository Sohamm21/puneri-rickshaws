import {
  create,
  createHeadline,
  createPlayerRow,
  createRows,
  setText
} from './boardParts.js';
import { describeTeamRace } from './standings.js';

// A row for createRows with a team of standings.js and its drivers.
function createTeamRow() {
  const icon = create('span', 'board-icon');
  icon.setAttribute('aria-hidden', 'true');
  const name = create('span', '');
  const own = create('span', 'board-you', 'You');
  const percent = create('span', 'board-percent');
  const filled = create('span', '');
  const score = create('span', 'board-score');
  const list = create('ul', 'board-players');
  const showPlayers = createRows(list, createPlayerRow);
  const element = create(
    'li',
    'board-team',
    icon,
    create('span', 'board-title', name, own),
    percent,
    create('span', 'board-bar', filled),
    score,
    list
  );
  return {
    element,
    update(team) {
      element.dataset.team = team.id;
      element.classList.toggle('is-leader', team.isLeader);
      own.hidden = !team.isOwn;
      setText(name, team.name);
      setText(percent, team.percent);
      setText(score, team.score);
      filled.style.width = `${team.filled * 100}%`;
      showPlayers(team.players);
    }
  };
}

// Which team leads while driving, how far both are, and who is in them.
export function createTeamBoard() {
  const board = document.getElementById('hud-teams');
  const showHeadline = createHeadline(board);
  const showTeams = createRows(board.querySelector('ol'), createTeamRow);

  // Shows a view of shared/match/match.js to the player `myId`, or nothing if it has no teams.
  return function show(view, myId) {
    const isNew = board.hidden;
    board.hidden = !view.teams;
    if (!view.teams) return;
    const race = describeTeamRace(view, myId);
    board.dataset.leader = race.leader ?? '';
    showHeadline(race, isNew);
    showTeams(race.teams);
  };
}
