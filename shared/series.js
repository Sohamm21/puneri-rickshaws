import { SERIES } from './config.js';

// The matches that a room plays one after the other. Whoever is the first to win SERIES.wins of them gets the title, and
// keeps it until somebody else does. `players` list { wins, isChampion } of roomState.js.

// The ids of those who won a match, from a view of match.js: the whole team, or whoever made the most. Nobody wins a
// draw, a match without any money, or one in which nobody else is left.
export function findWinners({ players, teams }) {
  if (players.length < 2) return [];
  const isWinner = teams
    ? ({ vehicle }) => vehicle === teams.result?.winner
    : ({ rank, money }) => rank === 1 && money > 0;
  const winners = players.filter(isWinner);
  return !teams && winners.length > 1 ? [] : winners.map(({ id }) => id);
}

// Whether somebody has just won enough matches.
export function isSeriesOver(players) {
  return [...players].some(({ wins }) => wins >= SERIES.wins);
}

// Counts a match for the players with these ids, and gives the title away if that was enough. `players` is a Map.
export function countWins(players, winnerIds) {
  for (const id of winnerIds) if (players.has(id)) players.get(id).wins++;
  const seats = [...players.values()];
  if (!isSeriesOver(seats)) return;
  for (const player of seats) player.isChampion = player.wins >= SERIES.wins;
}

// Begins to count again after somebody got the title.
export function startNextSeries(players) {
  const seats = [...players.values()];
  if (isSeriesOver(seats)) for (const player of seats) player.wins = 0;
}
