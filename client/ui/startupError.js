export function showStartupError(container) {
  const message = document.createElement('p');
  message.className = 'startup-error';
  message.setAttribute('role', 'alert');
  message.textContent =
    'The game could not start. Reload the page, or try a newer browser with WebGL turned on.';
  container.replaceChildren(message);
}
