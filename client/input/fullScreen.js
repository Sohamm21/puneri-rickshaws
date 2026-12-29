import { isPhoneOrTablet } from './touchScreen.js';

// Hides the bars of the browser on a phone or tablet. Only works during a tap. Safari on an iPhone cannot do it,
// so there the game has to be put on the home screen, which public/manifest.webmanifest is for.
export async function enterFullScreen() {
  const page = document.documentElement;
  if (!isPhoneOrTablet() || document.fullscreenElement || !page.requestFullscreen) return;
  try {
    await page.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    // The browser does not want to. The game fits between its bars too.
  }
}
