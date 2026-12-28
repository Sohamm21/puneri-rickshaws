import { STREET_SHARING } from '../../shared/config.js';

// Remembers who had an accident on this page before the server knew about it. Until it does, what it
// sends about them is out of date. All times are in seconds.
export function createHolds() {
  const held = new Map();

  // Lets `someone` go their own way from `now` on.
  function add(someone, now) {
    held.set(someone, { isConfirmed: false, until: now + STREET_SHARING.confirmTime });
  }

  // The server knows, so the next snapshot is right again.
  function confirm(someone) {
    if (held.has(someone)) held.get(someone).isConfirmed = true;
  }

  // Call when a snapshot arrives. Lets go of everybody that it is right about, and of those whose
  // accident the server does not believe.
  function release(now) {
    for (const [someone, { isConfirmed, until }] of held) {
      if (isConfirmed || now > until) held.delete(someone);
    }
  }

  return {
    add,
    confirm,
    release,
    has: (someone) => held.has(someone),
    clear: () => held.clear()
  };
}
