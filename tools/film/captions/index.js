import { ENGLISH } from './english.js';
import { MARATHI } from './marathi.js';

// The titles over each shot of the reel, by language. A shot has one or more phrases, one after the other, and each phrase
// its lines, from top to bottom.
//   line:   words, at (second of the shot in which it lands), size (in pixels), move (how it comes, see
//           page/captionMoves.js), isStrong (yellow)
//   phrase: until (second in which it goes, otherwise the end of the shot), leave (how it goes), y (its middle in the
//           picture, where nothing happens in that shot; otherwise in the sky)
export const CAPTIONS = { marathi: MARATHI, english: ENGLISH };
