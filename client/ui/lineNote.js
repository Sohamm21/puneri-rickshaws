const WORDS = {
  slow: 'Slow connection…',
  lost: 'Connection lost. Trying to reconnect…'
};

// Tells somebody who drives in a room when the line to the server is slow or gone.
export function createLineNote() {
  const note = document.getElementById('line-note');

  // `state` is one of lineWatch.js.
  return {
    show(state) {
      note.hidden = state === 'good';
      if (!note.hidden) note.textContent = WORDS[state];
    }
  };
}
