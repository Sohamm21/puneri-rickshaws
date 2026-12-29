// The noses of the body types in carShapes.js. Outlines are closed lists of [metres from the middle, height]. What
// reaches the middle goes on a little to the other side, at -0.05. The outlines of lamps count their metres round the
// corner of the car, so they wrap round it.
//
// `lowerCorner` is how high the black lower part of the bumper is where it goes round the corner. `style` is what is behind an opening: 'slats', 'mesh' or 'plain'. `bowls` are the round reflectors in a lamp, with a
// lens in front if `isProjector`. `strip` is the line of light at its edge.
export const CAR_FRONTS = {
  // Big swept-back lamps, and a wide mouth that holds the number plate.
  hatchback: {
    plateY: 0.505,
    shutLine: 0.742,
    lamps: {
      headLamp: {
        radius: 0.05,
        outline: [
          [0.52, 0.665],
          [0.6, 0.605],
          [0.8, 0.6],
          [0.94, 0.655],
          [1.08, 0.765],
          [1.17, 0.85],
          [1.05, 0.842],
          [0.85, 0.785],
          [0.62, 0.735]
        ],
        bowls: [
          { at: [0.67, 0.667], radius: 0.052 },
          { at: [0.8, 0.69], radius: 0.056 }
        ],
        amber: [
          [0.93, 0.6],
          [1.2, 0.6],
          [1.2, 0.79],
          [0.96, 0.76]
        ]
      }
    },
    openings: [
      {
        outline: [
          [-0.05, 0.395],
          [0.36, 0.395],
          [0.47, 0.46],
          [0.5, 0.55],
          [0.43, 0.645],
          [-0.05, 0.655]
        ],
        radius: 0.04,
        style: 'slats',
        frame: 'gloss',
        bars: 5
      },
      {
        outline: [
          [-0.05, 0.275],
          [0.55, 0.275],
          [0.62, 0.315],
          [-0.05, 0.325]
        ],
        radius: 0.012,
        style: 'plain'
      },
      {
        outline: [
          [0.56, 0.32],
          [0.71, 0.34],
          [0.73, 0.47],
          [0.6, 0.45]
        ],
        radius: 0.02,
        style: 'slats'
      }
    ],
    creases: [
      [
        [0.52, 0.36],
        [0.56, 0.5],
        [0.5, 0.68]
      ]
    ]
  },
  // Slim lamps that point at a mouth as wide as the nose, above a black lip.
  sharpHatchback: {
    plateY: 0.525,
    shutLine: 0.752,
    lowerCorner: 0.3,
    lamps: {
      headLamp: {
        radius: 0.025,
        outline: [
          [0.52, 0.705],
          [0.55, 0.65],
          [0.78, 0.632],
          [0.96, 0.67],
          [1.14, 0.775],
          [1.1, 0.792],
          [0.86, 0.765],
          [0.56, 0.748]
        ],
        bowls: [
          { at: [0.65, 0.693], radius: 0.04, isProjector: true },
          { at: [0.76, 0.697], radius: 0.04, isProjector: true }
        ],
        amber: [
          [0.96, 0.6],
          [1.2, 0.6],
          [1.2, 0.752],
          [0.97, 0.738]
        ],
        strip: [
          [0.565, 0.662],
          [0.78, 0.645],
          [0.95, 0.682],
          [1.08, 0.755]
        ]
      }
    },
    openings: [
      {
        outline: [
          [-0.05, 0.37],
          [0.34, 0.37],
          [0.47, 0.46],
          [0.56, 0.62],
          [0.51, 0.715],
          [-0.05, 0.73]
        ],
        radius: 0.03,
        style: 'mesh',
        frame: 'gloss'
      },
      {
        outline: [
          [-0.05, 0.17],
          [0.95, 0.17],
          [0.95, 0.3],
          [0.68, 0.3],
          [0.55, 0.28],
          [0.4, 0.325],
          [-0.05, 0.325]
        ],
        radius: 0.02,
        style: 'plain'
      },
      {
        outline: [
          [0.64, 0.36],
          [0.74, 0.35],
          [0.76, 0.57],
          [0.7, 0.58]
        ],
        radius: 0.02,
        style: 'mesh'
      }
    ],
    fogLamp: { at: [0.71, 0.42], radius: 0.03 },
    creases: [
      [
        [0.4, 0.34],
        [0.6, 0.47],
        [0.64, 0.62]
      ]
    ]
  },
  // Upright lamps, a narrow grille with two bright bars, and round fog lamps.
  tallHatchback: {
    plateY: 0.525,
    shutLine: 0.8,
    lamps: {
      headLamp: {
        radius: 0.045,
        outline: [
          [0.5, 0.65],
          [0.57, 0.615],
          [0.8, 0.615],
          [0.93, 0.66],
          [1.02, 0.8],
          [1.02, 0.88],
          [0.84, 0.87],
          [0.58, 0.82],
          [0.5, 0.76]
        ],
        bowls: [
          { at: [0.65, 0.72], radius: 0.075 },
          { at: [0.8, 0.735], radius: 0.055 }
        ],
        amber: [
          [0.875, 0.6],
          [1.1, 0.6],
          [1.1, 0.95],
          [0.9, 0.95]
        ]
      }
    },
    openings: [
      {
        outline: [
          [-0.05, 0.635],
          [0.4, 0.635],
          [0.45, 0.69],
          [0.43, 0.765],
          [-0.05, 0.778]
        ],
        radius: 0.025,
        style: 'slats',
        frame: 'chrome',
        bars: 1
      },
      {
        outline: [
          [-0.05, 0.27],
          [0.42, 0.27],
          [0.48, 0.42],
          [-0.05, 0.42]
        ],
        radius: 0.03,
        style: 'mesh'
      },
      {
        outline: [
          [0.57, 0.3],
          [0.7, 0.32],
          [0.71, 0.43],
          [0.59, 0.43]
        ],
        radius: 0.03,
        style: 'plain'
      }
    ],
    fogLamp: { at: [0.645, 0.37], radius: 0.036 },
    creases: [
      [
        [0.52, 0.28],
        [0.54, 0.45],
        [0.46, 0.6]
      ]
    ]
  },
  // The main lamps sit low in the bumper, under slim ones at the edge of the bonnet.
  suv: {
    plateY: 0.535,
    shutLine: 0.905,
    lowerCorner: 0.47,
    lamps: {
      headLamp: {
        radius: 0.03,
        outline: [
          [0.575, 0.6],
          [0.6, 0.575],
          [0.82, 0.585],
          [0.86, 0.62],
          [0.86, 0.745],
          [0.83, 0.78],
          [0.6, 0.775],
          [0.565, 0.73]
        ],
        bowls: [{ at: [0.705, 0.678], radius: 0.07 }],
        strip: [
          [0.83, 0.61],
          [0.6, 0.6],
          [0.588, 0.72],
          [0.61, 0.755],
          [0.83, 0.755]
        ]
      },
      brow: {
        radius: 0.02,
        outline: [
          [0.52, 0.85],
          [0.74, 0.835],
          [0.95, 0.862],
          [1.13, 0.925],
          [1.05, 0.93],
          [0.8, 0.9],
          [0.53, 0.89]
        ],
        bowls: [],
        amber: [
          [0.66, 0.8],
          [0.92, 0.8],
          [0.92, 1],
          [0.66, 1]
        ],
        strip: [
          [0.56, 0.866],
          [0.65, 0.86]
        ]
      }
    },
    openings: [
      {
        outline: [
          [-0.05, 0.605],
          [0.4, 0.605],
          [0.52, 0.7],
          [0.5, 0.835],
          [0.4, 0.875],
          [-0.05, 0.88]
        ],
        radius: 0.04,
        style: 'mesh',
        frame: 'chrome',
        bars: 4
      },
      {
        outline: [
          [-0.05, 0.1],
          [0.95, 0.1],
          [0.95, 0.47],
          [-0.05, 0.47]
        ],
        radius: 0,
        style: 'plain'
      },
      {
        outline: [
          [-0.05, 0.34],
          [0.56, 0.34],
          [0.5, 0.45],
          [-0.05, 0.45]
        ],
        radius: 0.02,
        style: 'mesh'
      }
    ],
    skidPlate: [
      [-0.05, 0.24],
      [0.44, 0.24],
      [0.52, 0.34],
      [-0.05, 0.345]
    ],
    creases: [
      [
        [0.55, 0.5],
        [0.545, 0.8]
      ]
    ]
  },
  // A small bright grille between rounded lamps.
  compactSedan: {
    plateY: 0.47,
    shutLine: 0.768,
    lamps: {
      headLamp: {
        radius: 0.05,
        outline: [
          [0.5, 0.67],
          [0.58, 0.6],
          [0.8, 0.595],
          [0.94, 0.655],
          [1.06, 0.76],
          [1.1, 0.835],
          [0.96, 0.83],
          [0.72, 0.775],
          [0.52, 0.73]
        ],
        bowls: [
          { at: [0.66, 0.67], radius: 0.06 },
          { at: [0.8, 0.69], radius: 0.048 }
        ],
        amber: [
          [0.88, 0.6],
          [1.2, 0.6],
          [1.2, 0.9],
          [0.91, 0.9]
        ]
      }
    },
    openings: [
      {
        outline: [
          [-0.05, 0.585],
          [0.35, 0.585],
          [0.45, 0.65],
          [0.44, 0.715],
          [-0.05, 0.735]
        ],
        radius: 0.035,
        style: 'slats',
        frame: 'chrome',
        bars: 2
      },
      {
        outline: [
          [-0.05, 0.25],
          [0.46, 0.25],
          [0.38, 0.385],
          [-0.05, 0.385]
        ],
        radius: 0.03,
        style: 'mesh'
      },
      {
        outline: [
          [0.56, 0.29],
          [0.7, 0.31],
          [0.71, 0.41],
          [0.6, 0.41]
        ],
        radius: 0.03,
        style: 'plain'
      }
    ],
    fogLamp: { at: [0.64, 0.357], radius: 0.034 },
    creases: [
      [
        [0.52, 0.28],
        [0.46, 0.44],
        [0.5, 0.58]
      ]
    ]
  },
  // Slim lamps on both sides of a wide bright grille.
  sedan: {
    plateY: 0.445,
    shutLine: 0.748,
    lamps: {
      headLamp: {
        radius: 0.03,
        outline: [
          [0.49, 0.665],
          [0.56, 0.625],
          [0.8, 0.615],
          [0.97, 0.665],
          [1.14, 0.765],
          [1.08, 0.79],
          [0.84, 0.765],
          [0.51, 0.728]
        ],
        bowls: [
          { at: [0.64, 0.678], radius: 0.045, isProjector: true },
          { at: [0.78, 0.688], radius: 0.052 }
        ],
        amber: [
          [0.94, 0.6],
          [1.2, 0.6],
          [1.2, 0.8],
          [0.95, 0.8]
        ],
        strip: [
          [0.53, 0.713],
          [0.84, 0.75],
          [1.05, 0.776]
        ]
      }
    },
    openings: [
      {
        outline: [
          [-0.05, 0.54],
          [0.37, 0.54],
          [0.46, 0.61],
          [0.46, 0.695],
          [-0.05, 0.718]
        ],
        radius: 0.03,
        style: 'slats',
        frame: 'chrome',
        bars: 3
      },
      {
        outline: [
          [-0.05, 0.24],
          [0.5, 0.24],
          [0.42, 0.365],
          [-0.05, 0.365]
        ],
        radius: 0.025,
        style: 'mesh'
      },
      {
        outline: [
          [0.57, 0.27],
          [0.73, 0.3],
          [0.73, 0.385],
          [0.62, 0.375]
        ],
        radius: 0.02,
        style: 'plain'
      }
    ],
    fogLamp: { at: [0.67, 0.332], radius: 0.028 },
    creases: [
      [
        [0.55, 0.26],
        [0.48, 0.42],
        [0.53, 0.58]
      ]
    ]
  }
};
