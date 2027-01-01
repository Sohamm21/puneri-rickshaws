import { createAward, describeAwards } from './awardList.js';
import { describeGoalResult } from './goalLines.js';
import { describeResult } from './matchLines.js';
import { createPhoneResult } from './phoneResult.js';
import { describeWinner } from './resultSummary.js';
import { describeSeries } from './seriesLines.js';
import { formatMoney } from './teamNames.js';
import { describeTeamResult, listTeams } from './teamResult.js';

const find = (id) => document.getElementById(id);

// One line of the final ranking. `awards` are those of awardList.js, and without any there is no column for them.
function createRow({ id, rank, name, money, trips, refused, potholes }, myId, awards) {
  const row = document.createElement('tr');
  if (id === myId) row.className = 'is-me';
  const cells = [rank, name, formatMoney(money), trips, refused, potholes];
  cells.forEach((text, i) => {
    const cell = document.createElement(i === 1 ? 'th' : 'td');
    if (i === 1) cell.scope = 'row';
    cell.textContent = text;
    row.append(cell);
  });
  if (awards.size > 0) {
    const cell = row.insertCell();
    if (awards.has(id)) cell.append(createAward(awards.get(id)));
  }
  return row;
}

// The score of a team above its players, over the whole width of the table.
function createTeamRow({ title, isOwn }) {
  const row = document.createElement('tr');
  row.className = isOwn ? 'team-row is-own' : 'team-row';
  const cell = document.createElement('th');
  cell.colSpan = 7;
  cell.scope = 'rowgroup';
  cell.textContent = title;
  row.append(cell);
  return row;
}

// The players by team, each with its score. What somebody earned who left still counts, so it has a row too.
function createTeamRows(players, teams, myId, awards) {
  return listTeams(players, teams, myId).flatMap((team) => [
    createTeamRow(team),
    ...team.players.map((one, i) => createRow({ ...one, rank: i + 1 }, myId, awards)),
    ...(team.gone
      ? [
          createRow(
            { rank: '', name: 'Left early', refused: '', potholes: '', ...team.gone },
            myId,
            awards
          )
        ]
      : [])
  ]);
}

// The title without teams: whether somebody alone reached the goal, or who made the most.
function describeTitle(players, myId, goalResult) {
  if (goalResult) return goalResult.title;
  return players.length === 1
    ? `You made ₹${players[0].money}`
    : describeWinner(players, myId);
}

// Who made how much, once the time is up: a table, or the few words of phoneResult.js on a phone. `onAgain` and `onLeave` are called for its buttons.
export function createResultScreen({ onAgain, onLeave }) {
  const screen = find('results');
  const phone = createPhoneResult({ onAgain, onLeave });
  const againButton = find('play-again');
  againButton.addEventListener('click', onAgain);
  find('leave-results').addEventListener('click', onLeave);

  return {
    setVisible(isVisible) {
      screen.hidden = !isVisible;
      phone.setVisible(isVisible);
    },
    // Shows the ranking of shared/match/match.js to the player `myId`, or with `teams` which of them won.
    // Somebody alone sees how far they got with the `goal`, as { goal, timeLeft }. `awards` are those of
    // shared/match/awards.js.
    show(players, myId, { teams = null, goal = null, awards: given = [] } = {}) {
      const awards = describeAwards(given);
      find('results-award-head').hidden = awards.size === 0;
      const me = players.find(({ id }) => id === myId);
      const isTeamResult = Boolean(teams?.result);
      const goalResult = goal && describeGoalResult(goal.goal, goal.timeLeft);
      find('results-reason').hidden = !isTeamResult && !goalResult;
      if (isTeamResult) {
        const { title, reason, line } = describeTeamResult(teams, me?.vehicle);
        find('results-title').textContent = title;
        find('results-reason').textContent = reason;
        find('results-rows').replaceChildren(
          ...createTeamRows(players, teams, myId, awards)
        );
        find('results-line').textContent = line;
        phone.show(players, myId, { teams, line, awards });
        return;
      }
      const hasWon = goalResult ? goalResult.isReached : me?.rank === 1;
      const line = me ? describeResult(me.money, hasWon) : '';
      find('results-title').textContent = describeTitle(players, myId, goalResult);
      find('results-reason').textContent = goalResult?.reason ?? '';
      find('results-rows').replaceChildren(
        ...players.map((one) => createRow(one, myId, awards))
      );
      find('results-line').textContent = line;
      phone.show(players, myId, { goalResult, line, awards });
    },
    // Says who can start the next match. `room` is as in roomConnection.js, or null alone.
    showRoom(room) {
      const isHost = !room || room.hostId === room.myId;
      const host = room?.players.find(({ id }) => id === room.hostId);
      phone.showRoom(room, isHost, host);
      const series = room ? describeSeries(room.players) : '';
      find('results-series').textContent = series;
      find('phone-series').textContent = series;
      againButton.hidden = !isHost;
      againButton.disabled = Boolean(room?.isReconnecting);
      find('leave-results').textContent = room ? 'Leave room' : 'Back to the menu';
      find('results-status').textContent = room?.isReconnecting
        ? 'Connection lost. Getting you back into the room…'
        : isHost
          ? ''
          : `Waiting for ${host?.name ?? 'the host'} to go back to the lobby.`;
    }
  };
}
