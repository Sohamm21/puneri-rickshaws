export const PHYSICS = {
  gravity: -9.81,
  timestep: 1 / 60,
  maxFrameTime: 0.1
};

export const WORLD = {
  groundSize: 400
};

// Units: metres, seconds, radians.
export const RICKSHAW = {
  halfWidth: 0.65,
  halfHeight: 0.8,
  halfLength: 1.3,
  wheelbase: 2,
  wheelRadius: 0.22,

  maxSpeed: 14,
  maxReverseSpeed: 4,
  acceleration: 6,
  braking: 14,
  coasting: 2.5,

  steerAngleSlow: 0.55,
  steerAngleFast: 0.12,
  steerResponse: 8,
  grip: 9,

  tiltThreshold: 7,
  tiltGain: 0.09,
  maxTilt: 0.5,
  tiltStiffness: 40,
  tiltDamping: 9
};

export const CAMERA = {
  distance: 6.9,
  minDistance: 4,
  maxDistance: 14,
  pitch: 0.33,
  minPitch: 0.05,
  maxPitch: 1.4,
  lookAhead: 3.2,
  lookHeight: 1,
  followRate: 5,

  // Radians per pixel dragged, and zoom per pixel scrolled.
  dragSensitivity: 0.006,
  zoomSensitivity: 0.001,

  returnDelay: 1.5,
  returnRate: 3,
  returnMinSpeed: 1
};
