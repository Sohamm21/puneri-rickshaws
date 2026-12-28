import { RICKSHAW } from '../../shared/config.js';
import { getCrossfall } from '../../shared/street/roadSurface.js';
import { lerp, smoothingFactor } from '../../shared/math.js';

const RESPONSE = 14;

// Lifts the drawn rickshaw onto the tar and footpaths, and leans it with them. The physics ground stays flat, so kerbs never
// stop the rickshaw dead. A bike has its wheels in one line, so it stays upright on a slope.
// The drawn state also gets `surfaceHeightAt`, for a shadow that lies on the ground.
export function createRideHeight(surfaceHeightAt, { rearWheelX } = RICKSHAW) {
  let height = 0;
  let crossfall = 0;
  return function apply(state, dt) {
    const share = smoothingFactor(RESPONSE, dt);
    height = lerp(height, surfaceHeightAt(state.x, state.z), share);
    crossfall = lerp(
      crossfall,
      rearWheelX > 0 ? getCrossfall(surfaceHeightAt, state, rearWheelX) : 0,
      share
    );
    return { ...state, y: state.y + height, crossfall, surfaceHeightAt };
  };
}
