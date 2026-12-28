import { describeResult } from './matchLines.js';

const find = (id) => document.getElementById(id);

// One line of the final ranking.
function createRow({ id, rank, name, money, trips, refused, potholes }, myId) {
  const row = document.createElement('tr');
  if (id === myId) row.className = 'is-me';
  const cells = [rank, name, `₹${money}`, trips, refused, potholes];
  cells.forEach((text, i) => {
    const cell = document.createElement(i === 1 ? 'th' : 'td');
    if (i === 1) cell.scope = 'row';
    cell.textContent = text;
    row.append(cell);
  });
  return row;
}

// The title, which names the winner or everybody who shares the first place.
function describeWinner(players, myId) {
  if (players.length === 1) return `You made ₹${players[0].money}`;
  const winners = players.filter(({ rank }) => rank === 1);
  if (winners.length > 1) return 'It’s a draw';
  return winners[0].id === myId ? 'You won!' : `${winners[0].name} won`;
}

// Who made how much, once the time is up. `onAgain` and `onLeave` are called for its buttons.
export function createResultScreen({ onAgain, onLeave }) {
  const screen = find('results');
  const againButton = find('play-again');
  againButton.addEventListener('click', onAgain);
  find('leave-results').addEventListener('click', onLeave);

  return {
    setVisible: (isVisible) => (screen.hidden = !isVisible),
    // Shows the ranking of shared/match/match.js to the player `myId`.
    show(players, myId) {
      find('results-title').textContent = describeWinner(players, myId);
      find('results-rows').replaceChildren(...players.map((one) => createRow(one, myId)));
      const me = players.find(({ id }) => id === myId);
      find('results-line').textContent = me ? describeResult(me) : '';
    },
    // Says who can start the next match. `room` is as in roomConnection.js, or null alone.
    showRoom(room) {
      const isHost = !room || room.hostId === room.myId;
      const host = room?.players.find(({ id }) => id === room.hostId);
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
