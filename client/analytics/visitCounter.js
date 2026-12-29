// Google Analytics. The ID is in every page that uses it, so it is no secret.
const MEASUREMENT_ID = 'G-3T1D3HJNHL';
const SCRIPT_ADDRESS = 'https://www.googletagmanager.com/gtag/js';
// Only the published page counts, not somebody working on the game.
const COUNTED_HOST = 'mh12.bhatakgo.com';

// Whether visits to this page are counted at all.
export const isCountedPage = (hostname) => hostname === COUNTED_HOST;

// An address without what comes after "?" or "#", because an invite link has the room code there.
export function hideRoomCode(address) {
  if (!address) return '';
  const { origin, pathname } = new URL(address);
  return origin + pathname;
}

// Removes what Google Analytics stored in this browser.
function deleteCookies() {
  for (const cookie of document.cookie.split('; ')) {
    const [name] = cookie.split('=');
    if (/^_ga(_|$)/.test(name)) document.cookie = `${name}=; path=/; max-age=0`;
  }
}

// Counts visits and matches with Google Analytics. Nothing is loaded or sent before setAllowed(true).
export function createVisitCounter() {
  let isAllowed = false;
  let isLoaded = false;

  // Google's script reads this list, and expects the arguments object itself.
  function tell() {
    window.dataLayer.push(arguments);
  }

  function load() {
    isLoaded = true;
    window.dataLayer = [];
    tell('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted'
    });
    tell('js', new Date());
    tell('config', MEASUREMENT_ID, {
      page_location: hideRoomCode(window.location.href),
      page_referrer: hideRoomCode(document.referrer),
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      // Keeps the cookies away from the other sites of bhatakgo.com.
      cookie_domain: 'none'
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = `${SCRIPT_ADDRESS}?id=${MEASUREMENT_ID}`;
    document.head.append(script);
  }

  return {
    // Starts counting, or stops it and forgets this browser.
    setAllowed(allowed) {
      isAllowed = allowed;
      // Google's own switch, which also stops what its script sends by itself.
      window[`ga-disable-${MEASUREMENT_ID}`] = !allowed;
      if (!allowed) deleteCookies();
      else if (!isLoaded) load();
    },
    // Counts one event, such as a match that begins. Names and room codes must never be in `details`.
    count(name, details = {}) {
      if (isAllowed) tell('event', name, details);
    }
  };
}
