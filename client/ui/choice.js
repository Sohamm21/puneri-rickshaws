// One of a `group` to choose from, as a radio button that looks like a push button.
export function createChoice(group, { id, name }, chosen) {
  const label = document.createElement('label');
  label.className = 'choice';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = group;
  input.value = id;
  input.checked = id === chosen;
  label.append(input, name);
  return label;
}
