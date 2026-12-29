import { describe, expect, it } from 'vitest';
import { getMatchEvent } from '../client/analytics/matchEvents.js';
import { hideRoomCode, isCountedPage } from '../client/analytics/visitCounter.js';

const room = { mode: 'mafia', players: [{ name: 'Asha' }, { name: 'Ravi' }] };

describe('counting visits', () => {
  it('only counts the published page', () => {
    expect(isCountedPage('mh12.bhatakgo.com')).toBe(true);
    expect(isCountedPage('localhost')).toBe(false);
    expect(isCountedPage('www.bhatakgo.com')).toBe(false);
  });

  it('never tells the room code', () => {
    expect(hideRoomCode('https://mh12.bhatakgo.com/?room=ABCD#top')).toBe(
      'https://mh12.bhatakgo.com/'
    );
    expect(hideRoomCode('')).toBe('');
  });
});

describe('counting matches', () => {
  it('counts a match in a room without the names in it', () => {
    const details = { mode: 'mafia', players: 2 };
    expect(getMatchEvent('loading', 'driving', room)).toEqual({
      name: 'match_started',
      details
    });
    expect(getMatchEvent('driving', 'results', room)).toEqual({
      name: 'match_finished',
      details
    });
  });

  it('does not count a match again after a reload', () => {
    expect(getMatchEvent('home', 'driving', room)).toBeNull();
    expect(getMatchEvent('home', 'results', room)).toBeNull();
  });

  it('counts somebody who practises alone, also the second time', () => {
    const event = { name: 'match_started', details: { mode: 'alone', players: 1 } };
    expect(getMatchEvent('home', 'driving', null)).toEqual(event);
    expect(getMatchEvent('results', 'driving', null)).toEqual(event);
  });

  it('counts nothing for somebody who leaves', () => {
    expect(getMatchEvent('driving', 'home', room)).toBeNull();
    expect(getMatchEvent('lobby', 'loading', room)).toBeNull();
  });
});
