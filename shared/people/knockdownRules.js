import { CROSSER_SHARING, PEOPLE } from '../config.js';
import { getPlayerSize } from '../playerSize.js';
import { BODY_ROOM } from './crosserPlaces.js';
import { describeRickshaw, isTouching, seenFrom } from './crosserRickshaws.js';

const { knockdown: KNOCKDOWN } = CROSSER_SHARING;

// Whether a player can have knocked `crosser` over as their page says in `claim`, as read by
// knockdownMessage.js. `player` is where the server last knew them. Both the player and the crosser
// may be a little further by now, because of the line.
export function canHaveKnockedDown(road, crosser, claim, player) {
  const { place, rickshaw } = claim;
  if (crosser.fall || Math.abs(rickshaw.speed) <= PEOPLE.accident.knockdownSpeed) {
    return false;
  }
  const fromPlayer = Math.hypot(rickshaw.x - player.x, rickshaw.z - player.z);
  const fromCrosser = Math.hypot(
    place.distance - crosser.distance,
    place.offset - crosser.offset
  );
  if (fromPlayer > KNOCKDOWN.playerSlack || fromCrosser > KNOCKDOWN.crosserSlack) {
    return false;
  }
  const size = getPlayerSize(player);
  const seen = seenFrom(
    describeRickshaw(road, { ...rickshaw, ...size }),
    road.at(place.distance, place.offset)
  );
  return isTouching(seen, BODY_ROOM + KNOCKDOWN.touchSlack, size);
}
