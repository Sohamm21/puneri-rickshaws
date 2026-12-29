import { isPhoneOrTablet } from '../input/touchScreen.js';

const STORAGE_KEY = 'mh12-full-screen-tip';

// Whether the browser can only hide its bars for a game on the home screen, as on an iPhone, and this is not
// that game yet. Android goes to full screen by itself, see fullScreen.js.
export function needsHomeScreen() {
  const isInstalled =
    navigator.standalone === true ||
    matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  return isPhoneOrTablet() && !document.documentElement.requestFullscreen && !isInstalled;
}

// Whether this browser has shown the tip before. Where nothing can be stored it shows up on every visit.
function wasShown() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberShown() {
  try {
    localStorage.setItem(STORAGE_KEY, 'shown');
  } catch {
    // Playing works without it.
  }
}

// Tells once how to put the game on the home screen, where it fills the whole screen. Another popup that is open
// goes first.
export function showFullScreenTip() {
  if (!needsHomeScreen() || wasShown()) return;
  const popup = document.getElementById('full-screen-tip');
  const show = () => popup.showModal();
  popup.addEventListener('close', rememberShown);
  document
    .getElementById('full-screen-tip-close')
    .addEventListener('click', () => popup.close());

  const other = document.querySelector('dialog[open]');
  if (other) other.addEventListener('close', show, { once: true });
  else show();
}
