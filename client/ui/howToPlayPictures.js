// The signs of the mini map, as in miniMap.js, with what they are called.
const SIGNS = {
  passenger: {
    name: 'yellow rupee sign',
    shape:
      '<circle cx="10" cy="10" r="9" fill="var(--hood)" /><path d="M6.500 5.500h7M6.500 8.500h7M6.500 5.500h2.500a3 3 0 0 1 0 6H6.500l5 4" fill="none" stroke="var(--body)" stroke-width="1.700" />'
  },
  drop: {
    name: 'red square',
    shape:
      '<path d="m10 1.500 8.500 8.500-8.500 8.500L1.500 10z" fill="var(--meter)" stroke="var(--chalk)" stroke-width="2" />'
  },
  stall: {
    name: 'green leaf',
    shape:
      '<circle cx="10" cy="10" r="9" fill="#1f7a3a" /><path d="M10 15.600C1.600 10 4.400 4.400 10 6.900c5.600-2.500 8.400 3.100 0 8.700z" fill="#d8f5b0" />'
  }
};

// Where the page has the button of each icon.
const BUTTONS = {
  forward: '[data-pad="forward"] svg',
  back: '[data-pad="back"] svg',
  left: '[data-pad="left"] svg',
  right: '[data-pad="right"] svg',
  horn: '#touch-horn svg',
  spit: '#touch-trick .is-spit',
  bang: '#touch-trick .is-bang',
  beam: '#touch-beam .is-beam',
  view: '#touch-view svg',
  chat: '#chat-button svg'
};

// The mini map with the arrow of the player.
const MAP =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="is-solid" d="m12 5 5 13-5-3-5 3z" /></svg>';

// The sign of the mini map with this name, to stand in a line of text.
export function drawSign(id) {
  const { name, shape } = SIGNS[id];
  return `<svg class="how-sign" viewBox="0 0 20 20" role="img" aria-label="${name}">${shape}</svg>`;
}

// What stands on one of the buttons for touch screens, copied from the button itself.
export function drawButton(id) {
  const box = document.createElement('span');
  box.className = `how-button is-${id}`;
  if (id === 'map') box.innerHTML = MAP;
  else box.append(document.querySelector(BUTTONS[id]).cloneNode(true));
  return box;
}
