import { FARES } from '../../shared/config.js';

// What passengers and drivers say while a fare is settled. Every line answers the one before it, so that it reads as one
// talk. `price` is the sum in question as text, and `name` the driver who asks for it.

const { quotes: SHARES } = FARES;

// The passenger asks what it costs.
const ASK = {
  kaku: [
    () => 'I have taken this road since 1974. So, how much?',
    () => 'Meter is broken, I suppose? Tell me a price.',
    () => 'Look at my face and then tell me a price.'
  ],
  office: [
    () => 'Bhau, my meeting began five minutes ago. How much?',
    () => 'The app says 14 minutes. What do you say?',
    () => 'My manager is typing… Quick, how much?'
  ],
  tourist: [
    () => 'Is this the famous Pune rickshaw? How much?',
    () => 'The hotel said never pay the first price. So, how much?',
    () => 'Do you take cards? No? Okay, how much?'
  ]
};

// Then they think about the price, from the right one to twice as much.
const THINK = {
  kaku: [
    (price) => `${price}? That is correct. What is wrong with you?`,
    (price) => `${price}… wait, I am counting my coins.`,
    (price) => `${price}! Does your mother know what you charge?`,
    (price) => `${price}?! I want a ride, not the rickshaw!`
  ],
  office: [
    (price) => `${price}? That is one coffee. Wait…`,
    (price) => `${price}… I have to ask finance. That is my wallet.`,
    (price) => `${price}?! Is that surge pricing?`,
    (price) => `${price}?! For that I need a loan approval.`
  ],
  tourist: [
    (price) => `${price}? The airport tea cost more!`,
    (price) => `${price}… one second, I am converting.`,
    (price) => `${price}? The blog said half of that.`,
    (price) => `${price}?! Do you come with it as a guide?`
  ]
};

// They have refused `price` and give the driver one more chance.
const ASK_AGAIN = {
  kaku: [
    (price) => `Not ${price}. Say it again, properly this time.`,
    (price) => `${price}? I will walk and tell everybody why. Less!`
  ],
  office: [
    (price) => `${price} is over budget. Revise and resend.`,
    (price) => `${price}? Even my EMI is laughing. Less!`
  ],
  tourist: [
    (price) => `The blog says: refuse once. So no to ${price}. Less?`,
    (price) => `${price} was my train from Mumbai. Less, please!`
  ]
};

// Several drivers stand there, and it is the player's turn to beat somebody else's price.
const YOUR_TURN = {
  kaku: [
    (price, name) => `${name} says ${price}. And you, only here to watch?`,
    (price, name) => `Hear that? ${price}. ${name} was raised well. And you?`,
    (price) => `${price} from the other one. You have a mouth too, na?`
  ],
  office: [
    (price, name) => `${name} is at ${price}. Can you beat it by now?`,
    (price) => `Best offer is ${price}. Your counter? I am late!`,
    (price, name) => `${price} from ${name}. Don’t make me open an Excel.`
  ],
  tourist: [
    (price, name) => `${name} says ${price}. This is so exciting! And you?`,
    (price) => `${price} over there! Do I hear less?`,
    (price) => `${price}, going once… bhaiya?`
  ]
};

// The player is the cheapest, and the others think.
const YOU_LEAD = {
  kaku: [
    (price) => `${price} from you. Now watch the other one sweat.`,
    (price) => `${price}. Good. Stand there and don’t change your mind.`,
    (price) => `${price}! See, it hurts only the first time.`
  ],
  office: [
    (price) => `${price}, you are shortlisted. One more round.`,
    (price) => `Noted, ${price}. Checking the competition…`,
    (price) => `${price}? Approved. Unless somebody goes lower.`
  ],
  tourist: [
    (price) => `${price}! You are winning! Am I doing this right?`,
    (price) => `${price}! Wait, the other one looks angry.`,
    (price) => `${price}! My friends will never believe this.`
  ]
};

// Two others are at it, and the player waits.
const OTHERS = {
  kaku: [
    () => 'One at a time! This is not the vegetable market.',
    () => 'You wait. I am enjoying this.'
  ],
  office: [
    () => 'Please hold. You are number three in the queue.',
    () => 'Your turn is coming. So is my deadline.'
  ],
  tourist: [() => 'Everybody is so friendly here!', () => 'Wait, let me film this.']
};

// What a driver says with a price: the first one, a little less, or a lot less.
const DRIVER = {
  first: [
    'Best rate on FC Road.',
    'Sit first, talk later.',
    'The meter is only decoration.'
  ],
  lower: [
    'Fine, one chai less today.',
    'Only because it is you.',
    'My petrol is crying.',
    'Okay, but don’t tell the stand.'
  ],
  drop: [
    'Forget profit. This is about respect!',
    'Take it! I’ll sell the mirror.',
    'Now let me see who beats that.',
    'My family must never hear of this.'
  ]
};
// A new price below this share of the last one is a lot less.
const DROP_BELOW = 0.78;

const heard = new Map();

// The next one of some lines, so that none comes twice in a row.
function takeNext(lines) {
  const last = heard.get(lines) ?? Math.floor(Math.random() * lines.length);
  const next = (last + 1) % lines.length;
  heard.set(lines, next);
  return lines[next];
}

// What the passenger of an `offer` of shared/match/match.js says now. `chosen` is the number of the quote that the
// player has just asked for.
export function sayAsPassenger({ kind, quotes, most, hasQuoted, bargain }, chosen) {
  if (bargain) {
    const { amount, leader, isLeading, isOwnTurn } = bargain;
    const lines = isLeading ? YOU_LEAD : isOwnTurn ? YOUR_TURN : OTHERS;
    // People use the first name.
    return takeNext(lines[kind])(`₹${amount}`, leader.split(' ')[0]);
  }
  if (hasQuoted && quotes[chosen]) return THINK[kind][chosen](`₹${quotes[chosen]}`);
  const isAgain = most < SHARES.length - 1;
  if (isAgain) return takeNext(ASK_AGAIN[kind])(`₹${quotes[most + 1]}`);
  return takeNext(ASK[kind])();
}

// What a driver says who asks for `amount` after somebody had asked for `before`, or nobody yet.
export function sayAsDriver(amount, before = null) {
  if (before === null) return takeNext(DRIVER.first);
  return takeNext(amount < before * DROP_BELOW ? DRIVER.drop : DRIVER.lower);
}
