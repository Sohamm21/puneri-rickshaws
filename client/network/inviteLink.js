import { cleanCode } from '../../shared/room.js';

const CODE_PARAMETER = 'room';

// The link that brings a friend to this page with the code filled in. Without a code, the link to
// the page itself.
export function getInviteLink(code) {
  const link = new URL(window.location.href);
  link.search = '';
  link.hash = '';
  if (code) link.searchParams.set(CODE_PARAMETER, code);
  return link.href;
}

// The link that opens WhatsApp with an invitation to a room, where the player picks who gets it.
export function getWhatsAppLink(code, inviteLink = getInviteLink(code)) {
  const message = `Race me in MH12! Room code ${code}\n${inviteLink}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

// The code in the link that opened this page. It may be incomplete, and is null without an invite.
export function getInvitedCode() {
  const invite = new URLSearchParams(window.location.search).get(CODE_PARAMETER);
  return invite === null ? null : cleanCode(invite);
}

// Keeps the address of the page equal to the room that the player is in, or to none. A reload then
// knows whether the player still wants the same room, or has opened a link to another one.
export function showCodeInAddress(code) {
  window.history.replaceState(null, '', getInviteLink(code));
}
