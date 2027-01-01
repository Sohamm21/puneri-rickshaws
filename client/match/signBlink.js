import { PASSENGERS } from '../../shared/config.js';

const { blink } = PASSENGERS.patience;

// Whether the sign of a waiting passenger shows at the time `now` in seconds. That of somebody who is about to give up
// blinks, over their head and on the maps at once.
export function isSignShown(isLeavingSoon, now) {
  return !isLeavingSoon || (now / blink.every) % 1 < blink.shownShare;
}
