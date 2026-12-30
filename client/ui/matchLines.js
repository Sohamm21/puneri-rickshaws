import { describeGoal } from './goalLines.js';

// What passengers are called on the screen.
export const KIND_NAMES = {
  kaku: 'Kaku',
  office: 'Late IT employee',
  tourist: 'Tourist'
};

const LINES = {
  pickedUp: [
    'Basa, basa! Hold on to something.',
    'Meter? What meter? Let’s go.',
    'Seat belt? Hold the pipe.'
  ],
  tooHigh: {
    kaku: ['Kaku: “I asked for a ride, not the rickshaw.” Ask for less.'],
    office: ['“My loan costs less than that.” Ask for less.'],
    tourist: ['“The internet said half.” Ask for less.']
  },
  walkedOff: {
    kaku: ['Kaku walks. She walked to school in 1974 too.'],
    office: ['“I’ll work from home.” Passenger gone.'],
    tourist: ['“We’ll take photos and walk.” Passenger gone.']
  },
  tooSlow: {
    kaku: ['Too slow! Kaku found her own legs faster.'],
    office: ['Too slow! “I have a deadline, not a lifetime.”'],
    tourist: ['Too slow! “Is the rickshaw loading?” Passenger gone.']
  },
  undercut: ['Somebody asked for less. There goes your passenger.'],
  backOn: ['“It’s only one more corner. Pick up your bike!”'],
  gaveUp: [
    'You let that one go. Some fares don’t even pay for the chai.',
    'Too cheap for you. Let the other one starve.'
  ],
  crashed: [
    '“Kaka, the brake is the other one!”',
    '“I would like to arrive in one piece.”'
  ],
  rushHour: ['Rush hour! All new fares are 1.5 times higher.']
};
const CANCELLED = {
  potholes: ['One pothole too many! “My back and I are getting off.” No pay.'],
  crash: ['One crash too many! “I’ll take my chances on foot.” No pay.'],
  late: ['Too slow! “I could have walked there twice.” No pay.'],
  knockdown: ['You ran somebody over! Passenger gone, no pay.'],
  smoke: ['One cloud too many! “I will smell like a silencer for a week.” No pay.'],
  gutka: ['Gutka again! “This shirt was new. I’m getting off.” No pay.'],
  fall: ['Down you go! “I’ll walk, thanks.” No pay.'],
  time: ['Time’s up. The passenger on board pays nothing.']
};
const POTHOLE = ['“Was that a road or a well?”', '“My back remembers that one.”'];
// Below this mood the next thing that goes wrong could be the last one.
const NEARLY_OFF = 35;
const LAST_WARNING = '“One more thing and I get off!”';
const SMOKED = 'Smoke! You can’t see a thing.';
const COUGHING = ' Your passenger is coughing.';
const SMOKE_HITS = [
  (name) => `${name} drives through your smoke. Beautiful.`,
  (name) => `Got ${name}! That auto needs a wash.`
];
const SPAT_ON = 'Thoo! Gutka in your face.';
const DISGUSTED = ' Your passenger is disgusted.';
const SPIT_HITS = [
  (name) => `Got ${name}! Right in the face.`,
  (name) => `${name} is brown now. Sundar!`
];
const REFILLED = ['“Regular customer! Three more, bhau.”', 'Pocket full of gutka again.'];
const NO_GUTKA = 'No gutka left! Stop at a paan stall, the green leaf on the map.';
const TEAM_CLOSE = {
  own: { auto: 'One good fare and you win!', bike: 'One more trip and you win!' },
  other: {
    auto: 'The Autos are one fare away from winning!',
    bike: 'The Bikes are one trip away from winning!'
  }
};
const GOAL_CLOSE = {
  money: 'One good fare and you have it!',
  trips: 'One more trip and you have it!'
};
const NO_CHANGE = ['Sutte nahit!', 'Keep the change? Obviously.', 'Next!'];
const RESULTS = {
  won: [
    'The whole stand salutes you. For five minutes.',
    'Richest in Pune. Tea is on you.'
  ],
  lost: ['Tell everybody the meter was broken.', 'Blame the potholes. Everybody does.'],
  nothing: ['Not one rupee. A true artist refuses everybody.']
};

