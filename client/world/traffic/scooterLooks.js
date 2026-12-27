import { pickVariant } from '../street/variants.js';

// The scooters in the traffic, each with the people on it, the driver first. Trousers and the
// prints of scarves are named as in personMesh.js. `helmet`, `gloves` and `jacket` are colours, and
// `hairBelow` is what comes out below a scarf: a 'plait' or a 'ponytail'.
export const SCOOTERS = [
  {
    colour: 0xd9d8d2,
    riders: [{ shirt: 0x51677d, trousers: 'charcoal', helmet: 0x1f2226 }]
  },
  {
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
    colour: 0x1d1f23,
    riders: [
      { shirt: 0xc6c0b2, trousers: 'khaki' },
      { shirt: 0x7a4640, trousers: 'denim' }
    ]
  },
  {
    colour: 0x2f6470,
    riders: [{ shirt: 0x65694c, trousers: 'denim' }]
  },
  {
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

// The scooter and riders of a vehicle.
export function getScooterLook({ look }) {
  return pickVariant(SCOOTERS, look);
}

// Whether a woman can be seen riding a vehicle. Nobody shows inside the closed ones.
export function carriesWoman(vehicle) {
  if (vehicle.kind !== 'scooter') return false;
  return getScooterLook(vehicle).riders.some(({ isWoman }) => isWoman);
}
