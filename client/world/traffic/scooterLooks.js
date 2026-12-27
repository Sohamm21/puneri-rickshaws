import { pickVariant } from '../street/variants.js';

// The scooters in the traffic, each with the people on it, the driver first. Trousers are named as
// in personMesh.js.
export const SCOOTERS = [
  {
    colour: 0xd9d8d2,
    riders: [
      { shirt: 0x51677d, trousers: 'charcoal', wearing: 'helmet', cloth: 0x1f2226 }
    ]
  },
  {
    colour: 0x7a1a1f,
    riders: [
      {
        shirt: 0xa07c76,
        trousers: 'denim',
        isWoman: true,
        wearing: 'scarf',
        cloth: 0x4a6f8f
      }
    ]
  },
  {
    colour: 0x1d1f23,
    riders: [
      { shirt: 0xc6c0b2, trousers: 'khaki', wearing: 'nothing' },
      { shirt: 0x7a4640, trousers: 'denim', wearing: 'nothing' }
    ]
  },
  {
    colour: 0x2f6470,
    riders: [{ shirt: 0x65694c, trousers: 'denim', wearing: 'nothing' }]
  },
  {
    colour: 0x7f8488,
    riders: [
      { shirt: 0x47635a, trousers: 'charcoal', wearing: 'helmet', cloth: 0x8a1f22 },
      {
        shirt: 0x5f485c,
        trousers: 'charcoal',
        isWoman: true,
        wearing: 'scarf',
        cloth: 0x8a2f4f
      }
    ]
  },
  {
    colour: 0x1f3a66,
    riders: [
      {
        shirt: 0xcbc6ba,
        trousers: 'denim',
        isWoman: true,
        wearing: 'scarf',
        cloth: 0xa83a6a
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
