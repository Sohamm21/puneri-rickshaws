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

// Wider shops on the busiest roads.
export const SHOWROOMS = [
  { name: 'Saree Showroom', marathi: 'साडी दालन', colour: '#8f1f4b', stock: 'dresses' },
  { name: 'Family Restaurant', marathi: 'फॅमिली रेस्टॉरंट', colour: '#7d2a16', stock: 'dining' },
  { name: 'Pure Veg Restaurant', marathi: 'शुद्ध शाकाहारी', colour: '#1f6a3a', stock: 'dining' },
  { name: 'Electronics Showroom', marathi: 'इलेक्ट्रॉनिक्स दालन', colour: '#173f7a', stock: 'gadgets' },
  { name: 'Shoe Showroom', marathi: 'पादत्राणे दालन', colour: '#c9921a', textColour: '#3a1a10', stock: 'shoes' },
  { name: 'Wedding Wear', marathi: 'लग्नाचे कपडे', colour: '#6e1626', textColour: '#ecc777', stock: 'dresses' },
  { name: 'Optical Showroom', marathi: 'चष्मा दालन', colour: '#e2e6e4', textColour: '#1c4a6e', stock: 'watches' },
  { name: 'Book House', marathi: 'पुस्तकालय', colour: '#24523f', stock: 'books' },
  { name: 'Hotel & Lodging', marathi: 'हॉटेल व लॉजिंग', colour: '#3a2a22', textColour: '#e9bf62', stock: 'dining' },
  { name: "Men's Wear", marathi: 'पुरुषांचे कपडे', colour: '#20242c', stock: 'clothes' }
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
