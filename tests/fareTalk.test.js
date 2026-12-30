import { describe, expect, it } from 'vitest';
import { sayAsDriver, sayAsPassenger } from '../client/ui/fareTalk.js';
import { describeEvent } from '../client/ui/matchLines.js';
import { FARES, PASSENGER_KINDS } from '../shared/config.js';

const QUOTES = [90, 113, 135, 180];
const KINDS = Object.keys(PASSENGER_KINDS);
const ALL = FARES.quotes.length - 1;
const offer = { quotes: QUOTES, most: ALL, hasQuoted: false };

describe('the talk about the fare', () => {
  it('answers the very price that the driver has asked for', () => {
    for (const kind of KINDS)
      for (const [chosen, amount] of QUOTES.entries())
        expect(sayAsPassenger({ ...offer, kind, hasQuoted: true }, chosen)).toContain(
          `₹${amount}`
        );
  });

  it('names the price that was refused when they ask again', () => {
    for (const kind of KINDS)
      expect(sayAsPassenger({ ...offer, kind, most: 1 }, null)).toContain('₹135');
  });

  it('has the lowest price in every line to somebody who bargains', () => {
    for (const kind of KINDS)
      for (const isLeading of [true, false])
        for (let time = 0; time < 4; time++) {
          const bargain = {
            amount: 77,
            leader: 'Raju',
            isLeading,
            isOwnTurn: !isLeading
          };
          expect(sayAsPassenger({ ...offer, kind, bargain }, null)).toContain('₹77');
        }
  });

  it('never repeats a line at once', () => {
    const lines = Array.from({ length: 9 }, () =>
      sayAsPassenger({ ...offer, kind: 'kaku' })
    );
    lines.slice(1).forEach((line, i) => expect(line).not.toBe(lines[i]));
  });

  it('lets drivers say something else with a small step than with a big one', () => {
    const list = (...how) =>
      new Set(Array.from({ length: 12 }, () => sayAsDriver(...how)));
    const small = list(85, 100);
    for (const line of list(70, 100)) expect(small.has(line)).toBe(false);
    for (const line of list(100)) expect(small.has(line)).toBe(false);
  });

  it('says who took a passenger and for how much', () => {
    for (let time = 0; time < 9; time++) {
      const line = describeEvent({ type: 'undercut', name: 'Raju', amount: 57 });
      expect(line).toMatch(/Raju/);
      expect(line).toMatch(/₹57/);
    }
  });
});
