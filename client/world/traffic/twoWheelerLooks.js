import { pickVariant } from '../street/variants.js';

// The two-wheelers in the traffic, each with the people on it, the driver first. `model` names one
// of twoWheelerModel.js. Trousers and the prints of scarves are named as in personMesh.js.
// `helmet`, `cap`, `gloves` and `jacket` are colours, and `hairBelow` is what comes out below a
// scarf or helmet: a 'plait' or a 'ponytail'.
export const SCOOTERS = [
  {
    model: 'scooter',
    colour: 0xd9d8d2,
    riders: [{ shirt: 0x51677d, trousers: 'charcoal', helmet: 0x1f2226 }]
  },
  {
    model: 'scooter',
    colour: 0x7a1a1f,
    riders: [
      {
        shirt: 0x9a5a4c,
        trousers: 'denim',
        isWoman: true,
        scarf: { print: 'flowerScarf', colour: 0x2f5f7d },
        hasSunglasses: true,
        hairBelow: 'plait',
        gloves: 0xa8967c
      }
    ]
  },
  {
    model: 'scooter',
    colour: 0x1d1f23,
    riders: [
      { shirt: 0xc6c0b2, trousers: 'khaki' },
      { shirt: 0x7a4640, trousers: 'denim' }
    ]
  },
  {
    model: 'scooter',
    colour: 0x2f6470,
    riders: [{ shirt: 0x65694c, trousers: 'denim' }]
  },
  {
    model: 'scooter',
    colour: 0x7f8488,
    riders: [
      { shirt: 0x47635a, trousers: 'charcoal', helmet: 0x8a1f22 },
      {
        shirt: 0x5f485c,
        trousers: 'leggings',
        isWoman: true,
        scarf: { print: 'dottedScarf', colour: 0x98234c },
        hairBelow: 'plait'
      }
    ]
  },
  {
    model: 'scooter',
    colour: 0x1f3a66,
    riders: [
      {
        shirt: 0x35695f,
        trousers: 'denim',
        isWoman: true,
        scarf: { print: 'stripedScarf', colour: 0xb98a3a },
        helmet: 0xb9b6ae,
        jacket: 0xb9b2a2
      }
    ]
  },
  {
    model: 'scooter',
    colour: 0x8f9a8c,
    riders: [
      {
        shirt: 0xa9822f,
        trousers: 'leggings',
        isWoman: true,
        scarf: { print: 'plainScarf', colour: 0xb9a3ad },
        hasSunglasses: true,
        hairBelow: 'ponytail',
        gloves: 0x2c2c31
      }
    ]
  }
];

const ORANGE = 0xd9560f;
const RED = 0xb8161a;
const ORANGE_BAG = { colour: 0x1b1b1d, edge: ORANGE };
const RED_BAG = { colour: 0xa81519, edge: 0x1d1a1a };
const WHITE_WORDS = '#eceae2';
const HOT_FOOD = { lines: ['HOT FOOD', 'गरमागरम'], colour: WHITE_WORDS };
const LATE_AGAIN = { lines: ['LATE AGAIN', 'उशीर झाला'], colour: WHITE_WORDS };

// Motorbikes that bring food.
export const DELIVERIES = [
  {
    model: 'motorbike',
    colour: 0x17181b,
    bag: ORANGE_BAG,
    label: HOT_FOOD,
    riders: [{ shirt: ORANGE, trousers: 'denim', helmet: 0x17181a }]
  },
  {
    model: 'motorbike',
    colour: 0x7d1518,
    bag: RED_BAG,
    label: LATE_AGAIN,
    riders: [{ shirt: RED, trousers: 'denim', cap: 0x17181c }]
  },
  {
    model: 'motorbike',
    colour: 0xb98412,
    bag: ORANGE_BAG,
    label: LATE_AGAIN,
    riders: [
      { shirt: ORANGE, trousers: 'charcoal', helmet: 0xc9c7bf, isHelmetOpen: true }
    ]
  },
  {
    model: 'motorbike',
    colour: 0x1c2f55,
    bag: RED_BAG,
    label: HOT_FOOD,
    riders: [{ shirt: RED, trousers: 'charcoal', helmet: 0x3b3e43 }]
  },
  {
    model: 'motorbike',
    colour: 0x5b6064,
    bag: ORANGE_BAG,
    label: HOT_FOOD,
    riders: [{ shirt: ORANGE, trousers: 'denim' }]
  }
];

const TAXI_YELLOW = 0xe0a90c;
const TAXI = {
  model: 'motorbike',
  colour: 0x17181b,
  panel: TAXI_YELLOW,
  label: { lines: ['BIKE TAXI'], colour: '#17181b' }
};
const TAXI_HELMET = { helmet: TAXI_YELLOW, isHelmetOpen: true, hasHelmetStripe: true };
const TAXI_DRIVER = { shirt: 0x1b2747, trousers: 'denim', ...TAXI_HELMET };

// Motorbikes that carry a passenger, who gets a helmet as well.
export const BIKE_TAXIS = [
  {
    ...TAXI,
    riders: [
      TAXI_DRIVER,
      {
        shirt: 0xc2517c,
        trousers: 'leggings',
        isWoman: true,
        hairBelow: 'plait',
        ...TAXI_HELMET
      }
    ]
  },
  {
    ...TAXI,
    riders: [
      { ...TAXI_DRIVER, trousers: 'charcoal' },
      { shirt: 0x8c9f84, trousers: 'denim', ...TAXI_HELMET }
    ]
  },
  { ...TAXI, riders: [TAXI_DRIVER] }
];

const LOOKS = { scooter: SCOOTERS, delivery: DELIVERIES, bikeTaxi: BIKE_TAXIS };

// The model, paint and riders of a two-wheeler in the traffic.
export function getTwoWheelerLook({ kind, look }) {
  return pickVariant(LOOKS[kind], look);
}

// Whether a woman can be seen riding a vehicle. Nobody shows inside the closed ones.
export function carriesWoman(vehicle) {
  if (!(vehicle.kind in LOOKS)) return false;
  return getTwoWheelerLook(vehicle).riders.some(({ isWoman }) => isWoman);
}
