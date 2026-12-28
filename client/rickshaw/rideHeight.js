import { RICKSHAW } from '../../shared/config.js';
import { getCrossfall } from '../../shared/street/roadSurface.js';
import { lerp, smoothingFactor } from '../../shared/math.js';

const RESPONSE = 14;

// Lifts the drawn rickshaw onto the tar and footpaths, and leans it with them. The physics ground stays flat, so kerbs never
// stop the rickshaw dead.
export function createRideHeight(surfaceHeightAt) {
  let height = 0;
  let crossfall = 0;
  return function apply(state, dt) {
    const share = smoothingFactor(RESPONSE, dt);
    height = lerp(height, surfaceHeightAt(state.x, state.z), share);
    crossfall = lerp(
      crossfall,
      getCrossfall(surfaceHeightAt, state, RICKSHAW.rearWheelX),
      share
    );
    return { ...state, y: state.y + height, crossfall };
  };
}
