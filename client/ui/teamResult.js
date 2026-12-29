import { describePercents } from './standings.js';
import { describeScore, TEAM_NAMES } from './teamNames.js';

const LINES = {
  won: {
    auto: [
      'Three wheels, one mirror, no mercy.',
      'The whole stand celebrates. The chai is on you.'
    ],
    bike: [
      'Two wheels were enough. Helmets off to you!',
      'Five stars. The passengers are still shaking.'
    ]
  },
  lost: {
    auto: [
      'Beaten by people without a roof.',
      'Tell the stand that it was the smoke. It always is.'
    ],
    bike: [
      'Overtaken by something with the shape of a fridge.',
      'Delivered: nothing. Rating: one star.'
    ]
  },
  draw: ['Exactly equal. Both teams blame the signal.']
};
const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];

// Why the match ended like that. `teams` is that of a view of shared/match/match.js.
function describeReason({ result: { winner, reason }, ...teams }) {
  if (!winner) {
    return reason === 'gone' ? 'Everybody has gone home.' : 'Both were equally close.';
  }
  const other = winner === 'bike' ? 'auto' : 'bike';
  if (reason === 'gone') return `Nobody is left of the ${TEAM_NAMES[other]}.`;
  if (reason === 'target') {
    return `First to the target: ${describeScore(winner, teams[winner])}.`;
  }
  const [most, least] = describePercents(teams[winner].share, teams[other].share).texts;
  return `Time is up. ${TEAM_NAMES[winner]} got ${most} of the way, ${TEAM_NAMES[other]} ${least}.`;
}

// Which team won and why, as { title, reason, line }, for a player who drives a `vehicle`.
export function describeTeamResult(teams, vehicle) {
  const { winner } = teams.result;
  const outcome = winner === vehicle ? 'won' : 'lost';
  return {
    title: winner ? `${TEAM_NAMES[winner]} win!` : 'It’s a draw',
    reason: describeReason(teams),
    line: pick(winner ? LINES[outcome][vehicle] : LINES.draw)
  };
}

// The players below the score of their team, the winners first, as [{ title, isOwn, players, gone }]. `gone` is what
// those had earned who left, or null.
export function listTeams(players, teams, myId) {
  const own = players.find(({ id }) => id === myId)?.vehicle;
  const first = teams.result?.winner ?? own ?? 'auto';
  return [first, first === 'bike' ? 'auto' : 'bike'].map((vehicle) => ({
    title: `${TEAM_NAMES[vehicle]} ${describeScore(vehicle, teams[vehicle])}`,
    isOwn: vehicle === own,
    gone: teams[vehicle].gone,
    players: players
      .filter((player) => player.vehicle === vehicle)
      .sort((one, other) =>
        vehicle === 'bike' ? other.trips - one.trips : other.money - one.money
      )
  }));
}
