// The proud driver speaks: jokes that people in Pune know (chosen by Soham, 31 December 2026). index.js explains the format.
export const MARATHI = {
  fcroad: [
    {
      leave: 'rush',
      y: 1500,
      lines: [
        { words: 'Punyat', at: 2.3, size: 130, move: 'slam' },
        { words: 'Rules nahi,', at: 2.55, size: 150, move: 'slam' },
        { words: 'Amhi chalto', at: 3.23, size: 190, move: 'slam', isStrong: true }
      ]
    }
  ],
  driftLong: [
    {
      leave: 'whip',
      lines: [
        { words: 'Tokyo drift?', at: 0.35, size: 180, move: 'fromLeft' },
        { words: 'Kadhi police', at: 1.15, size: 190, move: 'fromRight', isStrong: true },
        { words: 'Disun palalet?', at: 1.38, size: 190, move: 'slam', isStrong: true }
      ]
    }
  ],
  haggle: [
    {
      until: 2,
      leave: 'cut',
      y: 1580,
      lines: [{ words: 'Meter ne?', at: 0.6, size: 200, move: 'fromLeft' }]
    },
    {
      leave: 'whip',
      y: 1580,
      lines: [
        { words: 'Jaanar', at: 2.3, size: 170, move: 'fromRight', isStrong: true },
        { words: 'Amhi?', at: 3.1, size: 250, move: 'slam', isStrong: true }
      ]
    }
  ],
  steal: [
    {
      until: 1.95,
      leave: 'cut',
      y: 1500,
      lines: [{ words: 'App wale', at: 0.46, size: 210, move: 'fromLeft' }]
    },
    {
      leave: 'whip',
      lines: [
        { words: 'Nahi', at: 2.4, size: 190, move: 'fromRight', isStrong: true },
        { words: 'Chalnaar', at: 3.23, size: 230, move: 'slam', isStrong: true }
      ]
    }
  ],
  race: [
    {
      leave: 'rush',
      lines: [
        { words: 'Overtake kela?', at: 0.6, size: 150, move: 'fromLeft' },
        {
          words: 'Ata izzat cha',
          at: 1.55,
          size: 150,
          move: 'fromRight',
          isStrong: true
        },
        { words: 'Prashna aahe', at: 1.78, size: 180, move: 'slam', isStrong: true }
      ]
    }
  ],
  breaker: [
    {
      leave: 'cut',
      lines: [
        { words: 'Breaker la', at: 0.15, size: 150, move: 'bounce' },
        { words: 'Brake nahi', at: 0.7, size: 170, move: 'slam', isStrong: true },
        { words: 'Maarat amhi', at: 0.9, size: 170, move: 'slam', isStrong: true }
      ]
    }
  ],
  pothole: [
    {
      leave: 'whip',
      y: 360,
      lines: [
        { words: 'Rastyat', at: 0.1, size: 110, move: 'fromLeft' },
        { words: 'Khadda nahi,', at: 0.25, size: 130, move: 'fromLeft' },
        { words: 'Khaddyat', at: 0.68, size: 150, move: 'slam', isStrong: true },
        { words: 'Rasta aahe', at: 0.85, size: 170, move: 'sink', isStrong: true }
      ]
    }
  ],
  spitLong: [
    {
      leave: 'none',
      lines: [
        { words: 'Dushkaal?', at: 0.35, size: 200, move: 'fromLeft' },
        { words: 'Te kay asta?', at: 1.2, size: 210, move: 'slam', isStrong: true }
      ]
    }
  ],
  visor: [
    {
      leave: 'cut',
      lines: [
        { words: 'Helmet', at: 0.3, size: 170, move: 'haze' },
        { words: 'Yasathich', at: 0.95, size: 200, move: 'wipe', isStrong: true },
        { words: 'Ghalto', at: 1.15, size: 170, move: 'wipe', isStrong: true }
      ]
    }
  ],
  bang: [
    {
      leave: 'rush',
      lines: [
        { words: 'Diwali?', at: 0.3, size: 180, move: 'fromRight' },
        { words: 'Silencer', at: 0.92, size: 210, move: 'blast', isStrong: true },
        { words: 'Vajavto amhi', at: 1.0, size: 160, move: 'blast', isStrong: true }
      ]
    }
  ],
  soot: [
    {
      leave: 'haze',
      y: 1530,
      lines: [
        { words: 'High on', at: 0.3, size: 170, move: 'haze' },
        { words: 'Kerosene', at: 0.95, size: 240, move: 'slam', isStrong: true }
      ]
    }
  ],
  dropLong: [
    {
      leave: 'rush',
      lines: [
        { words: 'Bike', at: 0.7, size: 190, move: 'fromLeft' },
        { words: 'vs', at: 1.62, size: 110, move: 'slam' },
        { words: 'Auto Mafia', at: 2.7, size: 210, move: 'slam', isStrong: true }
      ]
    }
  ],
  knockdownLong: [
    {
      leave: 'whip',
      y: 470,
      lines: [
        { words: 'Meter down', at: 0.4, size: 170, move: 'fromLeft' },
        { words: 'Nahi karat,', at: 0.86, size: 160, move: 'fromRight' },
        { words: 'App down', at: 1.96, size: 220, move: 'drop', isStrong: true },
        { words: 'Karto!', at: 2.3, size: 200, move: 'slam', isStrong: true }
      ]
    }
  ],
  gap: [
    {
      until: 2.2,
      leave: 'cut',
      lines: [{ words: 'Jaga aahe,', at: 0.4, size: 230, move: 'fromLeft' }]
    },
    {
      leave: 'rush',
      lines: [{ words: 'Nighel', at: 2.45, size: 270, move: 'slam', isStrong: true }]
    }
  ],
  wave: [
    {
      leave: 'rush',
      lines: [
        { words: 'Riksha thambli?', at: 0.3, size: 150, move: 'fromLeft' },
        { words: 'Game asel.', at: 1.05, size: 190, move: 'slam', isStrong: true }
      ]
    }
  ],
  ending: [
    {
      leave: 'none',
      y: 1550,
      lines: [
        { words: 'Chalvun dakhva.', at: 1.5, size: 180, move: 'slam', isStrong: true },
        { words: 'Free aahe.', at: 2.5, size: 120, move: 'haze' }
      ]
    }
  ]
};
