import { VOICES } from '../../shared/config.js';

// What an event of shared/match/match.js makes the passenger shout, or null. Falls and people who are run over are
// not among them, because the page knows of those before the server does.
function findMoment({ type, reason, mood = null, tip = 0 }) {
  if (type === 'crashed' || (type === 'cancelled' && reason === 'crash')) return 'crash';
  if (type === 'pothole' || (type === 'cancelled' && reason === 'potholes'))
    return 'bump';
  // Without a mood nobody sits in the back.
  if (type === 'smoked' && mood !== null) return 'cough';
  if (type === 'spatOn' && mood !== null) return 'disgust';
  if (type === 'blinded' && mood !== null) return 'dazzled';
  if (type === 'tooHigh') return 'tooMuch';
  if (type === 'walkedOff') return 'decline';
  if (type === 'paid' && tip > 0) return 'happy';
  if (type === 'ownHorn') return 'ownHorn';
  if (type === 'honkedAt') return 'rivalHorn';
  if (type === 'cancelled' && (reason === 'horn' || reason === 'rivalHorn'))
    return 'getOff';
  return null;
}

// Decides what is shouted when, and by whom. `getPassenger` returns the kind of passenger on board, or null,
// `isWoman` says whether a kind is one, `isOnBike` what is driven, `getNow` the time in seconds, and `play` gets
// { moment, isWoman, isOnBike, isInterrupting }.
export function createPassengerVoices({ getPassenger, isWoman, isOnBike, getNow, play }) {
  // Whoever was on board last. They are gone from the match before it tells why.
  let lastPassenger = null;
  // By what it is about: 'bump' or 'horn'.
  const nextComplaints = new Map();

  function shout(moment, isByWoman, isInterrupting = false) {
    play({ moment, isWoman: isByWoman, isOnBike: isOnBike(), isInterrupting });
  }

  // Shouts about something that happens often, but not each time. `topic` is 'bump' or 'horn'.
  function complain(topic, speaker, moment = topic) {
    const now = getNow();
    if (now < (nextComplaints.get(topic) ?? -Infinity)) return;
    nextComplaints.set(topic, now + VOICES.repeat[topic]);
    shout(moment, isWoman(speaker));
  }

  return {
    // An event of the match.
    tell(event) {
      lastPassenger = getPassenger() ?? lastPassenger;
      if (event.type === 'pickedUp') lastPassenger = event.kind;
      const speaker = event.kind ?? lastPassenger;
      const moment = findMoment(event);
      if (!moment || !speaker) return;
      if (moment === 'bump') complain('bump', speaker);
      else if (moment === 'ownHorn' || moment === 'rivalHorn')
        complain('horn', speaker, moment);
      else shout(moment, isWoman(speaker), moment === 'getOff');
    },
    // The bike went over. Without a passenger it is the rider who shouts.
    fall() {
      const passenger = getPassenger();
      shout('fall', passenger !== null && isWoman(passenger), true);
    },
    // Somebody was run over. Without a passenger, somebody on the street shouts.
    runOver() {
      const passenger = getPassenger();
      shout('runOver', passenger ? isWoman(passenger) : Math.random() < 0.5, true);
    },
    // A wheel went over a speed breaker. `hardness` is as in suspension.js.
    hitBreaker(hardness) {
      const passenger = getPassenger();
      if (passenger && hardness >= VOICES.breakerHardness) complain('bump', passenger);
    }
  };
}