const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];

// What a passenger says while the fare is settled: when they ask, when the first one was too high, and while
// they think about it.
const BARGAINING = {
  ask: {
    kaku: [
      'Kiti ghenar? And I know the right fare.',
      'Meter ne chala. Or tell me a sum.'
    ],
    office: ['Fast, I have a meeting! How much?', 'My boss is calling. How much?'],
    tourist: ['Hello bhaiya! How much is it?', 'Is that the famous rickshaw? How much?']
  },
  askAgain: {
    kaku: ['Arey! For that I could buy the rickshaw. Less!'],
    office: ['My loan costs less than that. Less!'],
    tourist: ['The internet said half. Less, please!']
  },
  think: {
    kaku: ['Hmm… let me count my coins.'],
    office: ['Wait, let me check my balance…'],
    tourist: ['One second, converting…']
  }
};

// What they say while drivers bargain: to the one who is the cheapest, and to the others.
const OPEN_BARGAIN = {
  leading: {
    kaku: 'Good price. Let’s see if somebody has a better one.',
    office: 'Okay, you for now. Anybody cheaper? Fast!',
    tourist: 'Great! Does anybody go lower?'
  },
  behind: {
    kaku: 'And you? Less than that, or I go with them.',
    office: 'Can you beat that? Quick!',
    tourist: 'They are cheaper. And you?'
  }
};

// The words of a passenger of this `kind` in open bargaining, to somebody who is the cheapest or not.
export const sayPrice = (kind, isLeading) =>
  OPEN_BARGAIN[isLeading ? 'leading' : 'behind'][kind];

// The words of a passenger of this `kind` at a `moment` of BARGAINING.
export const saySomething = (kind, moment) => pick(BARGAINING[moment][kind]);

// What is said about smoke, with the `mood` of the passenger, or null without one.
function describeSmoke(mood) {
  if (mood === null) return SMOKED;
  return SMOKED + (mood < NEARLY_OFF ? ` ${LAST_WARNING}` : COUGHING);
}

// The same about gutka on the player's bike.
function describeSpit(mood) {
  if (mood === null) return SPAT_ON;
  return SPAT_ON + (mood < NEARLY_OFF ? ` ${LAST_WARNING}` : DISGUSTED);
}

// The words for an event of shared/match/match.js.
export function describeEvent({
  type,
  kind,
  amount,
  mood,
  reason,
  name,
  team,
  isOwn,
  goal
}) {
  if (type === 'goalSet') return `Your target: ${describeGoal(goal)}. Chala!`;
  if (type === 'goalClose') return GOAL_CLOSE[goal.kind];
  if (type === 'paid') return `₹${amount}. ${pick(NO_CHANGE)}`;
  if (type === 'cancelled') return pick(CANCELLED[reason]);
  if (type === 'smoked') return describeSmoke(mood);
  if (type === 'spatOn') return describeSpit(mood);
  if (type === 'spitHit') return pick(SPIT_HITS)(name);
  if (type === 'refilled') return pick(REFILLED);
  if (type === 'noGutka') return NO_GUTKA;
  if (type === 'left') return `${name} left the match.`;
  if (type === 'smokeHit') return pick(SMOKE_HITS)(name);
  if (type === 'teamClose') return TEAM_CLOSE[isOwn ? 'own' : 'other'][team];
  if (mood < NEARLY_OFF) return LAST_WARNING;
  if (type === 'pothole') return pick(POTHOLE);
  return pick(LINES[type][kind] ?? LINES[type]);
}

// A line below the final ranking, for a player who has earned `money` and has won or not.
export function describeResult(money, hasWon) {
  if (money === 0) return pick(RESULTS.nothing);
  return pick(hasWon ? RESULTS.won : RESULTS.lost);
}
