// What to count when the page goes from one screen to another: { name, details }, or null for nothing.
// `state` is the room as described by roomConnection.js, or null for somebody alone.
export function getMatchEvent(from, to, state) {
  const details = state
    ? { mode: state.mode, players: state.players.length }
    : { mode: 'alone', players: 1 };
  if (from === 'driving' && to === 'results') return { name: 'match_finished', details };
  // Whoever returns to a running match after a reload was counted when it began.
  const isStarting = state ? from === 'loading' : from !== 'driving';
  return to === 'driving' && isStarting ? { name: 'match_started', details } : null;
}
