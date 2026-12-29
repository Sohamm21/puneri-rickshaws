import { CHAT } from '../../shared/config.js';

// Says for a moment who played which sound.
export function createChatNote() {
  const note = document.getElementById('chat-note');
  const nameText = document.getElementById('chat-note-name');
  const soundText = document.getElementById('chat-note-sound');
  let hiding = null;

  function hide() {
    clearTimeout(hiding);
    note.hidden = true;
  }

  // `colour` is the one that the player has on the map and above their vehicle.
  function show({ name, colour, sound }) {
    clearTimeout(hiding);
    nameText.textContent = name;
    soundText.textContent = sound;
    note.style.setProperty('--player', colour);
    note.hidden = false;
    hiding = setTimeout(hide, CHAT.noteTime * 1000);
  }

  return { show, hide };
}
