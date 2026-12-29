import { describe, expect, it } from 'vitest';
import { createStainedView } from '../client/bike/stainedView.js';
import { GUTKA } from '../shared/config.js';

const { stain: STAIN } = GUTKA;

describe('gutka on the view of a biker', () => {
  it('stays a while, fades and is gone', () => {
    const view = createStainedView();
    expect(view.isOn()).toBe(false);
    expect(view.wipe()).toBe(false);
    view.start();
    view.update(STAIN.time - STAIN.fadeTime - 0.1);
    expect(view.getShare()).toBe(1);
    view.update(STAIN.fadeTime / 2);
    expect(view.getShare()).toBeLessThan(0.7);
    view.update(STAIN.fadeTime);
    expect(view.isOn()).toBe(false);
    expect(view.getShare()).toBe(0);
  });

  it('is gone much sooner with enough wipes, and not with fewer', () => {
    const view = createStainedView();
    view.start();
    for (let i = 1; i < STAIN.wipes; i++) expect(view.wipe()).toBe(true);
    view.update(1);
    expect(view.isOn()).toBe(true);
    view.wipe();
    expect(view.wipe()).toBe(false);
    view.update(0.5);
    expect(view.isOn()).toBe(false);
  });

  it('is as thick as ever after another hit', () => {
    const view = createStainedView();
    view.start();
    for (let i = 0; i < STAIN.wipes; i++) view.wipe();
    view.start();
    expect(view.getShare()).toBe(1);
    expect(view.wipe()).toBe(true);
    view.reset();
    expect(view.isOn()).toBe(false);
  });
});
