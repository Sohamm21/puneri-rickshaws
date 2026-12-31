// Opens and closes one of the big dialogs, such as "How to play". `closeButton` is the cross in its corner.
// Returns { open, close }.
export function createDialog(dialog, closeButton) {
  // Browsers also mark the focus of a radio button that was clicked, so the page keeps track of who uses keys.
  dialog.addEventListener('pointerdown', () => dialog.classList.remove('has-keys'));
  closeButton.addEventListener('click', () => dialog.close());
  // A match may go on behind it, and Esc must not open the settings too. Before all others who listen, and only when
  // keys go down, so that a key that was held already can still be let go.
  window.addEventListener(
    'keydown',
    (event) => {
      if (!dialog.open) return;
      event.stopPropagation();
      dialog.classList.add('has-keys');
    },
    true
  );

  return {
    open() {
      dialog.classList.remove('has-keys');
      dialog.showModal();
    },
    close: () => dialog.close()
  };
}
