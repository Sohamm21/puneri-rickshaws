import { unpackPlayer } from '../shared/moves.js';

// The silencer of a player's bike bangs: the others hear it, and so do the traffic and the people who
// cross. `driver` is one of driver.js, and `player` what the room can see of them. With teams it also leaves a cloud
// in `smoke`, which is that of shared/smokeClouds.js.
export function letBang({ id, driver, player, street, smoke }, now) {
  if (!driver?.canBang(now)) return;
  player.bangs = (player.bangs + 1) % 256;
  const bike = unpackPlayer(player);
  street.honk(bike, { isBang: true });
  smoke?.add(id, bike, now);
}

// Lets the autos that are in a cloud now feel it. Only the server judges that, from where it knows everybody to be.
// `players` is the Map of the room.
export function letSmokeIn({ smoke, players, match }, now) {
  const autos = [...players]
    .filter(([, { vehicle, isConnected }]) => vehicle === 'auto' && isConnected)
    .map(([id, player]) => ({ id, ...unpackPlayer(player) }));
  for (const { id, by } of smoke.update(autos, now)) {
    const player = players.get(id);
    player.smokes = (player.smokes + 1) % 256;
    match.smoke(id, by);
  }
}

// A player's bike has gone over to a `side`, 1 for right and -1 for left, as judged by their own page. Their
// passenger is lost, and the others see it fall. Saying so without a fall only harms whoever does it.
export function letFall({ id, driver, player, match }, side, now) {
  if ((side !== 1 && side !== -1) || !driver?.canFall(now)) return;
  driver.fellAt = now;
  player.fallSide = side;
  player.falls = (player.falls + 1) % 256;
  match.fall(id);
}
