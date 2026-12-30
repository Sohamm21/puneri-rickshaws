import { cleanName } from './room.js';

// The looks that a player can choose from. The first one of each is the one that everybody starts with. What they
// look like is in client/, here are only the names.
export const AUTO_LOOKS = [
  { id: 'classic', name: 'Kaali Pivli' },
  { id: 'electric', name: 'Electric Bhau' },
  { id: 'wedding', name: 'Navardev' },
  { id: 'night', name: 'Raat Rani' },
  { id: 'royal', name: 'Peshwai' },
  { id: 'old', name: 'Khatara' }
];
export const BIKE_LOOKS = [
  { id: 'classic', name: 'Kaali Pivli' },
  { id: 'electric', name: 'Electric Bhau' },
  { id: 'college', name: 'Katta' },
  { id: 'night', name: 'Raat Rani' },
  { id: 'royal', name: 'Peshwai' },
  { id: 'old', name: 'Khatara' }
];

// How the text on the back of an auto can run.
export const TEXT_STYLES = [
  { id: 'straight', name: 'Straight' },
  { id: 'diagonal', name: 'Diagonal' },
  { id: 'arch', name: 'Arch' },
  { id: 'wave', name: 'Wave' }
];
// How many characters fit on the back of an auto and can still be read from the next one.
export const BACK_TEXT_LENGTH = 24;
// The same for the small line below the back window.
export const BOTTOM_TEXT_LENGTH = 30;

// The id if it is one of `choices`, otherwise the first one.
function pick(choices, id) {
  return choices.some((choice) => choice.id === id) ? id : choices[0].id;
}

// Tidies the text for the back of an auto. Returns an empty string if nothing is left to see.
export function cleanBackText(text) {
  return cleanName(text, BACK_TEXT_LENGTH);
}

// The same for the small line below the window.
export function cleanBottomText(text) {
  return cleanName(text, BOTTOM_TEXT_LENGTH);
}

// Turns anything into a look that can be drawn: { auto, bike, text, textStyle, bottomText }. Players choose both vehicles,
// because the teams are only drawn once the match begins.
export function cleanLook(look) {
  return {
    auto: pick(AUTO_LOOKS, look?.auto),
    bike: pick(BIKE_LOOKS, look?.bike),
    text: cleanBackText(look?.text),
    textStyle: pick(TEXT_STYLES, look?.textStyle),
    bottomText: cleanBottomText(look?.bottomText)
  };
}
