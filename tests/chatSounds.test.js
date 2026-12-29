import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CHAT_RECORDINGS, createChatSound } from '../client/audio/chatSound.js';
import { CHAT_SOUNDS, findChatSound } from '../shared/chatSounds.js';

describe('the sounds of the chat menu', () => {
  it('all have a recording', () => {
    const ids = CHAT_SOUNDS.map(({ id }) => id);
    expect(Object.keys(CHAT_RECORDINGS)).toEqual(ids);
    for (const id of ids) expect(existsSync(`public/sounds/chat/${id}.mp3`)).toBe(true);
    for (const { from, to } of Object.values(CHAT_RECORDINGS))
      expect(to).toBeGreaterThan(from);
  });

  it('are only those of the list', () => {
    expect(findChatSound('violin').name).toBe('Sad violin');
    for (const nonsense of ['nuclear', undefined, null, { id: 'violin' }, 3])
      expect(findChatSound(nonsense)).toBeUndefined();
  });

  it('cut each other off, also when the older one loads for longer', async () => {
    const stops = { slow: vi.fn(), quick: vi.fn() };
    let finishLoading;
    const recordings = {
      play: (id) =>
        id === 'slow'
          ? new Promise((resolve) => (finishLoading = () => resolve(stops.slow)))
          : Promise.resolve(stops.quick)
    };
    const chatSound = createChatSound(recordings);
    const slow = chatSound.play('slow');
    await chatSound.play('quick');
    finishLoading();
    await slow;
    expect(stops.slow).toHaveBeenCalledOnce();
    expect(stops.quick).not.toHaveBeenCalled();
    chatSound.stop();
    expect(stops.quick).toHaveBeenCalledOnce();
  });
});
