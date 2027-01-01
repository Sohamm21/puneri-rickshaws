// Where the right hand of a driver holds the handlebar, seen from the middle of the auto.
export const BAR = [0.24, 1.04, -0.55];

// A driver on his seat, in the words of riderPoses.js, with whatever is `more` or different.
export const driving = (more) => ({
  hip: [0, 0.735, -0.14],
  pitch: -0.05,
  hands: [[-0.24, 1.04, -0.55], BAR],
  feet: [
    [-0.17, 0.42, -0.4],
    [0.17, 0.42, -0.4]
  ],
  knees: [
    [-0.25, 1.2, -0.8],
    [0.25, 1.2, -0.8]
  ],
  elbows: [
    [-0.42, 0.85, -0.2],
    [0.42, 0.85, -0.2]
  ],
  ...more
});
