// Mostly white and silver, as on any Indian street. The others are a red, a dark blue, black and a
// greyish brown. Taxis are white, with steel wheels and yellow number plates. `number`
// is what is on the plate. All of them are made up.
const WHITE = { colour: 0xe9e9e6 };
const SILVER = { colour: 0xb4b8bb, isMetallic: true };
const GREY = { colour: 0x6b7176, isMetallic: true };
const RED = { colour: 0x9c1013 };
const BLUE = { colour: 0x1d3f78, isMetallic: true };
const BLACK = { colour: 0x0d0e10 };
const BROWN = { colour: 0x8d7a66, isMetallic: true };

// The cars that stand along the kerb. `steering` is how far the front wheels are turned.
export const PARKED_CAR_LOOKS = [
  { shape: 'hatchback', number: 'MH 12 KD 4071', ...WHITE, steering: 0 },
  { shape: 'suv', number: 'MH 12 RT 8265', ...WHITE, steering: 0.35 },
  { shape: 'compactSedan', number: 'MH 12 HF 3190', ...SILVER, steering: 0 },
  { shape: 'hatchback', number: 'MH 12 JZ 7524', ...RED, steering: -0.4 },
  { shape: 'sharpHatchback', number: 'MH 12 SX 1683', ...WHITE, steering: 0.2 },
  { shape: 'tallHatchback', number: 'MH 12 GR 5907', ...SILVER, steering: 0 },
  { shape: 'suv', number: 'MH 14 DT 2436', ...BLACK, steering: 0 },
  { shape: 'sharpHatchback', number: 'MH 12 TV 9358', ...BLUE, steering: 0.4 },
  {
    shape: 'compactSedan',
    number: 'MH 12 QG 6712',
    ...WHITE,
    steering: 0.15,
    isTaxi: true
  },
  { shape: 'sedan', number: 'MH 14 EK 8049', ...GREY, steering: 0 },
  { shape: 'tallHatchback', number: 'MH 12 LP 3375', ...BROWN, steering: -0.2 }
];

// The cars that drive.
export const DRIVING_CAR_LOOKS = [
  { shape: 'hatchback', number: 'MH 12 NB 5148', ...WHITE, steering: 0 },
  { shape: 'suv', number: 'MH 12 SW 2093', ...SILVER, steering: 0 },
  { shape: 'compactSedan', number: 'MH 12 RN 7461', ...WHITE, steering: 0, isTaxi: true },
  { shape: 'sharpHatchback', number: 'MH 14 FC 6830', ...RED, steering: 0 },
  { shape: 'tallHatchback', number: 'MH 12 PH 1957', ...WHITE, steering: 0 },
  { shape: 'sedan', number: 'MH 12 VX 9204', ...BLACK, steering: 0 }
];
