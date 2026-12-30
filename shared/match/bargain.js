import { BARGAIN } from '../config.js';
import { closeForGood, listOpen, startAgain } from './talks.js';

// Open bargaining: several drivers want the same passenger, everybody sees the lowest price, and they take turns going
// lower or giving up. It is kept in `passenger.bargain` as { fair, amount, leader, turn, timeLeft }: the right fare and
// the lowest price in rupees, whose price that is, and who has to say something within `timeLeft` seconds.

const getFloor = ({ fair }) => Math.round(fair * BARGAIN.floor);

// The prices that may follow, by the names of BARGAIN.moves.
export function getBids(bargain) {
  const floor = getFloor(bargain);
  const bids = Object.entries(BARGAIN.moves).map(([move, share]) => {
    const lower = Math.min(Math.round(bargain.amount * share), bargain.amount - 1);
    return [move, Math.max(lower, floor)];
  });
  return Object.fromEntries(bids);
}

// Gives the turn to the next one after `last` who is not ahead already.
function passTurn(passenger, last) {
  const { bargain } = passenger;
  const ids = [...passenger.talks.keys()];
  const start = ids.indexOf(last);
  const order = [...ids.slice(start + 1), ...ids.slice(0, start + 1)];
  const open = new Set(listOpen(passenger).map(([id]) => id));
  bargain.turn = order.find((id) => open.has(id) && id !== bargain.leader) ?? null;
  bargain.timeLeft = BARGAIN.turnTime;
  if (bargain.turn !== null) passenger.talks.get(bargain.turn).round++;
}

// Starts it once two drivers stand beside the passenger and one of them has named a price.
function start(passenger, open) {
  const quoted = open.filter(([, { quote }]) => quote !== null);
  if (open.length < 2 || quoted.length === 0) return;
  const getAmount = ([, { quotes, quote }]) => quotes[quote];
  const [leader, talk] = quoted.reduce((best, one) =>
    getAmount(one) < getAmount(best) ? one : best
  );
  const [fair] = talk.quotes;
  passenger.bargain = { fair, amount: getAmount([leader, talk]), leader };
  passTurn(passenger, leader);
}

// Ends it. The passenger thinks about the lowest price as about any other one.
function finish(passenger) {
  const { leader, amount, fair } = passenger.bargain;
  passenger.bargain = null;
  passenger.talks.get(leader).bid = { amount, share: amount / fair };
}

// Moves it on by `dt` seconds. Returns the drivers who are out of it now, as { gaveUp, undercut }: those who said
// nothing in time, and those who could not go any lower. `price` is then the one that nobody could beat, as
// { leader, amount }.
export function updateBargain(passenger, dt) {
  const out = { gaveUp: [], undercut: [], price: null };
  const open = listOpen(passenger);
  if (!passenger.bargain) {
    start(passenger, open);
    return out;
  }
  const { bargain } = passenger;
  const isHere = (driverId) => open.some(([id]) => id === driverId);
  if (!isHere(bargain.leader)) {
    // Whoever made the lowest price drove off, so that nobody has to beat it any more.
    passenger.bargain = null;
    for (const [id] of open) startAgain(passenger, id);
    return out;
  }
  if (bargain.amount <= getFloor(bargain)) {
    out.price = { leader: bargain.leader, amount: bargain.amount };
    out.undercut = open.map(([id]) => id).filter((id) => id !== bargain.leader);
    for (const id of out.undercut) closeForGood(passenger, id);
    finish(passenger);
    return out;
  }
  if (!isHere(bargain.turn)) passTurn(passenger, bargain.turn);
  if (bargain.turn === null) {
    finish(passenger);
    return out;
  }
  bargain.timeLeft -= dt;
  if (bargain.timeLeft <= 0) {
    out.gaveUp = [bargain.turn];
    giveUp(passenger, bargain.turn);
  }
  return out;
}

// Takes a driver out of it for good.
function giveUp(passenger, driverId) {
  closeForGood(passenger, driverId);
  passTurn(passenger, driverId);
}

// A driver whose turn it is makes a move: one of BARGAIN.moves, or 'giveUp'. Returns whether they gave up.
export function makeMove(passenger, driverId, move) {
  const { bargain } = passenger;
  if (bargain?.turn !== driverId) return false;
  if (move === 'giveUp') {
    giveUp(passenger, driverId);
    return true;
  }
  if (!Object.hasOwn(BARGAIN.moves, move)) return false;
  bargain.amount = getBids(bargain)[move];
  bargain.leader = driverId;
  passTurn(passenger, driverId);
  return false;
}
