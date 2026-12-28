import { RICKSHAW } from './config.js';

// The ground that a player covers, as { halfWidth, halfLength }. A driving state says so itself, and
// one that came over the network, where everybody drives a rickshaw, does not.
export function getPlayerSize({
  halfWidth = RICKSHAW.halfWidth,
  halfLength = RICKSHAW.halfLength
}) {
  return { halfWidth, halfLength };
}
