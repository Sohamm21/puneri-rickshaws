import { RICKSHAW } from './config.js';

// The ground that a player covers, as { halfWidth, halfLength }. A driving state says so itself, and
// one without a size is that of a rickshaw.
export function getPlayerSize({
  halfWidth = RICKSHAW.halfWidth,
  halfLength = RICKSHAW.halfLength
}) {
  return { halfWidth, halfLength };
}
