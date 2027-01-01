import { describeGoal } from './goalLines.js';

// What passengers are called on the screen.
export const KIND_NAMES = {
  kaku: 'Kaku',
  office: 'Late IT employee',
  tourist: 'Tourist'
};

// The same in front of what they say.
export const SPEAKER_NAMES = { kaku: 'Kaku', office: 'IT employee', tourist: 'Tourist' };

const LINES = {
  pickedUp: [
    ({ amount }) => `₹${amount}, done! Basa, basa! Hold on to something.`,
    ({ amount }) => `Deal, ₹${amount}! Seat belt? Hold the pipe.`,
    ({ amount }) => `₹${amount} it is. Pray first, then we go.`
  ],
  // Each says first what has happened.
  walkedOff: {
    kaku: [
      'Kaku said no! “For that money, I’ll drive and you sit behind.”',
      'Kaku said no! “I know your father. I am calling him.”',
      'Kaku said no and took the bus. It is full. She prefers it.'
    ],
    office: [
      'Refused! “For that I can sit in traffic in my own car.”',
      'Refused! “I’ll tell them I was on mute.”',
      'Refused! “Thank you for your interest. We went with my legs.”'
    ],
    tourist: [
      'Refused! “One star. I am typing it right now.”',
      'Refused! “The internet has a whole page about you.”',
      'Refused! “We’ll walk. The potholes look historic.”'
    ]
  },
  tooSlow: {
    kaku: [
      'Too slow, Kaku left! “Still thinking? Think alone.”',
      'Too slow, Kaku left! “My knees are faster than you.”'
    ],
    office: [
      'Too slow, passenger gone! “I closed two tickets while you thought.”',
      'Too slow, passenger gone! “This could have been an email.”'
    ],
    tourist: [
      'Too slow, passenger gone! “Is the rickshaw loading?”',
      'Too slow, passenger gone! “I think this one is a statue.”'
    ]
  },
  undercut: [
    ({ name, amount }) => `${name} took your passenger for ₹${amount}. Smile and wave.`,
    ({ name, amount }) => `Gone with ${name} for ₹${amount}! You keep the empty seat.`,
    ({ name, amount }) => `${name} said ₹${amount} and that was that. Next!`
  ],
  backOn: ['“It’s only one more corner. Pick up your bike!”'],
  gaveUp: [
    'You let that one go. Respect: 1. Rupees: 0.',
    'You let that one go. Let the other one starve.',
    'You let that one go. It would not even have paid the chai.'
  ],
  ranOver: [
    'You ran over your own passenger! Not getting in now.',
    'You ran over your own passenger! The brake is free of charge.'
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
  horn: [
    'Too much horn! “My ears got off already. I’m going with them.” No pay.',
    'Too much horn! “Marry that horn.” No pay.'
  ],
  rivalHorn: [
    ({ name }) => `${name} honked your passenger away! No pay.`,
    ({ name }) => `“I can’t take ${name}’s horn any more!” Passenger gone, no pay.`
  ],
  fall: ['Down you go! “I’ll walk, thanks.” No pay.'],
  time: ['Time’s up. The passenger on board pays nothing.']
};
const POTHOLE = ['“Was that a road or a well?”', '“My back remembers that one.”'];
// Below this mood the next thing that goes wrong could be the last one.
const NEARLY_OFF = 35;
const LAST_WARNING = '“One more thing and I get off!”';
const OWN_HORN = [
  '“Bas! It’s a horn, not a tabla.”',
  '“The signal is red. It can’t hear you.”',
  '“Kaka, leave the horn alone!”'
];
const HONKED_AT = [
  (name) => `${name}’s horn is driving your passenger mad. Get away!`,
  (name) => `“Tell ${name} to stop that horn!”`
];
const HONK_HITS = [
  (name) => `${name}’s passenger hates your horn. Keep going!`,
  (name) => `${name}’s passenger is holding both ears.`
];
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
const BLINDED = {
  front: [
    (name) => `${name}’s upper beam! You can’t see a thing.`,
    (name) => `Upper beam from ${name}! Dipper, bhau, dipper!`
  ],
  mirrors: [(name) => `${name}’s upper beam is in your mirrors.`]
};
const BLIND_HITS = [
  (names) => `${names} can’t see a thing now.`,
  (names) => `Upper beam on ${names}. Good evening!`
];
const BULB_BLOWN = [
  'Phut! The bulb has blown. It wasn’t a disco light.',
  'Bulb gone! Too much upper beam, too little brain.',
  'The bulb has blown. A new one is coming, on Pune time.'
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
const TIPPED = [
  'Smooth! Are you sure this is Pune?',
  'Not one bone broken.',
  'Chala, chai is paid.'
];
const NO_CHANGE = ['Sutte nahit!', 'Keep the change? Obviously.', 'Next!'];
const RESULTS = {
  won: [
    'The whole stand salutes you. For five minutes.',
    'Richest in Pune. Tea is on you.'
  ],
  lost: ['Tell everybody the meter was broken.', 'Blame the potholes. Everybody does.'],
  nothing: ['Not one rupee. A true artist refuses everybody.']
};

// What is good or bad for the player. Everything else is only said.
const TONES = {
  good: [
    'paid',
    'pickedUp',
    'goalClose',
    'rushHour',
    'refilled',
    'honkHit',
    'smokeHit',
    'spitHit',
    'blindHit'
  ],
  bad: [
    'cancelled',
    'walkedOff',
    'tooSlow',
    'undercut',
    'ranOver',
    'crashed',
    'pothole',
    'ownHorn',
    'honkedAt',
    'smoked',
    'spatOn',
    'blinded',
    'bulbBlown',
    'noGutka'
  ]
};

const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];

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

// Whether an event is 'good' or 'bad' for the player, or 'plain'.
export function getTone({ type, isOwn }) {
  if (type === 'teamClose') return isOwn ? 'good' : 'bad';
  return Object.keys(TONES).find((tone) => TONES[tone].includes(type)) ?? 'plain';
}

// The words for an event of shared/match/match.js.
export function describeEvent({
  type,
  kind,
  amount,
  tip = 0,
  mood,
  reason,
  name,
  team,
  isOwn,
  goal,
  side,
  names
}) {
  if (type === 'goalSet') return `Your target: ${describeGoal(goal)}. Chala!`;
  if (type === 'goalClose') return GOAL_CLOSE[goal.kind];
  if (type === 'paid' && tip > 0) return `₹${amount} and a ₹${tip} tip! ${pick(TIPPED)}`;
  if (type === 'paid') return `₹${amount}. ${pick(NO_CHANGE)}`;
  if (type === 'cancelled') {
    const why = pick(CANCELLED[reason]);
    return typeof why === 'function' ? why({ name }) : why;
  }
  if (type === 'honkHit') return pick(HONK_HITS)(name);
  if (type === 'honkedAt') return pick(HONKED_AT)(name);
  if (type === 'smoked') return describeSmoke(mood);
  if (type === 'spatOn') return describeSpit(mood);
  if (type === 'spitHit') return pick(SPIT_HITS)(name);
  if (type === 'blinded') return pick(BLINDED[side])(name);
  if (type === 'blindHit') return pick(BLIND_HITS)(names.join(' and '));
  if (type === 'bulbBlown') return pick(BULB_BLOWN);
  if (type === 'refilled') return pick(REFILLED);
  if (type === 'noGutka') return NO_GUTKA;
  if (type === 'left') return `${name} left the match.`;
  if (type === 'smokeHit') return pick(SMOKE_HITS)(name);
  if (type === 'teamClose') return TEAM_CLOSE[isOwn ? 'own' : 'other'][team];
  if (mood < NEARLY_OFF) return LAST_WARNING;
  if (type === 'ownHorn') return pick(OWN_HORN);
  if (type === 'pothole') return pick(POTHOLE);
  const line = pick(LINES[type][kind] ?? LINES[type]);
  return typeof line === 'function' ? line({ name, amount }) : line;
}

// A line below the final ranking, for a player who has earned `money` and has won or not.
export function describeResult(money, hasWon) {
  if (money === 0) return pick(RESULTS.nothing);
  return pick(hasWon ? RESULTS.won : RESULTS.lost);
}
