// What leaving costs, for somebody who practises alone or in a room. Nobody gets back into a room once its match runs.
export function getLeaveCost(isAlone) {
  return isAlone
    ? 'You lose your trip and your money.'
    : 'You lose your trip and cannot come back into this match.';
}

// The button to leave on touch screens, which asks first, because the map beside it is tapped too. The match goes on
// behind the question. `isAlone` says whether somebody practises without a room, and `onLeave` is called once the
// player has confirmed it.
export function createLeaveQuestion({ isAlone, onLeave }) {
  const find = (id) => document.getElementById(id);
  const popup = find('leave-question');

  find('leave-street').addEventListener('click', () => {
    find('leave-cost').textContent = getLeaveCost(isAlone());
    popup.showModal();
  });
  find('leave-stay').addEventListener('click', () => popup.close());
  find('leave-go').addEventListener('click', () => {
    popup.close();
    onLeave();
  });

  // The match can be over, or the room closed, before the player has answered.
  return { close: () => popup.close() };
}
