import { expect, test } from 'vitest';
import { getWhatsAppLink } from '../client/network/inviteLink.js';

test('WhatsApp gets the room code and the whole invite link', () => {
  const invite = 'https://example.com/?room=AB12';
  const link = new URL(getWhatsAppLink('AB12', invite));
  expect(link.origin).toBe('https://wa.me');
  expect(link.searchParams.get('text')).toBe(
    `Race me in MH12! Room code AB12\n${invite}`
  );
});
