import { describe, expect, it } from 'vitest';
import { createLineWatch } from '../client/network/lineWatch.js';
import { LINE, MOVES, ROOM } from '../shared/config.js';

// Watches a line for `seconds`. `getAnswerTime(time)` says how long an answer to a question of then takes, and
// `isSilent(time)` whether nothing else arrives. Returns the states that were shown, and when it was given up.
function watch(seconds, { getAnswerTime = () => 0.1, isSilent = () => false }) {
  const line = createLineWatch(0);
  const states = [];
  let answerAt = Infinity;
  let deadAt = null;
  for (let time = 0; time < seconds; time += LINE.checkPause) {
    if (!isSilent(time)) line.hear(time);
    if (time >= answerAt) {
      line.takeAnswer(answerAt);
      answerAt = Infinity;
    }
    const { state, isDead } = line.check(time, false);
    if (states.at(-1) !== state) states.push(state);
    if (isDead) deadAt ??= time;
    if (line.wantsToAsk(time)) answerAt = time + getAnswerTime(time);
  }
  return { states, deadAt };
}

describe('the watch on the line', () => {
  it('says nothing about a good one, nor about a single late answer', () => {
    expect(watch(30, {}).states).toEqual(['good']);
    const getAnswerTime = (time) => (time > 10 && time < 11 ? 2 : 0.1);
    expect(watch(30, { getAnswerTime }).states).toEqual(['good']);
  });

  it('says once that it is slow, and once that it is fine again', () => {
    const getAnswerTime = (time) => (time > 10 && time < 20 ? 1.5 : 0.1);
    expect(watch(40, { getAnswerTime }).states).toEqual(['good', 'slow', 'good']);
  });

  it('gives a line up from which nothing comes any more, after saying that it is slow', () => {
    const { states, deadAt } = watch(30, {
      getAnswerTime: () => Infinity,
      isSilent: (time) => time > 5
    });
    expect(states).toEqual(['good', 'slow']);
    expect(deadAt).toBeGreaterThan(5 + LINE.deadAfter - LINE.checkPause);
    expect(deadAt).toBeLessThan(5 + LINE.deadAfter + 2 * LINE.checkPause);
  });

  it('does not blame the line for the time that a phone was locked', () => {
    const line = createLineWatch(0);
    expect(line.check(300, false)).toEqual({ state: 'good', isDead: false });
  });

  it('shows a short break long enough to read it', () => {
    const line = createLineWatch(0);
    expect(line.check(1, true).state).toBe('lost');
    line.restart(1.2);
    expect(line.check(1.5, false).state).toBe('lost');
    expect(line.check(1 + LINE.leastNotice, false).state).toBe('good');
  });

  it('holds back moves before they are too many for the server at once', () => {
    const line = createLineWatch(0);
    line.wantsToAsk(0);
    line.takeAnswer(0.1);
    let sent = 0;
    // The server still comes through, but nothing gets to it.
    for (let time = 0.1; time < 30; time += 1 / MOVES.perSecond) {
      line.hear(time);
      line.wantsToAsk(time);
      if (!line.isStuck(time)) sent++;
    }
    expect(sent).toBeLessThan(ROOM.mostMessagesPerSecond * 0.7);
  });
});
