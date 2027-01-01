import { ROOM } from '../../shared/config.js';
import { canStart, countConnected } from '../../shared/room.js';
import { isPhoneOrTablet } from '../input/touchScreen.js';
import { getInviteLink, getWhatsAppLink } from '../network/inviteLink.js';
import { createCrown } from './boardParts.js';
import { createModeChoice } from './modeChoice.js';
import { CHAMPION, formatWins } from './seriesLines.js';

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
  const isHere = player.isConnected && player.isReady;
  const notes = [
    player.id === myId && 'You',
    player.id === hostId && 'Host',
    // Whoever is not here yet has a longer word to read instead.
    isHere && player.wins > 0 && formatWins(player.wins),
    !player.isConnected && 'Reconnecting',
    player.isConnected && !player.isReady && 'Loading'
  ].filter(Boolean);
  seat.append(
    createText('seat-number', number),
    createText('seat-name', player.name),
    ...(player.isChampion ? [createCrown(CHAMPION)] : []),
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
  const copyText = find('copy-link-text');
  const whatsAppLink = find('share-whatsapp');
  const startButton = find('start-match');
  const modeChoice = createModeChoice({ onChoice: onMode });
  let code = '';

  // The button says for a moment that the link is copied, with a tick instead of its icon.
  function showCopied(isCopied) {
    copyButton.classList.toggle('is-copied', isCopied);
    copyText.textContent = isCopied ? 'Copied' : 'Copy link';
  }

  whatsAppLink.hidden = !isPhoneOrTablet();
  find('leave-room').addEventListener('click', onLeave);
  startButton.addEventListener('click', onStart);
  copyButton.addEventListener('click', async () => {
    const link = getInviteLink(code);
    try {
      await navigator.clipboard.writeText(link);
      showCopied(true);
      setTimeout(() => showCopied(false), COPIED_TIME);
    } catch {
      // Copying is only allowed on secure pages, so the link is shown instead.
      window.prompt('Copy this link and send it to your friends:', link);
    }
  });

  return {
    setVisible: (isVisible) => (screen.hidden = !isVisible),
    show(room) {
      code = room.code;
      whatsAppLink.href = getWhatsAppLink(code);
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
