import { describe, expect, it } from 'vitest';
import { layoutText } from '../client/signwriting.js';
import { TEXT_STYLES } from '../shared/looks.js';

const AREA = { width: 800, height: 440 };
// Every letter is as wide as half its height.
const measure = (line) => ({ width: line.length * 50, ascent: 70, descent: 20 });
const lay = (text, style) => layoutText(text, style, AREA, measure);

describe('text on the back of an auto', () => {
  it.each(TEXT_STYLES.map((style) => style.id ?? style))(
    'stays within the canvas as %s, however long it is',
    (style) => {
      for (const text of ['A', 'HORN OK PLEASE', 'AAAAAAAAAAAAAAAAAAAAAAAA']) {
        const { textWidth, bend, size, angle, ascent, descent, lines } = lay(text, style);
        const lineHeight = size * (ascent + descent) * lines.length;
        const across = textWidth * Math.cos(angle) + lineHeight * Math.sin(angle);
        const up = textWidth * Math.sin(angle) + lineHeight * Math.cos(angle) + bend;
        expect(across).toBeLessThanOrEqual(AREA.width * 1.001);
        expect(up).toBeLessThanOrEqual(AREA.height * 1.001);
      }
    }
  );

  it('goes from corner to corner as one line when it is diagonal', () => {
    const { lines, textWidth, angle, squeeze } = lay('HORN OK PLEASE', 'diagonal');
    expect(lines).toEqual(['HORN OK PLEASE']);
    expect(squeeze).toBe(1);
    expect(textWidth * Math.cos(angle)).toBeGreaterThan(AREA.width * 0.7);
  });

  it('takes two lines when that makes long words larger', () => {
    expect(lay('SHUBH VIVAH PUNE 2026', 'straight').lines).toHaveLength(2);
    expect(lay('PUNE', 'straight').lines).toHaveLength(1);
    expect(lay('', 'straight')).toBeNull();
  });
});
