import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatchControl } from '../client/match/matchControl.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';

// What the player sees and hears needs a page, and is not looked at here.
const { count, playTick } = vi.hoisted(() => ({ count: vi.fn(), playTick: vi.fn() }));
vi.mock('../client/ui/matchHud.js', () => ({
  createMatchHud: () => ({ show() {}, update() {}, tell() {}, count })
}));
vi.mock('../client/audio/tickSound.js', () => ({ playTick }));
vi.mock('../client/ui/quotePanel.js', () => ({
  createQuotePanel: () => ({ show() {} })
}));

const map = loadMap();
const spots = findKerbSpots(map);
const [WAITING, FIRST_DROP, NEXT_DROP] = [10, 40, 60];

describe('the way on the mini map', () => {
  let match;
  beforeEach(() => {
    match = createMatchControl({ onView() {} });
    match.prepare(map);
    match.receive({
      players: [],
      timeLeft: 100,
      passengers: [{ spot: WAITING }],
      trip: null
    });
    match.move(spots[0], 1);
  });

  it('is not shown while nobody is on board, but those who wait are', () => {
    const { passengers, drop, way } = match.getPlaces();
    expect(passengers).toEqual([spots[WAITING]]);
    expect(drop).toBeNull();
    expect(way).toBeNull();
  });

  it('comes with the passenger and goes at once without them', () => {
    match.receive({ trip: { to: FIRST_DROP } });
    match.move(spots[0], 1.01);
    expect(match.getPlaces()).toMatchObject({
      drop: spots[FIRST_DROP],
      way: { spot: spots[FIRST_DROP] }
    });
    match.receive({ trip: null });
    expect(match.getPlaces()).toMatchObject({ drop: null, way: null, stalls: [] });
  });

  it('shows nobody else who waits while somebody is on board', () => {
    match.receive({ trip: { to: FIRST_DROP } });
    expect(match.getPlaces().passengers).toEqual([]);
    match.receive({ trip: null });
    expect(match.getPlaces().passengers).toEqual([spots[WAITING]]);
  });

  it('never leads to the drop-off of the trip before', () => {
    match.receive({ trip: { to: FIRST_DROP } });
    match.move(spots[0], 1.01);
    match.receive({ trip: { to: NEXT_DROP } });
    expect(match.getPlaces().way).toBeNull();
    match.move(spots[0], 1.02);
    expect(match.getPlaces().way.spot).toEqual(spots[NEXT_DROP]);
  });

  it('stays away when the match is left', () => {
    match.receive({ trip: { to: FIRST_DROP } });
    match.move(spots[0], 1.01);
    match.stop();
    expect(match.getPlaces()).toEqual({
      passengers: [],
      drop: null,
      way: null,
      stalls: []
    });
  });
});

describe('the last seconds in a room', () => {
  let match;
  // Shows the clock with so many seconds left.
  function showClock(timeLeft, now) {
    match.receive({ players: [], timeLeft });
    match.move(spots[0], now);
  }
  beforeEach(() => {
    count.mockClear();
    playTick.mockClear();
    match = createMatchControl({ onView() {} });
    match.prepare(map);
  });

  it('are announced at 30 without a tick, and tick from 10 on', () => {
    showClock(30, 1);
    expect(count).toHaveBeenLastCalledWith({ warning: 30 });
    expect(playTick).not.toHaveBeenCalled();
    showClock(10, 2);
    expect(count).toHaveBeenLastCalledWith({ count: 10 });
    expect(playTick).toHaveBeenLastCalledWith(false);
    showClock(3, 3);
    expect(playTick).toHaveBeenLastCalledWith(true);
  });

  it('are quiet once a team has won', () => {
    match.receive({ players: [], timeLeft: 8, isOver: true });
    match.move(spots[0], 1);
    expect(count).not.toHaveBeenCalled();
    expect(playTick).not.toHaveBeenCalled();
  });
});
