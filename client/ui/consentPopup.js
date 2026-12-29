// Asks in a popup whether the player may be counted. `answer` is true, false, or null if they were not
// asked yet. `onAnswer` gets each new answer, which can be changed later with a small button. Whoever
// closes the popup with Escape gives no answer, and is asked again on the next visit.
export function createConsentPopup({ answer, onAnswer }) {
  const popup = document.getElementById('consent');
  const reopenButton = document.getElementById('consent-reopen');

  // Passes an answer on and puts the question away.
  function give(isAllowed) {
    popup.close();
    onAnswer(isAllowed);
  }

  document.getElementById('consent-yes').addEventListener('click', () => give(true));
  document.getElementById('consent-no').addEventListener('click', () => give(false));
  reopenButton.addEventListener('click', () => popup.showModal());
  reopenButton.hidden = false;
  if (answer === null) popup.showModal();
}
