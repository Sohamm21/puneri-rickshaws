// How many more characters of `length` fit on the back of the auto. Counts as the server does, where a sign of two halves is one.
export function countLeft(text, length) {
  return Math.max(0, length - [...text].length);
}

// Cuts off what does not fit any more. The browser's own limit counts some signs twice.
export function limitText(text, length) {
  return [...text].slice(0, length).join('');
}
