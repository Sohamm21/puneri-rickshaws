import { createHeadline, createPlayerRow, createRows } from './boardParts.js';
import { describeRanking } from './standings.js';

// Who has made the most while driving, in the mode without teams.
export function createRankingBoard() {
  const board = document.getElementById('hud-ranking');
  const showHeadline = createHeadline(board);
  const showPlayers = createRows(board.querySelector('ol'), createPlayerRow);

  // Shows a view of shared/match/match.js to the player `myId`. Alone there is nobody to compare with.
  return function show({ players, teams }, myId) {
    const isNew = board.hidden;
    board.hidden = players.length < 2 || Boolean(teams);
    if (board.hidden) return;
    const ranking = describeRanking(players, myId);
    showHeadline(ranking, isNew);
    showPlayers(ranking.players);
  };
}
