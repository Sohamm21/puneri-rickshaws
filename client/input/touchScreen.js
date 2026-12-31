// Whether this is a phone or tablet, where a finger is the main way to point. On a computer that can also be touched it
// is the mouse. This must not ask about hovering, because phones from Samsung say that they can.
export const isPhoneOrTablet = () => matchMedia('(pointer: coarse)').matches;

// Marks the page with the class `has-touch`, for the styles: at once on phones and tablets, and on a
// computer with a touch screen as soon as somebody touches it.
export function watchTouch() {
  const mark = () => document.documentElement.classList.add('has-touch');
  if (isPhoneOrTablet()) {
    mark();
    return;
  }
  function look({ pointerType }) {
    if (pointerType !== 'touch') return;
    mark();
    window.removeEventListener('pointerdown', look, true);
  }
  window.addEventListener('pointerdown', look, true);
}
