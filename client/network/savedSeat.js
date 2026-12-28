const STORAGE_KEY = 'puneri-rickshaws-seat';

// Remembers the seat of this tab while its page is being left, so that a reload gets it back.
// `getSeat` returns { code, token }, or null outside a room. It is not kept all the time, because
// a duplicated tab copies what is stored and would then take the seat away from the first one.
export function keepSeatOverReload(getSeat) {
  const save = () => {
    const seat = getSeat();
    if (seat) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(seat));
  };
  // Private windows can refuse to store anything. Playing works without it.
  const attempt = (action) => () => {
    try {
      action();
    } catch {
      // The player joins again with the code.
    }
  };
  window.addEventListener('pagehide', attempt(save));
  // Phones can close a page in the background without telling it.
  document.addEventListener(
    'visibilitychange',
    attempt(() => (document.hidden ? save() : sessionStorage.removeItem(STORAGE_KEY)))
  );
}

// Returns the seat that this tab had before the reload, or null. Works only once.
export function takeSavedSeat() {
  try {
    const seat = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    sessionStorage.removeItem(STORAGE_KEY);
    return typeof seat?.token === 'string' && typeof seat.code === 'string' ? seat : null;
  } catch {
    return null;
  }
}
