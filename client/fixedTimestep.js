// Runs `step` at a constant rate however fast the screen refreshes.
export function createFixedTimestep({ timestep, maxFrameTime, step }) {
  let accumulator = 0;

  // Returns how far (0 to 1) the current moment is between the last step and the next.
  return function advance(frameTime) {
    accumulator += Math.min(frameTime, maxFrameTime);
    while (accumulator >= timestep) {
      step(timestep);
      accumulator -= timestep;
    }
    return accumulator / timestep;
  };
}
