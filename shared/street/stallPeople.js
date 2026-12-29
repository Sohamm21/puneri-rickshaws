import { PAAN_STALL, PEOPLE } from '../config.js';
import { createRandom } from '../random.js';
import { signedOffset } from './streetLayout.js';

const { stalls: STALLS } = PEOPLE;
const SEED = 5150;
// Metres from the middle of a trunk or a post to the middle of somebody beside it.
const THING_ROOM = { trees: 1, lamps: 0.6 };

// Whether goods hang behind the table of stall number `i`, so that nobody can be there. stalls.js
// gives out its kinds in the same order.
const hasRail = (i) => STALLS.railKinds.includes((i * STALLS.kindStep) % STALLS.kinds);

// Everybody at the stalls as { role, side, distance, x, z, yaw, isSitting, lift, isAtPaan }, where `role`
// is 'seller' or 'customer'. Sellers sit or stand behind their table, or beside it if goods hang there, and
// customers stand in front of it. `lift` is how far above the footpath somebody sits, at a paan stall.
// Always the same for the same map, because a rickshaw can run into them.
export function placeStallPeople({ road, layout }) {
  const random = createRandom(SEED);
  const people = [];

  // Puts somebody `along` metres further up the road than the stall and `out` metres nearer to the
  // road, unless there is no room.
  function add(
    stall,
    role,
    along,
    out,
    { isFacingRoad, turn = 0, isSitting = false, lift = 0, isAtPaan = false }
  ) {
    const { side } = stall;
    const distance = stall.distance + along;
    const place = road.at(
      distance,
      signedOffset(side, (isAtPaan ? PAAN_STALL.offset : STALLS.offset) - out)
    );
    const { x, z } = place;
    const isNear = (other, room) => Math.hypot(other.x - x, other.z - z) < room;
    const isTaken =
      people.some((other) => isNear(other, STALLS.spacing)) ||
      Object.entries(THING_ROOM).some(([kind, room]) =>
        layout[kind].some((thing) => isNear(thing, room))
      ) ||
      layout.stalls.some(
        (other) => other !== stall && isNear(other, STALLS.otherStallRoom)
      );
    if (isTaken) return;
    const toRoad = side === 'east' ? Math.PI / 2 : -Math.PI / 2;
    const yaw = place.yaw + toRoad + (isFacingRoad ? 0 : Math.PI) + turn;
    people.push({ role, side, distance, x, z, yaw, isSitting, lift, isAtPaan });
  }

  layout.stalls.forEach((stall, i) => {
    const { stool, behind, beside, customer } = STALLS;
    // The stool is at the same end of every stall, seen from behind it.
    const towardsStool = stall.side === 'east' ? 1 : -1;
    if (hasRail(i)) {
      const turn = (random() - 0.5) * 0.8;
      add(stall, 'seller', beside.along, beside.out, { isFacingRoad: true, turn });
    } else if (random() < STALLS.sittingShare) {
      const place = { isFacingRoad: true, isSitting: true };
      add(stall, 'seller', towardsStool * stool.along, stool.out, place);
    } else {
      add(stall, 'seller', -towardsStool * behind.along, behind.out, {
        isFacingRoad: true
      });
    }
    if (i % STALLS.customerEvery !== 0) return;
    const count = random() < STALLS.pairShare ? 2 : 1;
    for (let j = 0; j < count; j++) {
      const along = count === 1 ? (random() - 0.5) * 0.8 : (j - 0.5) * customer.apart;
      add(stall, 'customer', along, customer.out, {
        isFacingRoad: false,
        turn: (random() - 0.5) * 0.4
      });
    }
  });
  for (const stall of layout.paanStalls) {
    const { seller, customers, floor } = PAAN_STALL;
    const place = { isFacingRoad: true, isSitting: true, lift: floor, isAtPaan: true };
    add(stall, 'seller', 0, seller.out, place);
    for (const { along, out, turn } of customers)
      add(stall, 'customer', along, out, { isFacingRoad: false, turn, isAtPaan: true });
  }
  return people;
}
