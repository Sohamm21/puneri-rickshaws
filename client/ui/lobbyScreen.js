import { ROOM } from '../../shared/config.js';
import { canStart, countConnected } from '../../shared/room.js';
import { getInviteLink } from '../network/inviteLink.js';
import { createModeChoice } from './modeChoice.js';

const COPIED_TIME = 2000;
const find = (id) => document.getElementById(id);

function createText(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

// One line of the list: number, name, and what is special about them.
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
    !player.isConnected && 'Reconnecting',
    player.isConnected && !player.isReady && 'Loading'
  ].filter(Boolean);
  seat.append(
    createText('seat-number', number),
    createText('seat-name', player.name),
    createText('seat-notes', notes.join(', '))
  );
  return seat;
}

// What everybody is waiting for, or what the player can do now.
function describeWait({ players, hostId, myId, isReconnecting }) {
  if (isReconnecting) return 'Connection lost. Getting you back into the room…';
  if (players.length < ROOM.minPlayers) {
    return 'Waiting for a friend. Send them the code or the link.';
  }
  if (countConnected(players) < ROOM.minPlayers) {
    return 'Your friend lost the connection. Their seat is kept for a while.';
  }
  if (hostId === myId) return 'Everybody here? Start when you are ready.';
  const host = players.find(({ id }) => id === hostId);
  return `Waiting for ${host?.name ?? 'the host'} to start.`;
}

// The room before the match: its code, who is in it, what is played, and the start button for the host.
// `onMode` gets the mode that the host chooses.
export function createLobbyScreen({ onStart, onLeave, onMode }) {
  const screen = find('lobby');
  const copyButton = find('copy-link');
  const startButton = find('start-match');
  const modeChoice = createModeChoice({ onChoice: onMode });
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
      modeChoice.show(room);
      find('lobby-status').textContent = describeWait(room);
      startButton.hidden = room.hostId !== room.myId;
      startButton.disabled =
        room.isReconnecting ||
        !canStart({ ...room, connectedCount: countConnected(room.players) }, room.myId);
    }
  };
}
