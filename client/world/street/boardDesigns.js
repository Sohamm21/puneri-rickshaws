import {
  ORDINARY_SHOPS,
  SHOWROOMS,
  UPSTAIRS_BOARDS
} from '../../../shared/street/ordinaryShops.js';

// The kinds of board, and how each is built, as in shopfronts.js: printed flex on a frame, letters
// fixed to a panel, a box with lamps inside, and tin painted by hand.
export const BOARD_KINDS = {
  flex: 'banner',
  raised: 'cladding',
  lit: 'lightBox',
  painted: 'fascia'
};
const KINDS = Object.keys(BOARD_KINDS);
const PALE = '#ece6d6';
// Two boards for each ordinary shop, so that the same name does not always look the same.
const VARIANTS = 2;
const LONG_NAME = 13;
const PICTURE_PLACES = ['right', 'left', 'both', 'right', 'none'];
const SMALL_TEXTS = [
  'Since 1987',
  'आमची कुठेही शाखा नाही',
  'बदलून मिळणार नाही, स्वभावही',
  'फुकट सल्ला मिळत नाही',
  'घासाघीस घरी करावी',
  'दुपारी १ ते ४ झोप',
  'नुसते बघायचे पैसे पडतील',
  'उधार उद्या मिळेल',
  'Estd. 1974'
];
const ICONS = {
  'Ready-made Garments': 'shirt',
  'Urgent Mobile Repairing': 'phone',
  Footwear: 'shoe',
  'Books & Stationery': 'books',
  'Tea & Snacks': 'tea',
  'Xerox & Printing': 'printer',
  'Medical Store': 'medicine',
  'Jeans Corner': 'jeans',
  'Ladies Wear': 'dress',
  'Ice Cream & Juice': 'iceCream',
  'Watches & Spectacles': 'watch',
  'Travel Agency': 'bus',
  'Hair Salon': 'scissors',
  'Bags & Luggage': 'bag',
  'Sweets & Farsan': 'sweets',
  'Sports Goods': 'cricket',
  'Saree Showroom': 'saree',
  'Family Restaurant': 'plate',
  'Pure Veg Restaurant': 'plate',
  'Electronics Showroom': 'screen',
  'Shoe Showroom': 'shoe',
  'Wedding Wear': 'saree',
  'Optical Showroom': 'glasses',
  'Book House': 'books',
  'Hotel & Lodging': 'bed',
  "Men's Wear": 'shirt',
  'Coaching Classes': 'cap',
  'Dental Clinic': 'tooth',
  'Computer Institute': 'screen',
  'Beauty Parlour': 'mirror',
  Lodging: 'bed',
  Tailors: 'thread'
};

// Decides what one board looks like. `i` is the place of its shop in the list.
function createDesign({ name, marathi, colour, textColour }, i, variant) {
  // The second one has its colours the other way round.
  const colours = variant === 0 ? [colour, textColour] : [textColour ?? PALE, colour];
  // Steps on after every round, so that shops of a kind do not all have the same layout.
  const step = i + variant * 2;
  const place = PICTURE_PLACES[(i * 2 + variant * 3) % PICTURE_PLACES.length];
  return {
    name,
    marathi,
    variant,
    colour: colours[0],
    textColour: colours[1] ?? '#ffffff',
    kind: KINDS[(step + Math.floor(i / KINDS.length)) % KINDS.length],
    icon: ICONS[name],
    // Two pictures would leave too little room for a long name.
    iconPlace: place === 'both' && name.length > LONG_NAME ? 'left' : place,
    isMarathiFirst: (i + variant) % 3 === 0,
    lettering: (i + variant) % 4,
    smallText: SMALL_TEXTS[(i * 4 + variant * 5) % SMALL_TEXTS.length]
  };
}

// Every board that can hang over an ordinary shop, in the order of their pictures.
export const BOARD_DESIGNS = [
  ...ORDINARY_SHOPS.flatMap((sign, i) =>
    Array.from({ length: VARIANTS }, (_, variant) => createDesign(sign, i, variant))
  ),
  ...[...SHOWROOMS, ...UPSTAIRS_BOARDS].map((sign, i) => createDesign(sign, i, 0))
].map((design, index) => ({ ...design, index }));

// The board of an ordinary shop. `luck` from 0 to 1 chooses between those with its name.
export function chooseBoardDesign(name, luck) {
  const designs = BOARD_DESIGNS.filter((design) => design.name === name);
  return designs[Math.floor(luck * designs.length)];
}
