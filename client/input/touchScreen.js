// Whether this is a phone or tablet, and not a computer that can also be touched.
export const isPhoneOrTablet = () =>
  matchMedia('(hover: none) and (pointer: coarse)').matches;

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
