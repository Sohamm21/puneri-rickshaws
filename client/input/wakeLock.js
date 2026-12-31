// Keeps the screen of a phone from going dark while nobody touches it, where the browser can do that and allows it.
// `setWanted(isWanted)` says whether it should stay on. Playing works without it, so nothing happens if it cannot.
export function createWakeLock(device = navigator, page = document) {
  let isWanted = false;
  let isAsking = false;
  // What the browser gave for this, or null.
  let lock = null;

  async function ask() {
    if (!isWanted || lock || isAsking || page.hidden || !device.wakeLock) return;
    isAsking = true;
    try {
      const given = await device.wakeLock.request('screen');
      // The browser takes it back whenever the page is hidden.
      given.addEventListener('release', () => {
        if (lock === given) lock = null;
      });
      lock = given;
    } catch {
      // Refused, as with an almost empty battery.
    } finally {
      isAsking = false;
    }
    // The player may be back in the menu by now.
    if (!isWanted) giveBack();
  }

  function giveBack() {
    const given = lock;
    lock = null;
    given?.release().catch(() => {});
  }

  page.addEventListener('visibilitychange', ask);

  return {
    setWanted(isOn) {
      isWanted = isOn;
      if (isOn) ask();
      else giveBack();
    }
  };
}
