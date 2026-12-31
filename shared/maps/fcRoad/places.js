// Only the well-known places on FC Road keep their real names, as plain text: never copy a
// logo or a brand's sign design. `distance` is metres along the road, read from Google Maps,
// Street View and OpenStreetMap in December 2026. A place with `hasOwnBuilding` is modelled on
// the real one instead of getting an ordinary shopfront.
export const SHOPS = [
  { distance: 146, side: 'west', name: 'Cafe Goodluck', marathi: 'कॅफे गुडलक', colour: '#7d1010', hasOwnBuilding: true },
  { distance: 244, side: 'west', name: 'Westside', marathi: 'वेस्टसाइड', colour: '#2a2a2a', stock: 'dresses' },
  { distance: 396, side: 'west', name: 'Joshi Wadewale', marathi: 'जोशी वडेवाले', colour: '#a81c14', stock: 'snacks' },
  { distance: 409, side: 'west', name: 'Cream California', marathi: 'क्रीम कॅलिफोर्निया', colour: '#b3202c', stock: 'dining' },
  { distance: 24, side: 'east', name: 'Barbeque Nation', marathi: 'बार्बेक्यू नेशन', colour: '#4a1a14', stock: 'dining' },
  { distance: 58, side: 'east', name: 'R Deccan Mall', marathi: 'आर डेक्कन मॉल', colour: '#23406b', stock: 'dresses' },
  { distance: 300, side: 'east', name: 'Wadeshwar', marathi: 'वाडेश्वर', colour: '#b8480c', stock: 'dining' },
  { distance: 326, side: 'east', name: 'Kesari Tours', marathi: 'केसरी टूर्स', colour: '#a3161d', stock: 'travel' },
  { distance: 384, side: 'east', name: 'Hotel Roopali', marathi: 'हॉटेल रुपाली', colour: '#0f5a4f', hasOwnBuilding: true },
  { distance: 536, side: 'east', name: 'Vaishali', marathi: 'वैशाली', colour: '#0f4d2a', hasOwnBuilding: true },
  { distance: 588, side: 'east', name: "Haldiram's", marathi: 'हल्दीराम', colour: '#a3161d', hasOwnBuilding: true },
  { distance: 603, side: 'east', name: "Venky's Xprs", marathi: 'व्हेंकीज एक्स्प्रेस', colour: '#a32a10', stock: 'dining' },
  { distance: 617, side: 'east', name: 'Subway', marathi: 'सबवे', colour: '#0c6138', stock: 'dining' },
  { distance: 672, side: 'east', name: 'Pizza Hut', marathi: 'पिझ्झा हट', colour: '#9c1420', stock: 'dining' },
  { distance: 685, side: 'east', name: 'Cafe Coffee Day', marathi: 'कॅफे कॉफी डे', colour: '#641a3c', stock: 'dining' },
  { distance: 700, side: 'east', name: 'Reliance Digital', marathi: 'रिलायन्स डिजिटल', colour: '#173b7f', stock: 'gadgets' },
  { distance: 721, side: 'east', name: 'Starbucks', marathi: 'स्टारबक्स', colour: '#0b5a3c', stock: 'dining' }
];

// Our own patya: a rule or an offer first, and the sting in the last line. The road is full of hoardings, but no real
// advert is copied. `design` is a layout of client/world/street/billboardPictures.js.
export const BILLBOARDS = [
  { distance: 186, side: 'east', lines: ['पार्किंग विचारू नये', 'पुण्यात जागा', 'फक्त मनात असते'], design: 'notice', band: '#7a221b', paper: '#e6dfcf' },
  { distance: 212, side: 'east', lines: ['पत्ता सांगितला जाईल', 'बरोबर असेलच', 'असे नाही'], design: 'notice', band: '#1f3d5c', paper: '#dfe0da' },
  { distance: 214, side: 'west', lines: ['2 BHK फक्त ९९ लाखांत', 'पाणी नाही, पार्किंग नाही', 'शेजारी फुकट'], design: 'builder' },
  { distance: 330, side: 'east', lines: ['हेल्मेट घाला', 'डोकं नसलं तरी', 'केस वाचतील'], design: 'advice', picture: 'helmet' },
  { distance: 412, side: 'west', lines: ['येथे पोस्टर लावू नये', 'नाहीतर तुमचाच फोटो', '"हरवले आहेत" म्हणून लावू'], design: 'notice', band: '#2f4a34', paper: '#e3d9b8' },
  { distance: 466, side: 'east', lines: ['सिग्नल लाल आहे', 'हॉर्न वाजवून', 'तो हिरवा होत नाही'], design: 'advice', picture: 'signal' },
  { distance: 650, side: 'west', lines: ['वधू पाहिजे', 'मुलगा पुण्याचा आहे', 'बाकी अपेक्षा ठेवू नये'], design: 'marriage' },
  { distance: 806, side: 'east', lines: ['एवढी घाई आहे?', 'मग काल', 'निघायचं होतं'], design: 'road' }
];

// Campus grounds with old trees instead of shops. Real institutions keep their names. One with
// `hasArch` has the arch gate from collegeGate.js, and the others a plain one with a board.
export const CAMPUSES = [
  { side: 'west', from: 284, to: 360, gate: 305, name: 'Ranade Institute', marathi: 'रानडे इन्स्टिट्यूट' },
  { side: 'west', from: 580, to: 1040, gate: 741, name: 'Fergusson College', marathi: 'फर्ग्युसन महाविद्यालय', hasArch: true }
];

// Clothes and snack stalls crowding the footpath.
export const STALL_ZONES = [
  { side: 'east', from: 60, to: 100 },
  { side: 'west', from: 60, to: 112 },
  { side: 'east', from: 184, to: 250 },
  { side: 'east', from: 312, to: 350 },
  { side: 'east', from: 396, to: 426 },
  { side: 'east', from: 575, to: 583 },
  { side: 'east', from: 600, to: 625 }
];

