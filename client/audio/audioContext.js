let context = null;

// The one audio output everything plays through. Browsers only allow sound after a click or a key
// press, so call this no earlier than that. It goes quiet while the tab is hidden, because the
// game stands still then.
export function getAudioContext() {
  if (!context) {
    context = new AudioContext();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) context.suspend();
      else context.resume();
    });
  }
  if (context.state === 'suspended' && !document.hidden) context.resume();
  return context;
}
