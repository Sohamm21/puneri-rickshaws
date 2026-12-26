import { lerp, smoothingFactor } from '../../shared/math.js';

const RESPONSE = 14;

// Lifts the drawn rickshaw onto footpaths. The physics ground stays flat, so kerbs never
// stop the rickshaw dead.
export function createRideHeight(surfaceHeightAt) {
  let height = 0;
  return function apply(state, dt) {
    height = lerp(
      height,
      surfaceHeightAt(state.x, state.z),
      smoothingFactor(RESPONSE, dt)
    );
    return { ...state, y: state.y + height };
  };
}