// The paan stalls, where an auto fills up its gutka: one on each side, about a third and two thirds
// along the road, between the famous places and away from junctions, crossings and signals.
export const PAAN_STALLS = [
  { side: 'east', distance: 309.5 },
  { side: 'west', distance: 546 }
];

// Where the city bus halts. `distance` is that of the middle of the shelter, between two trees. Both are on the left,
// because the road is one-way and the doors of a bus are on its left. BUS_STOP in shared/config.js says how much of the
// kerb stays free there.
export const BUS_STOPS = [
  { side: 'west', distance: 334.3, name: 'Wadeshwar', marathi: 'वाडेश्वर' },
  { side: 'west', distance: 689, name: 'Fergusson College', marathi: 'फर्ग्युसन कॉलेज' }
];

// Hedges behind the kerb. Nobody parks beside them.
export const HEDGE_ZONES = [
  { side: 'west', from: 180, to: 226 },
  { side: 'east', from: 178, to: 226 },
  { side: 'west', from: 584, to: 734 },
  { side: 'west', from: 748, to: 942 },
  { side: 'east', from: 700, to: 734 }
];

// Cars park here. Everywhere else the kerb belongs to two-wheelers.
export const CAR_ZONES = [
  { side: 'west', from: 376, to: 436 },
  { side: 'east', from: 376, to: 428 },
  { side: 'east', from: 790, to: 936 }
];

export const SIGNAL_DISTANCES = [148, 722];

// Side streets that run into another one after `length` metres instead of having their own end.
export const LANE_JOINS = [
  { side: 'east', distance: 135.1, length: 38 },
  { side: 'west', distance: 162.9, length: 15 },
  // These carry on as a route, see routes.js.
  { side: 'west', distance: 256.8, length: 61.5 },
  { side: 'west', distance: 369.3, length: 55.5 }
];

// Side streets where the traffic comes in and leaves, close to the barricades at their end. Nobody parks there.
export const TRAFFIC_LANES = [
  { side: 'east', distance: 171.7 },
  { side: 'west', distance: 171.7 },
  { side: 'east', distance: 433.1 },
  { side: 'east', distance: 524.6 },
  { side: 'east', distance: 740.7 }
];

// The Puneri pati that asks drivers to slow down, at the lane on `side` that leaves the road at
// `laneDistance`. It stands `along` metres into the lane, `behindWall` metres behind its wall, and
// is turned to be read from `readFrom` metres before the lane.
export const LANE_PATI = {
  side: 'west',
  laneDistance: 257,
  along: 12,
  behindWall: 0.4,
  readFrom: 16
};

// Name boards at junctions, keyed by the street's name in OpenStreetMap.
export const STREET_NAMES = {
  'Aravind Ranade Path': { name: 'Arvind Ranade Path', marathi: 'अरविंद रानडे पथ' },
  'Narubhau Limaye Path': { name: 'Narubhau Limaye Path', marathi: 'नारुभाऊ लिमये पथ' },
  'Bhandarkar Path': { name: 'Bhandarkar Road', marathi: 'भांडारकर रस्ता' },
  'Gopal Ganesh Agarkar Path': { name: 'Agarkar Road', marathi: 'आगरकर रस्ता' },
  'Sudhabhau Kelkar Path': { name: 'Sudhabhau Kelkar Path', marathi: 'सुधाभाऊ केळकर पथ' },
  'Keshav Ramchandra Kanitkar Path': { name: 'K. R. Kanitkar Path', marathi: 'के. रा. कानिटकर पथ' },
  'Wrangler Parajape Path': { name: 'Wrangler Paranjape Road', marathi: 'रँग्लर परांजपे रस्ता' },
  'Madhavrao Shirole Path': { name: 'Shirole Road', marathi: 'शिरोळे रस्ता' }
};

// Metres along the road: before junctions, zebra crossings and college gates. `paint` is null where
// nobody ever marked them, or the paint is long gone. `signSide` is the side of the road with a warning sign, if there is one.
export const ROAD_BREAKERS = [
  { distance: 132, kind: 'wide', paint: 'yellow', signSide: 'east' },
  { distance: 301, kind: 'narrow', paint: null },
  { distance: 362.4, kind: 'narrow', paint: 'white' },
  { distance: 512, kind: 'rumble', paint: 'band' },
  { distance: 714, kind: 'wide', paint: 'yellow' }
];

// Metres along a side lane, just before it comes out on the main road.
export const LANE_BREAKERS = [
  { name: 'Gopal Ganesh Agarkar Path', along: 13.5, kind: 'narrow', paint: 'white' },
  { name: 'Sudhabhau Kelkar Path', along: 15.2, kind: 'narrow', paint: 'yellow' },
  { name: 'Wrangler Parajape Path', along: 13.5, kind: 'narrow', paint: null }
];

// Where people have agreed to throw their garbage: lane corners and lamp posts, far from every
// famous place. `hasSign` asks them not to, and `hasBin` has a full bin.
export const GARBAGE_HEAPS = [
  { side: 'west', distance: 46, hasBin: true },
  { side: 'west', distance: 270, hasSign: true },
  { side: 'east', distance: 438, hasBin: true },
  { side: 'west', distance: 466 },
  { side: 'east', distance: 651, hasSign: true },
  { side: 'east', distance: 750, hasBin: true }
];

// Lanes with a heap behind the barricades that close them.
export const LANES_WITH_HEAP = ['Aravind Ranade Path', 'Madhavrao Shirole Path'];

// The wall with the Puneri pati about garbage, and a heap right below it.
export const PATI_WALL = { side: 'west', distance: 187.4 };
