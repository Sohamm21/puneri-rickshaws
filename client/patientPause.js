import { pause } from './pause.js';

// Milliseconds after the last letter in which the next one is still expected.
const TYPING_PAUSE = 3000;
// Milliseconds between two looks at whether somebody is still typing.
const CHECK_PAUSE = 100;

const isTextField = (element) =>
  Boolean(element?.matches?.('input:not([type]), input[type="text"]'));

// Watches a page for somebody typing in a text field. Returns a function that says whether they are at it, or may
// go on any moment. A field that is hidden or left does not count.
export function watchTyping(page, getNow = () => performance.now()) {
  let lastTouched = -Infinity;
  for (const type of ['focusin', 'input']) {
    page.addEventListener(
      type,
      ({ target }) => {
        if (isTextField(target)) lastTouched = getNow();
      },
      true
    );
  }
  return () => isTextField(page.activeElement) && getNow() - lastTouched < TYPING_PAUSE;
}

// There is no page in the tests.
const isTyping = globalThis.document?.addEventListener
  ? watchTyping(document)
  : () => false;

// A pause for the long work of building the street, which also waits while somebody types. On a slow phone every
// letter would come late otherwise.
export async function patientPause() {
  await pause();
  while (isTyping()) await new Promise((resolve) => setTimeout(resolve, CHECK_PAUSE));
}
