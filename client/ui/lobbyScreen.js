import { ROOM } from '../../shared/config.js';
import { HORNS } from '../../shared/horns.js';
import { canStart } from '../../shared/room.js';

const COPIED_TIME = 2000;
const find = (id) => document.getElementById(id);

function getInviteLink(code) {
  const link = new URL(window.location.href);
  link.search = '';
  link.hash = '';
  link.searchParams.set('room', code);
  return link.href;
}

function createText(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

// One line of the list: number, name, horn, and what is special about them.
function createSeat(player, number, { hostId, myId }) {
  const seat = document.createElement('li');
  if (!player) {
    seat.className = 'seat is-empty';
    seat.append(createText('seat-number', number), createText('seat-name', 'Empty seat'));
    return seat;
  }
  seat.className = 'seat';
  const notes = [
    player.id === myId && 'You',
    player.id === hostId && 'Host',
    !player.isConnected && 'Reconnecting'
  ].filter(Boolean);
  const horn = HORNS.find(({ id }) => id === player.horn).name;
  seat.append(
    createText('seat-number', number),
    createText('seat-name', player.name),
    createText('seat-horn', [horn, ...notes].join(', '))
  );
  return seat;
}

function describeWait({ players, hostId, myId }) {
  if (players.length < ROOM.minPlayers) {
    return 'Waiting for a friend. Send them the code or the link.';
  }
  if (hostId === myId) return 'Everybody here? Start when you are ready.';
  const host = players.find(({ id }) => id === hostId);
  return `Waiting for ${host?.name ?? 'the host'} to start.`;
}

// The room before the match: its code, who is in it, and the start button for the host.
export function createLobbyScreen({ onStart, onLeave }) {
  const screen = find('lobby');
  const copyButton = find('copy-link');
  const startButton = find('start-match');
  let code = '';

  find('leave-room').addEventListener('click', onLeave);
  startButton.addEventListener('click', onStart);
  copyButton.addEventListener('click', async () => {
    const link = getInviteLink(code);
    try {
      await navigator.clipboard.writeText(link);
      copyButton.textContent = 'Link copied';
      setTimeout(() => (copyButton.textContent = 'Copy link'), COPIED_TIME);
    } catch {
      // Copying is only allowed on secure pages, so the link is shown instead.
      window.prompt('Copy this link and send it to your friends:', link);
    }
  });

  return {
    setVisible: (isVisible) => (screen.hidden = !isVisible),
    show(room) {
      code = room.code;
      find('lobby-code').textContent = code;
      find('lobby-count').textContent =
        `${room.players.length} of ${ROOM.maxPlayers} players`;
      find('lobby-players').replaceChildren(
        ...Array.from({ length: ROOM.maxPlayers }, (_, i) =>
          createSeat(room.players[i], i + 1, room)
        )
      );
      find('lobby-status').textContent = describeWait(room);
      startButton.hidden = room.hostId !== room.myId;
      startButton.disabled = !canStart(
        { ...room, playerCount: room.players.length },
        room.myId
      );
    }
  };
}
