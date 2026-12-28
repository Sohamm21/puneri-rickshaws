// The corner between two roads is an arc of a circle. It gets as large as the narrower footpath leaves room
// for, because the walls behind it meet in a point.
const CORNER = { mostRadius: 5, roomShare: 0.7, leastTurn: 0.001 };

// How far a kerb can be from a place and still be part of a corner there. In a sharp corner the arc begins
// further away than its radius.
export const CORNER_REACH = 1.5 * CORNER.mostRadius;

// Metres from a place to the kerb round the corner between two roads, or Infinity if none of its arc is
// there. It is negative on the tar. Both roads are { gap, room, x, z }: metres to their straight kerb, the
// width of their footpath, and the direction that leads away from them.
export function getGapToCorner(one, other) {
  const facing = one.x * other.x + one.z * other.z;
  const turn = 1 - facing * facing;
  if (turn < CORNER.leastTurn) return Infinity;
  // Half of the angle between the two kerbs, as its sine. A sharper corner has less room.
  const sharpness = Math.sqrt((1 + facing) / 2);
  const radius = Math.min(
    CORNER.mostRadius,
    (CORNER.roomShare * Math.min(one.room, other.room)) / (1 - sharpness)
  );
  // How far the place lies from the middle of the circle, towards each of the kerbs.
  const [towardsOne, towardsOther] = [radius - one.gap, radius - other.gap];
  const isInArc =
    towardsOne > towardsOther * facing && towardsOther > towardsOne * facing;
  if (!isInArc) return Infinity;
  const square =
    towardsOne ** 2 + towardsOther ** 2 - 2 * towardsOne * towardsOther * facing;
  return radius - Math.sqrt(square / turn);
}
