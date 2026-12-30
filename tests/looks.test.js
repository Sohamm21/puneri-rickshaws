import { describe, expect, it } from 'vitest';
import {
  AUTO_LOOKS,
  BACK_TEXT_LENGTH,
  BIKE_LOOKS,
  BOTTOM_TEXT_LENGTH,
  cleanBackText,
  cleanBottomText,
  cleanLook,
  TEXT_STYLES
} from '../shared/looks.js';

const DEFAULT = {
  auto: 'classic',
  bike: 'classic',
  text: '',
  textStyle: 'straight',
  bottomText: ''
};

describe('cleanLook', () => {
  it('keeps every look that can be chosen', () => {
    for (const { id } of AUTO_LOOKS) expect(cleanLook({ auto: id }).auto).toBe(id);
    for (const { id } of BIKE_LOOKS) expect(cleanLook({ bike: id }).bike).toBe(id);
    for (const { id } of TEXT_STYLES)
      expect(cleanLook({ textStyle: id }).textStyle).toBe(id);
  });

  it('falls back to the classic look for anything else', () => {
    for (const look of [undefined, null, 'night', 7, {}, []])
      expect(cleanLook(look)).toEqual(DEFAULT);
    expect(
      cleanLook({ auto: 'college', bike: 'wedding', textStyle: 3, text: {} })
    ).toEqual(DEFAULT);
    expect(cleanLook({ auto: 'constructor', bike: '__proto__' })).toEqual(DEFAULT);
  });
});

describe('cleanBackText', () => {
  it('keeps Marathi, signs and small letters', () => {
    expect(cleanBackText('  आई  चा आशीर्वाद! ')).toBe('आई चा आशीर्वाद!');
    expect(cleanBackText('Horn OK please')).toBe('Horn OK please');
  });

  it('shortens a long text and drops hidden characters', () => {
    expect([...cleanBackText('a'.repeat(200))]).toHaveLength(BACK_TEXT_LENGTH);
    expect([...cleanBottomText('a'.repeat(200))]).toHaveLength(BOTTOM_TEXT_LENGTH);
    expect(cleanBackText('one\u202e\ntwo')).toBe('one two');
    expect(cleanBackText('\u200d\u3164')).toBe('');
  });
});
