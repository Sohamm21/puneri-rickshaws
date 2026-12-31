import { LINE } from '../../shared/config.js';

const MOST_ANSWERS = 3;
// How bad each state is. Nothing hides a worse one.
const STATES = ['good', 'slow', 'lost'];

// The middle one of some numbers.
const getMiddle = (numbers) =>
  numbers.toSorted((one, other) => one - other)[Math.floor(numbers.length / 2)];

// Judges the line to the server from what arrives and when. All times are in seconds. Browsers say nothing about a line
// that is dead or very slow, they only tell when it was closed.
export function createLineWatch(startTime) {
  let heardAt = startTime;
  let checkedAt = startTime;
  // When the question without an answer was asked, or null, and when the next one is due.
  let askedAt = null;
  let nextQuestion = startTime;
  let answers = [];
  let troubleAt = -Infinity;
  let shown = 'good';
  let shownSince = -Infinity;

  // Begins again, because the line is a new one or the page was asleep.
  function restart(now) {
    heardAt = now;
    askedAt = null;
    nextQuestion = now;
    answers = [];
    troubleAt = -Infinity;
  }

  // Something has arrived from the server.
  function hear(now) {
    heardAt = now;
  }

  // The answer to the last question has arrived.
  function takeAnswer(now) {
    hear(now);
    if (askedAt === null) return;
    answers = [...answers, now - askedAt].slice(-MOST_ANSWERS);
    askedAt = null;
  }

  // Whether to ask the server now. Never twice at once, or nobody could tell which question an answer belongs to.
  function wantsToAsk(now) {
    if (askedAt !== null || now < nextQuestion) return false;
    askedAt = now;
    nextQuestion = now + LINE.askPause;
    return true;
  }

  const getWait = (now) => (askedAt === null ? 0 : now - askedAt);
  const getSilence = (now) => now - heardAt;

  function isInTrouble(now) {
    const { silence, answer } = LINE.slow;
    return (
      Math.max(getSilence(now), getWait(now)) > silence ||
      (answers.length > 0 && getMiddle(answers) > answer)
    );
  }

  // Call every LINE.checkPause. `isDown` says that the line is closed and the page tries to get another one. Returns
  // what the player should see as `state`, 'good', 'slow' or 'lost', and whether to give the line up as `isDead`.
  function check(now, isDown) {
    // A phone that was locked has heard nothing meanwhile, which is no fault of the line.
    if (now - checkedAt > LINE.slow.silence) restart(now);
    checkedAt = now;
    if (!isDown && isInTrouble(now)) troubleAt = now;
    const isSlow = now - troubleAt < LINE.slow.calm;
    const state = isDown ? 'lost' : isSlow ? 'slow' : 'good';
    const isWorse = STATES.indexOf(state) > STATES.indexOf(shown);
    if (state !== shown && (isWorse || now - shownSince >= LINE.leastNotice)) {
      shown = state;
      shownSince = now;
    }
    return { state: shown, isDead: !isDown && getSilence(now) > LINE.deadAfter };
  }

  return {
    restart,
    hear,
    takeAnswer,
    wantsToAsk,
    check,
    // Whether what is sent now would only pile up.
    isStuck: (now) =>
      Math.max(getSilence(now), getWait(now) - LINE.slow.answer) > LINE.holdMovesAfter
  };
}
