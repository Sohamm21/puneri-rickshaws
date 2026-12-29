import { unpackPlayer } from '../shared/moves.js';

// The silencer of a player's bike bangs: the others hear it, and so do the traffic and the people who
// cross. `driver` is one of driver.js, and `player` what the room can see of them.
export function letBang({ driver, player, street }, now) {
  if (!driver?.canBang(now)) return;
  player.bangs = (player.bangs + 1) % 256;
  street.honk(unpackPlayer(player), { isBang: true });
}

// A player's bike has gone over to a `side`, 1 for right and -1 for left, as judged by their own page. Their
// passenger is lost, and the others see it fall. Saying so without a fall only harms whoever does it.
export function letFall({ id, driver, player, match }, side, now) {
  if ((side !== 1 && side !== -1) || !driver?.canFall(now)) return;
  player.fallSide = side;
  player.falls = (player.falls + 1) % 256;
  match.fall(id);
}
