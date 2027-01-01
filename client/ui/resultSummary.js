import { describeTeamRace } from './standings.js';
import { formatMoney, TEAM_NAMES } from './teamNames.js';

// The end of a match in a few words, for the result on a phone. Nothing here is drawn.

const MOST_SHOWN = 3;
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

// The title without teams, which names the winner. `players` have a `rank` as in shared/match/ranking.js.
export function describeWinner(players, myId) {
  const winners = players.filter(({ rank }) => rank === 1);
  if (winners.length > 1) return 'It’s a draw';
  return winners[0].id === myId ? 'You won!' : `${winners[0].name} won`;
}

// What it means for the player, without teams. Empty if the title already says it.
function describeOutcome(players, me) {
  if (me?.rank !== 1) return 'You lost';
  const isShared = players.filter(({ rank }) => rank === 1).length > 1;
  return isShared ? 'You share the first place' : '';
}

// A line of the page with everybody.
const describePlayer = ({ id, name, money, trips }, myId) => ({
  id,
  name,
  money: formatMoney(money),
  trips: String(trips),
  isMe: id === myId
});

// The same with teams.
function summarizeTeams(players, teams, myId) {
  const { winner, reason } = teams.result;
  const race = describeTeamRace({ players, teams }, myId);
  const own = race.teams.find(({ isOwn }) => isOwn);
  // Whoever stays until the other team has gone wins with any score.
  const sorted = winner
    ? race.teams.toSorted((one, other) => (other.id === winner) - (one.id === winner))
    : race.teams;
  const outcome = winner === own.id ? 'You won' : 'You lost';
  const loser = winner === 'auto' ? 'bike' : 'auto';
  const why = winner && reason === 'gone' ? `. All ${TEAM_NAMES[loser]} left` : '';
  const mine = own.players.find(({ isMe }) => isMe);
  // Equal scores share a place.
  const place = own.players.findIndex(({ score }) => score === mine?.score);
  return {
    winner,
    title: winner ? `${TEAM_NAMES[winner]} win!` : 'It’s a draw',
    outcome: winner ? outcome + why : 'Both teams are level',
    teams: sorted.map((team) => ({ ...team, isLeader: team.id === winner })),
    place:
      own.players.length > 1
        ? `You came ${ORDINALS[place]} of ${own.players.length} in your team`
        : 'You were alone in your team',
    best: sorted.flatMap((team) => {
      const crowned = team.players.filter(({ hasCrown }) => hasCrown);
      if (crowned.length === 0) return [];
      const name = crowned.map((player) => player.name).join(', ');
      return [{ team: team.id, name, score: crowned[0].score, hasCrown: true }];
    }),
    groups: sorted.map(({ id, name, players: members }) => ({
      team: id,
      title: name,
      players: [
        ...members.map((member) =>
          describePlayer(
            players.find((player) => player.id === member.id),
            myId
          )
        ),
        ...(teams[id].gone
          ? [describePlayer({ name: 'Left early', ...teams[id].gone }, myId)]
          : [])
      ]
    }))
  };
}

// The same without teams.
function summarizeRanking(players, me, myId) {
  return {
    winner: null,
    title: describeWinner(players, myId),
    outcome: describeOutcome(players, me),
    teams: [],
    place: me ? `You came ${ORDINALS[me.rank - 1]} of ${players.length}` : '',
    best: players.slice(0, MOST_SHOWN).map(({ id, rank, name, money }) => ({
      rank,
      name,
      score: formatMoney(money),
      isMe: id === myId,
      hasCrown: rank === 1 && money > 0
    })),
    groups: [
      {
        title: 'Everybody',
        players: players.map((player) => describePlayer(player, myId))
      }
    ]
  };
}

// What the player made, as [{ label, value }]. Somebody alone also sees the rest of the table of a computer, but not
// what the goal of this `kind` has already said.
function listFacts({ money, trips, potholes, refused }, isAlone, kind) {
  const facts = [];
  if (kind !== 'money') facts.push({ label: 'Money', value: formatMoney(money) });
  if (kind !== 'trips') facts.push({ label: 'Trips', value: String(trips) });
  if (isAlone) {
    facts.push(
      { label: 'Refused', value: String(refused) },
      { label: 'Potholes', value: String(potholes) }
    );
  }
  return facts;
}

// Sums up a match for the player `myId`: who won and what that means for them, the two `teams` with the winner first,
// their own `place` and `facts`, the `best` players, and everybody in `groups`. `players` are in the order
// of shared/match/ranking.js and `teams` are those of a view of shared/match/match.js, or null. Somebody alone has a
// `goalResult` of goalLines.js.
export function summarizeResult(players, teams, myId, goalResult = null) {
  const me = players.find(({ id }) => id === myId);
  const isAlone = players.length === 1 && !teams?.result;
  const own = { facts: me ? listFacts(me, isAlone, goalResult?.kind) : [] };
  if (teams?.result && me) return { ...summarizeTeams(players, teams, myId), ...own };
  if (players.length > 1) return { ...summarizeRanking(players, me, myId), ...own };
  const nobody = {
    winner: null,
    outcome: '',
    teams: [],
    place: '',
    best: [],
    groups: []
  };
  return {
    ...nobody,
    title: goalResult?.title ?? 'Time is up',
    ...own,
    outcome: goalResult?.reason ?? ''
  };
}
