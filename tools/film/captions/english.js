// A trailer: tense, and it explains the match (31 December 2026). index.js explains the format.
export const ENGLISH = {
  fcroad: [
    {
      leave: 'rush',
      y: 1500,
      lines: [
        { words: '5 minutes.', at: 2.3, size: 150, move: 'slam' },
        { words: 'One city.', at: 2.76, size: 150, move: 'slam' },
        { words: 'One winner.', at: 3.4, size: 200, move: 'slam', isStrong: true }
      ]
    }
  ],
  driftLong: [
    {
      leave: 'whip',
      lines: [
        { words: 'Every second', at: 0.46, size: 170, move: 'fromLeft' },
        { words: 'Counts', at: 1.38, size: 260, move: 'slam', isStrong: true }
      ]
    }
  ],
  haggle: [
    {
      until: 2,
      leave: 'cut',
      y: 1580,
      lines: [
        { words: 'Name your', at: 0.6, size: 150, move: 'fromLeft' },
        { words: 'Price', at: 1.07, size: 230, move: 'slam', isStrong: true }
      ]
    },
    {
      leave: 'whip',
      y: 1580,
      lines: [
        { words: 'Too high?', at: 2.3, size: 170, move: 'fromRight' },
        { words: 'You lose them.', at: 3.1, size: 190, move: 'slam', isStrong: true }
      ]
    }
  ],
  steal: [
    {
      until: 1.95,
      leave: 'cut',
      y: 1500,
      lines: [{ words: 'Hesitate...', at: 0.46, size: 210, move: 'haze' }]
    },
    {
      leave: 'whip',
      lines: [
        { words: 'Your rival', at: 2.4, size: 180, move: 'fromRight' },
        { words: "Won't.", at: 3.23, size: 250, move: 'slam', isStrong: true }
      ]
    }
  ],
  race: [
    {
      leave: 'rush',
      lines: [
        { words: 'More trips.', at: 0.8, size: 180, move: 'fromLeft' },
        { words: 'More money.', at: 1.78, size: 200, move: 'fromRight', isStrong: true }
      ]
    }
  ],
  breaker: [
    {
      leave: 'cut',
      lines: [
        { words: 'Every mistake', at: 0.3, size: 160, move: 'bounce' },
        { words: 'Costs you', at: 1.0, size: 220, move: 'slam', isStrong: true }
      ]
    }
  ],
  pothole: [
    {
      leave: 'whip',
      y: 360,
      lines: [
        { words: 'Lose their patience,', at: 0.2, size: 130, move: 'fromLeft' },
        { words: 'Lose the fare', at: 0.72, size: 190, move: 'sink', isStrong: true }
      ]
    }
  ],
  spitLong: [
    {
      leave: 'none',
      lines: [
        { words: 'Your rivals', at: 0.4, size: 170, move: 'fromLeft' },
        { words: 'Play dirty', at: 1.3, size: 220, move: 'slam', isStrong: true }
      ]
    }
  ],
  visor: [
    {
      leave: 'cut',
      lines: [
        { words: 'Blinded?', at: 0.36, size: 190, move: 'haze' },
        { words: "Don't stop.", at: 0.95, size: 210, move: 'wipe', isStrong: true }
      ]
    }
  ],
  bang: [
    {
      leave: 'rush',
      lines: [
        { words: 'Now', at: 0.3, size: 170, move: 'fromRight' },
        { words: 'Strike back', at: 0.92, size: 220, move: 'blast', isStrong: true }
      ]
    }
  ],
  soot: [
    {
      leave: 'haze',
      y: 1530,
      lines: [
        { words: 'No view.', at: 0.3, size: 170, move: 'haze' },
        { words: 'No mercy.', at: 0.95, size: 220, move: 'slam', isStrong: true }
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
      lines: [
        { words: 'Take them', at: 0.86, size: 180, move: 'fromLeft' },
        { words: 'Down', at: 1.96, size: 290, move: 'drop', isStrong: true }
      ]
    }
  ],
  gap: [
    {
      until: 2.2,
      leave: 'cut',
      lines: [{ words: 'No way out?', at: 0.4, size: 210, move: 'fromLeft' }]
    },
    {
      leave: 'rush',
      lines: [{ words: 'Make one.', at: 2.45, size: 240, move: 'slam', isStrong: true }]
    }
  ],
  wave: [
    {
      leave: 'rush',
      lines: [
        { words: 'One last fare', at: 0.4, size: 160, move: 'fromLeft' },
        { words: 'Decides it all', at: 1.1, size: 200, move: 'slam', isStrong: true }
      ]
    }
  ],
  ending: [
    {
      leave: 'none',
      y: 1550,
      lines: [
        { words: 'Will you win?', at: 1.5, size: 190, move: 'slam', isStrong: true },
        { words: 'Play free now', at: 2.5, size: 120, move: 'haze' }
      ]
    }
  ]
};
