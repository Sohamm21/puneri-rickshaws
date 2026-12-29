// The patya on the loading screen, word for word as Soham chose them. A new one each time.
const LINES = [
  'उधारी बंद आहे\nग्राहक हा राजा असतो\nराजा कधीच भीक मागत नाही',
  'जीवन खुप सुंदर आहे\nफक्त सासरा श्रीमंत पाहिजे\nआणि मुलगी एकुलती एक पाहिजे',
  'ज्याची बायको मुकी\nतो सर्वात सुखी...',
  'हमें तो लुटा OLA UBER ने RAPIDO में कहा दम था\nहमें जहाँ भेजा वहाँ का भाडा ही कम था.',
  'आम्ही रस्त्यात मुक्काम करीत नाही.\nकृपया हॉर्न वाजवू नये.'
];

// Picks a line. `random` returns a number from 0 to 1.
export function pickLoadingLine(random = Math.random) {
  return LINES[Math.floor(random() * LINES.length)];
}
