import { JOINTS } from './bodyShape.js';
import { createRounded } from './roundedShape.js';

const SIDES = [-1, 1];
const rounded = createRounded(1);

// The shapes of somebody who is only a few pixels high, in the same colours and with the same `limb` as
// those of personModel.js: `leg(side)`, `arm(side)` and `drape(halfDepth)` say how they move. `kind` has
// the `topHem`, and `isSaree`.
export function addDistantPerson({ add }, { topHem, isSaree }, { leg, arm, drape }) {
  const hemDepth = isSaree ? 0.185 : 0.14;
  add(
    'dyed',
    rounded(
      [
        [0, topHem, 0, isSaree ? 0.178 : 0.18, hemDepth],
        [0, 1.02, 0, 0.155, 0.115],
        ...(isSaree ? [] : [[0, 1.3, 0, 0.172, 0.12]]),
        ...(isSaree ? [] : [[0, 1.42, 0.005, 0.12, 0.075]])
      ],
      7
    ),
    drape(hemDepth)
  );
  if (isSaree) {
    add(
      'second',
      rounded(
        [
          [0, 1.0, 0, 0.152, 0.112],
          [0, 1.3, 0, 0.155, 0.12],
          [0, 1.42, 0.005, 0.11, 0.075]
        ],
        7
      )
    );
    // The loose end over the shoulder and down the back.
    const loose = [
      [-0.06, 0.65, 0.17, 0.09, 0.012],
      [-0.08, 1.2, 0.125, 0.085, 0.012],
      [-0.1, 1.45, 0.02, 0.05, 0.012],
      [0.02, 1.2, -0.125, 0.09, 0.012]
    ];
    add('dyed', rounded(loose, 4));
  }
  for (const side of SIDES) {
    const { shoulder, elbow, wrist } = JOINTS;
    add(
      isSaree ? 'second' : 'dyed',
      rounded(
        [
          [side * elbow.x, 1.14, 0, 0.048, 0.052],
          [side * 0.196, 1.3, 0, 0.047, 0.055],
          [side * (shoulder.x - 0.03), 1.415, 0, 0.03, 0.04]
        ],
        5
      ),
      arm(side)
    );
    add(
      'skin',
      rounded(
        [
          [side * wrist.x, 0.7, -0.004, 0.012, 0.03],
          [side * wrist.x, 0.85, 0, 0.021, 0.028],
          [side * elbow.x, 1.16, 0, 0.037, 0.04]
        ],
        4
      ),
      arm(side)
    );
    const { x } = JOINTS.ankle;
    add(
      'sandals',
      rounded(
        [
          [x * side, 0, -0.05, 0.04, 0.12],
          [x * side, 0.09, 0, 0.03, 0.04]
        ],
        4
      ),
      leg(side)
    );
    if (isSaree) continue;
    add(
      'second',
      rounded(
        [
          [side * x, 0.05, 0.006, 0.052, 0.065],
          [side * 0.09, 0.5, 0, 0.056, 0.063],
          [side * 0.082, 0.93, 0.004, 0.08, 0.096]
        ],
        5
      ),
      leg(side)
    );
  }
  add(
    'skin',
    rounded(
      [
        [0, 1.4, 0.01, 0.05, 0.05],
        [0, 1.5, 0.0, 0.05, 0.065],
        [0, 1.58, -0.005, 0.07, 0.088],
        [0, 1.68, 0.0, 0.072, 0.09]
      ],
      7
    )
  );
  add(
    'hair',
    rounded(
      [
        [0, 1.55, 0.045, 0.066, 0.06],
        [0, 1.66, 0.014, 0.082, 0.095],
        [0, 1.72, 0.01, 0.06, 0.075],
        [0, 1.752, 0.01, 0.004, 0.004]
      ],
      7
    )
  );
}
