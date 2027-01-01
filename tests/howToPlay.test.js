import { describe, expect, it } from 'vitest';
import { KEY_GROUPS, RULES, TOUCHES } from '../client/ui/howToPlayTexts.js';
import { BARGAIN, FARES, GUTKA, MATCH, TEAMS, UPPER_BEAM } from '../shared/config.js';
import { MODES } from '../shared/modes.js';

// All words of a mode in one line.
const readRules = ({ goal, steps, notes }) =>
  [goal, ...[...steps, ...notes].flatMap(({ title, text }) => [title, text])].join(' ');

describe('how to play', () => {
  it('explains every mode that can be chosen', () => {
    expect(Object.keys(RULES)).toEqual(MODES.map(({ id }) => id));
    for (const { name, goal, steps, notes } of Object.values(RULES)) {
      expect(name && goal).toBeTruthy();
      expect(steps.length).toBeGreaterThan(0);
      expect(notes.length).toBeGreaterThan(0);
    }
  });

  it('has the numbers of the config in both modes', () => {
    for (const rules of Object.values(RULES)) {
      const words = readRules(rules);
      expect(words).toContain(`${MATCH.length / 60} minutes`);
      expect(words).toContain(`within ${FARES.quoteTime} seconds`);
      expect(words).toContain(`${FARES.mostRefusals} refusals`);
      expect(words).toContain(`Last ${MATCH.rushLength} seconds`);
      expect(words).toContain(`${MATCH.rushDemand} times`);
      expect(words).toContain(`${UPPER_BEAM.bulb.flashes} flashes within`);
    }
  });

  it('has the numbers of each mode only there', () => {
    const autos = readRules(RULES.autos);
    const mafia = readRules(RULES.mafia);
    expect(autos).toContain(`${BARGAIN.turnTime} seconds`);
    expect(autos).not.toMatch(/gutka|smoke/i);
    expect(mafia).toContain(`₹${TEAMS.perMember.auto}`);
    expect(mafia).toContain(`${TEAMS.perMember.bike} trips`);
    expect(mafia).toContain(`you have ${GUTKA.spits}`);
  });

  it('promises nothing that is not built', () => {
    for (const rules of Object.values(RULES))
      expect(readRules(rules)).not.toMatch(/steal|cop|police/i);
  });

  it('says what every control does', () => {
    const keys = KEY_GROUPS.flatMap(({ controls }) => controls);
    for (const { action } of [...keys, ...TOUCHES]) expect(action).toBeTruthy();
    // Nobody finds two meanings for one key.
    const names = keys.flatMap((control) => control.keys);
    expect(new Set(names).size).toBe(names.length);
  });
});
