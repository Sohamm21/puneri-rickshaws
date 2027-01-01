import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLeaveQuestion } from '../client/ui/leaveQuestion.js';

// Stands in for an element of the page, with only what the question uses.
function createElement() {
  const listeners = [];
  return {
    isOpen: false,
    textContent: '',
    showModal() {
      this.isOpen = true;
    },
    close() {
      this.isOpen = false;
    },
    addEventListener: (type, listener) => listeners.push(listener),
    click: () => listeners.forEach((listener) => listener())
  };
}

describe('the question before leaving on a phone', () => {
  let elements;
  const find = (id) => (elements[id] ??= createElement());
  const ask = (isAlone = true) => {
    const onLeave = vi.fn();
    const question = createLeaveQuestion({ isAlone: () => isAlone, onLeave });
    find('leave-street').click();
    return { question, onLeave };
  };

  beforeEach(() => {
    elements = {};
    vi.stubGlobal('document', { getElementById: find });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('leaves only once it is confirmed', () => {
    const { onLeave } = ask();
    expect(find('leave-question').isOpen).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
    find('leave-go').click();
    expect(onLeave).toHaveBeenCalledOnce();
    expect(find('leave-question').isOpen).toBe(false);
  });

  it('goes on driving after "Stay"', () => {
    const { onLeave } = ask();
    find('leave-stay').click();
    expect(find('leave-question').isOpen).toBe(false);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('says what it costs, alone and in a room', () => {
    ask(true);
    expect(find('leave-cost').textContent).toContain('your money');
    ask(false);
    expect(find('leave-cost').textContent).toContain('cannot come back');
  });

  it('goes away when the match is over', () => {
    const { question, onLeave } = ask();
    question.close();
    expect(find('leave-question').isOpen).toBe(false);
    expect(onLeave).not.toHaveBeenCalled();
  });
});
