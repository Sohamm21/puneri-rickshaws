// How often the numbers change, in seconds: calm enough not to catch the eye while driving.
const PAUSE = 3;

// Shows on a computer how many pictures a second the game draws, and beside it, in a room, how many milliseconds a
// message needs to the server and back. `getPing` returns those, or null without a server.
export function createPerformanceDisplay(getPing) {
  const fps = document.getElementById('fps');
  const ping = document.getElementById('ping');
  const pingText = document.getElementById('ping-text');
  let frames = 0;
  let time = 0;

  // Call every frame with the seconds that it took.
  function update(frameTime) {
    frames++;
    time += frameTime;
    if (time < PAUSE) return;
    const milliseconds = getPing();
    fps.textContent = `${Math.round(frames / time)} FPS`;
    ping.hidden = milliseconds === null;
    if (milliseconds !== null) pingText.textContent = `${Math.round(milliseconds)} ms`;
    frames = 0;
    time = 0;
  }

  return { update };
}
