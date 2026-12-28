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
  { distance: 721, side: 'east', name: 'Starbucks', marathi: 'स्टारबक्स', colour: '#0b5a3c', stock: 'dining' },
  { distance: 867, side: 'east', name: 'Third Wave Coffee', marathi: 'थर्ड वेव्ह कॉफी', colour: '#3c342c', stock: 'dining' }
];

// Every other shopfront gets one of these made-up, unbranded boards.
// `stock` says what is sold inside, by its name in shopShelves.js.
// `hangsClothes` is for shops that display their stock outside the door.
export const ORDINARY_SHOPS = [
  { name: 'Ready-made Garments', marathi: 'तयार कपडे', colour: '#b3201c', hangsClothes: true, stock: 'clothes' },
  { name: 'Mobile Repairing', marathi: 'मोबाईल दुरुस्ती', colour: '#1c4f9c', stock: 'gadgets' },
  { name: 'Footwear', marathi: 'पादत्राणे', colour: '#e0a80c', textColour: '#7a1210', stock: 'shoes' },
  { name: 'Books & Stationery', marathi: 'पुस्तके व स्टेशनरी', colour: '#12613f', stock: 'books' },
  { name: 'Tea & Snacks', marathi: 'अमृततुल्य चहा', colour: '#8c3a10', stock: 'snacks' },
  { name: 'Xerox & Printing', marathi: 'झेरॉक्स', colour: '#e8e4d8', textColour: '#15326e', stock: 'copies' },
  { name: 'Medical Store', marathi: 'औषधालय', colour: '#e9ece6', textColour: '#14713c', stock: 'medicines' },
  { name: 'Jeans Corner', marathi: 'जीन्स कॉर्नर', colour: '#1d2534', hangsClothes: true, stock: 'clothes' },
  { name: 'Ladies Wear', marathi: 'लेडीज वेअर', colour: '#a3245e', hangsClothes: true, stock: 'dresses' },
  { name: 'Ice Cream & Juice', marathi: 'आइस्क्रीम व ज्यूस', colour: '#c43f62', stock: 'snacks' },
  { name: 'Watches & Spectacles', marathi: 'घड्याळे व चष्मे', colour: '#2c2a28', textColour: '#e5bd55', stock: 'watches' },
  { name: 'Travel Agency', marathi: 'सहल केंद्र', colour: '#d8611a', stock: 'travel' },
  { name: 'Hair Salon', marathi: 'केश कर्तनालय', colour: '#1b6d78', stock: 'salon' },
  { name: 'Bags & Luggage', marathi: 'बॅग हाऊस', colour: '#5a2468', stock: 'bags' },
  { name: 'Sweets & Farsan', marathi: 'मिठाई व फरसाण', colour: '#ecc02e', textColour: '#8c1a12', stock: 'sweets' },
  { name: 'Sports Goods', marathi: 'क्रीडा साहित्य', colour: '#a11d1a', stock: 'sports' }
];

// Smaller boards on the first floor.
export const UPSTAIRS_BOARDS = [
  { name: 'Coaching Classes', marathi: 'शिकवणी वर्ग', colour: '#e8e6dc', textColour: '#a3161a' },
  { name: 'Dental Clinic', marathi: 'दंत चिकित्सालय', colour: '#dfe9ec', textColour: '#17558a' },
  { name: 'Computer Institute', marathi: 'संगणक संस्था', colour: '#1d3f86' },
  { name: 'Beauty Parlour', marathi: 'ब्युटी पार्लर', colour: '#a32c68' },
  { name: 'Lodging', marathi: 'लॉजिंग', colour: '#e2b11c', textColour: '#30241a' },
  { name: 'Tailors', marathi: 'शिंपी', colour: '#2e5a35' }
];

// Our own jokes. The road is full of hoardings, but no real advert is copied.
export const BILLBOARDS = [
  { distance: 186, side: 'east', marathi: 'दुपारी १ ते ४ बंद', name: 'Closed 1 to 4. Do not ask why.', colour: '#5b2a86' },
  { distance: 212, side: 'east', marathi: 'पत्ता विचारू नये', name: 'We also do not know the way.', colour: '#7a3414' },
  { distance: 214, side: 'west', marathi: 'घर घ्या, पार्किंग शोधा', name: '2 BHK. Parking not included.', colour: '#46307c' },
  { distance: 330, side: 'east', marathi: 'सहल: कात्रज ते कात्रज', name: 'Holiday package. Traffic included.', colour: '#ece8dd', textColour: '#5a2a80' },
  { distance: 412, side: 'west', marathi: 'पोस्टर लावू नये', name: 'This poster says no posters.', colour: '#e6e2d8', textColour: '#a3201a' },
  { distance: 466, side: 'east', marathi: 'कोंडी? चहा घ्या.', name: 'Stuck in traffic? Have chai.', colour: '#167a86' },
  { distance: 650, side: 'west', marathi: 'सात दिवसांत इंग्लिश', name: 'Learn English in 7 days. Fees first.', colour: '#b0261f' },
  { distance: 806, side: 'east', marathi: 'हॉर्न वाजवून काय मिळाले?', name: 'You honked. Now what?', colour: '#1c4a86' }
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
  { side: 'west', distance: 162.9, length: 15 }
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
