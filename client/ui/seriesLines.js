import { SERIES } from '../../shared/config.js';
import { isSeriesOver } from '../../shared/series.js';

// The title of whoever wins the series of a room.
export const CHAMPION = 'Pune cha Raja';

export const formatWins = (wins) => `${wins} ${wins === 1 ? 'win' : 'wins'}`;
const formatList = new Intl.ListFormat('en-GB');

// How the series stands after a match, or an empty text before anybody has won. `players` are those of roomConnection.js.
export function describeSeries(players) {
  if (isSeriesOver(players)) {
    const names = players.filter(({ isChampion }) => isChampion).map(({ name }) => name);
    const plate = names.length === 1 ? 'number plate says' : 'number plates say';
    return `${formatList.format(names)}: ${CHAMPION}! The ${plate} ${SERIES.plate} now.`;
  }
  const winners = players
    .filter(({ wins }) => wins > 0)
    .toSorted((one, other) => other.wins - one.wins);
  if (winners.length === 0) return '';
  // Everybody with the same number shares it, so that the line stays short.
  if (winners.length > 1 && winners[0].wins === winners.at(-1).wins) {
    const names = formatList.format(winners.map(({ name }) => name));
    return `${names}: ${formatWins(winners[0].wins)} each. First to ${SERIES.wins} is ${CHAMPION}.`;
  }
  const scores = winners.map(({ name, wins }) => `${name} ${formatWins(wins)}`);
  return `${formatList.format(scores)}. First to ${SERIES.wins} is ${CHAMPION}.`;
}
