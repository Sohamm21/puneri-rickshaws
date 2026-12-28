import { lerp } from '../../shared/math.js';
import { getTorsoPoint } from '../world/street/bodyShape.js';
import { PERSON_COLOURS } from '../world/street/personMesh.js';
import { sculpt } from '../world/street/roundedShape.js';
import { describeRider } from '../world/traffic/riderModel.js';

const YELLOW = 0xf2ab05;
const HELMET = { helmet: YELLOW, isHelmetOpen: true, hasHelmetStripe: true };
const RIDER = { shirt: 0x17233f, trousers: 'denim', ...HELMET };
const COLLAR_STEPS = 12;
const COLLAR_OPENING = 0.24;

// Yellow piping along the lower edge of the collar of a shirt, which is in personClothes.js.
function createCollarEdge(kind) {
  const rowAt = (up, lift) =>
    Array.from({ length: COLLAR_STEPS * 2 + 1 }, (_, i) => {
      const share = i / COLLAR_STEPS - 1;
      const height = lerp(1.45, 1.4, Math.abs(share) ** 6) + up;
      const angle = Math.PI + share * (Math.PI - COLLAR_OPENING);
      const [x, , z] = getTorsoPoint(kind, angle, height, lift);
      return [x, height, z];
    });
  return sculpt(
    [rowAt(-0.002, 0.006), rowAt(0, 0.0105), rowAt(0.009, 0.0095), rowAt(0.011, 0.005)],
    {
      isClosed: false
    }
  );
}

// The rider as `kind` and `colours` for personModel.js.
function dress(look) {
  const kind = { ...describeRider(look), isGripping: true };
  const { addHeadwear } = kind;
  return {
    kind: {
      ...kind,
      addHeadwear(shape) {
        addHeadwear(shape);
        if (shape.isDetailed) shape.add('collarEdge', createCollarEdge(shape));
      }
    },
    colours: {
      ...PERSON_COLOURS,
      ...kind.colours,
      denim: 0x3f5474,
      dyed: look.shirt,
      collarEdge: YELLOW
    }
  };
}

export const RIDER_LOOK = dress(RIDER);
// The rider without a head, for a camera in its place.
export const HEADLESS_LOOK = {
  ...RIDER_LOOK,
  kind: { ...RIDER_LOOK.kind, addHeadwear() {} }
};
