const { port1: ownEnd, port2: otherEnd } = new MessageChannel();
const waiting = [];
ownEnd.onmessage = () => waiting.shift()?.();
// Lets Node end a test although the channel is still open.
ownEnd.unref?.();

// Gives the browser a moment to draw and to react between two pieces of long work. Unlike a timer
// or an animation frame, this does not slow down while the tab is in the background.
export function pause() {
  return new Promise((resolve) => {
    waiting.push(resolve);
    otherEnd.postMessage(null);
  });
}
