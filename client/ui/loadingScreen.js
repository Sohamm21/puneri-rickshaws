import { pickLoadingLine } from './loadingLines.js';
import { describeTeams } from './teamLines.js';

const find = (id) => document.getElementById(id);

// Says who everybody waits for once this page is ready. `room` is as in roomConnection.js, or null.
export function describeLoading(progress, room) {
  if (progress < 1) return 'Getting the street ready…';
  if (room?.isReconnecting) return 'Connection lost. Getting you back into the room…';
  const names = (room?.players ?? [])
    .filter(({ id, isReady }) => id !== room.myId && !isReady)
    .map(({ name }) => name);
  return names.length > 0 ? `Waiting for ${names.join(', ')}…` : 'Almost there…';
}

// What covers the street until it can be driven on, with how far it is.
export function createLoadingScreen({ onLeave }) {
  const screen = find('loading');
  let progress = 0;
  let room = null;

  find('leave-loading').addEventListener('click', onLeave);

  function showStatus() {
    find('loading-bar').value = progress;
    find('loading-status').textContent = describeLoading(progress, room);
  }

  // Shows which team the player is in, and who else is in both.
  function showTeams() {
    find('loading-teams').replaceChildren(
      ...describeTeams(room).flatMap(({ title, names }) => {
        const [term, list] = ['dt', 'dd'].map((tag) => document.createElement(tag));
        term.textContent = title;
        list.textContent = names;
        return [term, list];
      })
    );
  }

  return {
    setVisible(isVisible) {
      if (isVisible && screen.hidden)
        find('loading-line').textContent = pickLoadingLine();
      screen.hidden = !isVisible;
      showStatus();
    },
    // Shows how much of the street is there, from 0 to 1.
    showProgress(share) {
      progress = share;
      showStatus();
    },
    // Shows the teams of the player's room and who is still loading, or nobody.
    showRoom(state) {
      room = state;
      showTeams();
      showStatus();
    }
  };
}
