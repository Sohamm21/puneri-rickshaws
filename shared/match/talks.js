import { FARES } from '../config.js';
import { acceptsQuote, acceptsShare } from './fares.js';

// What a driver and a passenger have said to each other. `most` is the highest quote that the driver
// may still make, `quote` the one just made, and `timeLeft` is null while they are not talking.
function createTalk() {
  return {
    timeLeft: null,
    quote: null,
    // The price at the end of open bargaining, as { amount, share }, instead of one of the quotes.
    bid: null,
    quotes: [],
    most: FARES.quotes.length - 1,
    refusals: 0,
    round: 0,
    // The driver has to go away and come back before they talk again.
    isOver: false,
    // The driver let the time run out, and this passenger never talks to them again.
    ranOut: false,
    wasTurnedDown: false
  };
}

const isTalking = ({ timeLeft }) => timeLeft !== null;
// Whether a driver has no chance left with a passenger, even after coming back.
const isSpent = ({ ranOut, refusals, most }) =>
  ranOut || refusals >= FARES.mostRefusals || most < 0;

// The talks that go on right now, as [driverId, talk].
export function listOpen({ talks }) {
  return [...talks].filter(([, talk]) => isTalking(talk));
}

// Ends the talk with a driver who gets no other try.
export function closeForGood(passenger, driverId) {
  endTalk(passenger, driverId);
  passenger.talks.get(driverId).ranOut = true;
}

// Lets a passenger never talk to a driver again, also if the two have not met yet.
export function refuseForGood(passenger, driverId) {
  if (!passenger.talks.has(driverId)) passenger.talks.set(driverId, createTalk());
  closeForGood(passenger, driverId);
}

// Asks a driver for a price again, as if they had just met.
export function startAgain(passenger, driverId) {
  const talk = passenger.talks.get(driverId);
  Object.assign(talk, { timeLeft: FARES.quoteTime, quote: null });
  talk.round++;
}

// Whether this passenger is done for good with a driver.
export function isDoneWith(passenger, driverId) {
  const talk = passenger.talks.get(driverId);
  return talk !== undefined && !isTalking(talk) && isSpent(talk);
}

// Starts to talk about the fare, with `quotes` in rupees. Returns false if the two are done with each
// other for now.
export function startTalk(passenger, driverId, quotes) {
  if (!passenger.talks.has(driverId)) passenger.talks.set(driverId, createTalk());
  const talk = passenger.talks.get(driverId);
  if (isTalking(talk) || talk.isOver || isSpent(talk)) return false;
  Object.assign(talk, { timeLeft: FARES.quoteTime, quote: null, quotes });
  talk.round++;
  return true;
}

// The driver asks for the quote numbered `option`. The passenger only answers in `settleTalks`.
export function makeQuote(passenger, driverId, option) {
  const talk = passenger.talks.get(driverId);
  if (!talk || !isTalking(talk) || talk.quote !== null || option > talk.most) return;
  talk.quote = option;
}

// Ends the talk because the driver said nothing or drove off. Returns whether that is the first time
// that they turn this passenger down.
export function endTalk(passenger, driverId) {
  const talk = passenger.talks.get(driverId);
  const isFirst = !talk.wasTurnedDown;
  Object.assign(talk, {
    timeLeft: null,
    quote: null,
    bid: null,
    isOver: true,
    wasTurnedDown: true
  });
  return isFirst;
}

// The driver has gone far enough away to come back for another try.
export function forgetTalk(passenger, driverId) {
  const talk = passenger.talks.get(driverId);
  if (talk && !isTalking(talk)) talk.isOver = false;
}

// Moves the clock of every talk on. Returns the drivers who ran out of time without a word, and who get
// no other try.
export function countDown(passenger, dt) {
  const silent = [];
  for (const [driverId, talk] of passenger.talks) {
    if (!isTalking(talk) || talk.quote !== null || talk.bid) continue;
    talk.timeLeft -= dt;
    if (talk.timeLeft > 0) continue;
    talk.ranOut = true;
    silent.push(driverId);
  }
  return silent;
}

const hasNamed = ({ quote, bid }) => quote !== null || bid !== null;
const getAmount = ({ quotes, quote, bid }) => (bid ? bid.amount : quotes[quote]);

// The highest quote that is lower than what a driver has just asked for, or -1.
function getNextMost({ quote, bid }) {
  return bid ? FARES.quotes.findLastIndex((share) => share < bid.share) : quote - 1;
}

// Lets the passenger answer once every driver beside them has made a quote. The lowest one is thought
// about first. Returns null while there is nothing to answer, or else { winner, amount, others,
// askedAgain, refused, isLeaving }: who drives them and for how much, who else had made a quote, who
// may go lower, who may not, and whether the passenger walks off.
export function settleTalks(passenger) {
  const { kind, stinginess } = passenger;
  const open = listOpen(passenger);
  if (open.length === 0 || !open.every(([, talk]) => hasNamed(talk))) return null;
  open.sort(([, first], [, second]) => getAmount(first) - getAmount(second));
  const accepted = open.find(([, { quote, bid }]) =>
    bid
      ? acceptsShare(kind, stinginess, bid.share)
      : acceptsQuote(kind, stinginess, quote)
  );
  const answer = { winner: null, amount: 0, others: [], askedAgain: [], refused: [] };
  if (accepted) {
    const others = open.filter((one) => one !== accepted).map(([driverId]) => driverId);
    const [winner, talk] = accepted;
    return { ...answer, winner, amount: getAmount(talk), others, isLeaving: false };
  }
  for (const [driverId, talk] of open) {
    talk.refusals++;
    talk.most = getNextMost(talk);
    Object.assign(talk, { quote: null, bid: null });
    const canGoLower = talk.refusals < FARES.mostRefusals && talk.most >= 0;
    talk.timeLeft = canGoLower ? FARES.quoteTime : null;
    if (canGoLower) talk.round++;
    (canGoLower ? answer.askedAgain : answer.refused).push(driverId);
  }
  return { ...answer, isLeaving: answer.askedAgain.length === 0 };
}
