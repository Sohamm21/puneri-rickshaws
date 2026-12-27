import { pickVariant } from '../street/variants.js';

// Colours of trousers, named as in personModel.js, so a rider keeps them after falling off.
export const TROUSERS = { denim: 0x2f3e59, charcoal: 0x2b2b2e, khaki: 0x7d6c52 };

// The scooters in the traffic, each with the people on it, the driver first.
export const SCOOTERS = [
  {
    colour: 0xd9d8d2,
    riders: [
      { shirt: 0x35618a, trousers: 'charcoal', wearing: 'helmet', cloth: 0x1f2226 }
    ]
  },
  {
    colour: 0x7a1a1f,
    riders: [
      {
        shirt: 0xc77f8c,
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
      { shirt: 0xd8d3c6, trousers: 'khaki', wearing: 'nothing' },
      { shirt: 0xb5483f, trousers: 'denim', wearing: 'nothing' }
    ]
  },
  {
    colour: 0x2f6470,
    riders: [{ shirt: 0x6f8248, trousers: 'denim', wearing: 'nothing' }]
  },
  {
    colour: 0x7f8488,
    riders: [
      { shirt: 0x3f7d6d, trousers: 'charcoal', wearing: 'helmet', cloth: 0x8a1f22 },
      {
        shirt: 0x7a4a76,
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
        shirt: 0xe0ddd2,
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
