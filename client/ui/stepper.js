// The place in a list of `count` that comes `step` after `index`, round and round.
export function stepRound(index, step, count) {
  return (index + step + count) % count;
}

// Shows only the chosen one of the radio buttons in `choices`, with an arrow on each side to go
// through them. The keyboard and screen readers use the radio buttons themselves.
export function addStepper(choices) {
  const inputs = [...choices.querySelectorAll('input')];

  function createArrow(text, step) {
    const arrow = document.createElement('button');
    arrow.type = 'button';
    arrow.className = 'stepper-arrow';
    arrow.textContent = text;
    arrow.tabIndex = -1;
    arrow.setAttribute('aria-hidden', 'true');
    arrow.addEventListener('click', () => {
      const index = inputs.findIndex(({ checked }) => checked);
      inputs[stepRound(index, step, inputs.length)].click();
    });
    return arrow;
  }

  choices.classList.add('is-stepper');
  choices.prepend(createArrow('‹', -1));
  choices.append(createArrow('›', 1));
}
