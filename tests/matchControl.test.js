import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatchControl } from '../client/match/matchControl.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';

// What the player sees needs a page, and is not looked at here.
vi.mock('../client/ui/matchHud.js', () => ({
  createMatchHud: () => ({ show() {}, update() {}, tell() {} })
}));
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
