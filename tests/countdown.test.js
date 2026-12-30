import { describe, expect, it } from 'vitest';
import { createCountdown } from '../client/match/countdown.js';

// Everything that is read while the clock runs from one time to another.
function run(countdown, from, to) {
  const heard = [];
  for (let time = from; time > to; time -= 0.1) {
    const news = countdown.read(time);
    if (news) heard.push(news.warning ?? news.count);
  }
  return heard;
}

describe('the end of the clock', () => {
  it('warns once at 30 seconds and counts from 10 to 1', () => {
    expect(run(createCountdown(), 45, -2)).toEqual([30, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it('repeats nothing when the clock of the room is set back a little', () => {
    const countdown = createCountdown();
    expect(run(countdown, 32, 7.5)).toEqual([30, 10, 9, 8]);
    expect(run(countdown, 8.4, 5.5)).toEqual([7, 6]);
  });

  it('says no wrong time to somebody who comes back late', () => {
    const countdown = createCountdown();
    expect(run(countdown, 22, 12)).toEqual([]);
    expect(run(countdown, 4.2, 0)).toEqual([5, 4, 3, 2, 1]);
  });

  it('begins again in the next match', () => {
    const countdown = createCountdown();
    run(countdown, 31, 0);
    expect(run(countdown, 300, 9.5)).toEqual([30, 10]);
  });
});
