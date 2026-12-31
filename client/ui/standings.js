import { clamp } from '../../shared/math.js';
import { describeOwnPart, describeScore, formatMoney, TEAM_NAMES } from './teamNames.js';

// Who is ahead while driving, and by how much, as words for the boards of the HUD. All of it comes from the numbers
// of the server, and nothing here is drawn.

// Two shares in percent, with a digit more if they would look the same, as `texts`, and how far they are apart as `lead`.
export function describePercents(...shares) {
  const percents = shares.map((share) => share * 100);
  const [first, second] = percents.map(Math.round);
  const digits = first === second && shares[0] !== shares[1] ? 1 : 0;
  const texts = percents.map((percent) => `${percent.toFixed(digits)}%`);
  const lead = Math.abs(parseFloat(texts[0]) - parseFloat(texts[1])).toFixed(digits);
  return { texts, lead: `${lead}%` };
}

// The members of a team, whoever brought in the most first. The best of them has a crown, once there is anything
// to be best at.
function describeMembers(players, vehicle, myId) {
  const count = ({ money, trips }) => (vehicle === 'bike' ? trips : money);
  const members = players.filter((player) => player.vehicle === vehicle);
  const best = Math.max(0, ...members.map(count));
  return members
    .sort((one, other) => count(other) - count(one))
    .map((player) => ({
      id: player.id,
      name: player.name,
      score: describeOwnPart(vehicle, player),
      isMe: player.id === myId,
      isAway: Boolean(player.isAway),
      hasCrown: best > 0 && count(player) === best
    }));
}

// The two teams for the player `myId`, from a view of shared/match/match.js with teams. Returns the team that leads
// as `leader`, or null, the `headline` as [who, does what], how much is `between` them, and the `teams` with the leader first. Level
// teams have the player's own first.
export function describeTeamRace({ players, teams }, myId) {
  const own = players.find(({ id }) => id === myId)?.vehicle ?? 'auto';
  const { auto, bike } = teams;
  const leader =
    auto.share === bike.share ? null : auto.share > bike.share ? 'auto' : 'bike';
  const first = leader ?? own;
  const order = [first, first === 'bike' ? 'auto' : 'bike'];
  const { texts, lead } = describePercents(
    ...order.map((vehicle) => teams[vehicle].share)
  );
  return {
    leader,
    headline: leader ? [TEAM_NAMES[leader], 'lead'] : ['Level'],
    between: leader ? `by ${lead}` : '',
    teams: order.map((vehicle, i) => ({
      id: vehicle,
      name: TEAM_NAMES[vehicle],
      isOwn: vehicle === own,
      isLeader: vehicle === leader,
      percent: texts[i],
      filled: clamp(teams[vehicle].share, 0, 1),
      score: describeScore(vehicle, teams[vehicle]),
      players: describeMembers(players, vehicle, myId)
    }))
  };
}

// How far the player `me` is from the first place, or from the second one if they have the first.
function describeGap(players, me) {
  if (!me) return '';
  const isFirst = me.rank === 1;
  const other = players.find(({ id, rank }) => id !== me.id && (isFirst || rank === 1));
  const gap = Math.abs((other?.money ?? me.money) - me.money);
  if (gap === 0) return '';
  return `You are ${formatMoney(gap)} ${isFirst ? 'ahead' : 'behind'}`;
}

// The same without teams, for `players` in the order of shared/match/ranking.js. `leader` is the id of whoever is
// alone at the top, or null.
export function describeRanking(players, myId) {
  const top = players.filter(({ rank }) => rank === 1);
  const [first] = top;
  const leader = top.length === 1 && first.money > 0 ? first.id : null;
  const words = leader === myId ? ['You', 'lead'] : [first?.name, 'leads'];
  return {
    leader,
    headline: leader ? words : ['Level'],
    between: describeGap(
      players,
      players.find(({ id }) => id === myId)
    ),
    players: players.map(({ id, rank, name, money, isAway = false }) => ({
      id,
      rank,
      name,
      score: formatMoney(money),
      isMe: id === myId,
      isAway,
      hasCrown: rank === 1 && money > 0
    }))
  };
}
