export const PHYSICS = {
  gravity: -9.81,
  timestep: 1 / 60,
  maxFrameTime: 0.1
};

export const WORLD = {
  groundSize: 2600
};

// Metres. OpenStreetMap has no widths for FC Road, so these are estimates.
export const STREET = {
  // The outer strip of the road, past the white edge line, is taken up by parking.
  roadHalfWidth: 6.4,
  drivingHalfWidth: 4.4,
  footpathWidth: 2.8,
  footpathHeight: 0.1,
  boundaryOffset: 9.2,
  startDistance: 12,
  endDistance: 942,
  spawnDistance: 24,
  // Scenery carries on this far past each end, so the road does not stop at nothing.
  overrun: 90
};

// Metres and seconds. The walking lanes lie behind the bollards, out of a rickshaw's reach.
export const PEOPLE = {
  spacing: 7,
  standingShare: 0.3,
  phoneShare: 0.25,
  minWalkSpeed: 0.9,
  maxWalkSpeed: 1.5,
  turnRate: 2.5,
  personalSpace: 0.9,
  northLane: 9.6,
  southLane: 10.1,
  standingLane: 10.7,
  detailDistance: 24,
  viewDistance: 90,

  crossing: {
    minPerZebra: 2,
    extraPerZebra: 3,
    jaywalkerSpacing: 45,
    waitOffset: 7.3,
    minWait: 3,
    maxWait: 11,
    minSpeed: 1.1,
    maxSpeed: 1.7,
    hurrySpeed: 2.9,
    maxPace: 1.5,
    turnRate: 6,

    // How many seconds ahead they look before stepping out, and while on the road.
    carefulNotice: 4,
    boldNotice: 1.8,
    reactionTime: 1.5,
    // Some people never look up, and notice far too late.
    distractedShare: 0.45,
    distractedReactionTime: 0.08,
    // Room they keep from the middle of a rickshaw's path.
    safeGap: 1.4,
    // Below this speed a rickshaw is walked around, not waited for.
    slowSpeed: 1
  },

  // Anyone hit faster than `knockdownSpeed` is thrown, lies still, then fades away. Somebody
  // else takes their place later, once the rickshaw is too far away to see it.
  accident: {
    knockdownSpeed: 3,
    throwShare: 0.6,
    liftShare: 0.24,
    maxLift: 2.4,
    friction: 9,
    lyingTime: 5,
    fadeTime: 1.5,
    returnDelay: 20
  }
};

// Units: metres, seconds, radians.
export const RICKSHAW = {
  halfWidth: 0.65,
  halfHeight: 0.8,
  halfLength: 1.3,
  wheelbase: 2,
  wheelRadius: 0.22,
  rearWheelX: 0.55,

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
  tiltDamping: 9,

  // Share of its speed left after hitting a person.
  speedAfterHit: 0.45,

  // Wheels climbing over someone lying on the road, in metres and metres a second.
  bump: {
    bodyHalfLength: 0.75,
    bodyReach: 0.34,
    bodyHeight: 0.19,
    maxRise: 1.1,
    // Share of its speed left after each wheel goes over.
    speedAfterWheel: 0.93,
    // Only part of the bump reaches the camera, because a jumping view makes people feel sick.
    cameraShare: 0.3
  }
};

export const CAMERA = {
  // A wide view stretches the screen edges and causes motion sickness, so it is capped.
  maxHorizontalFov: 72,
  verticalFov: 48,
  distance: 9,
  minDistance: 5,
  maxDistance: 18,
  pitch: 0.21,
  minPitch: 0.05,
  maxPitch: 1.4,
  lookAhead: 9,
  lookHeight: 1.5,
  followRate: 2.6,

  // Radians per pixel dragged, and zoom per pixel scrolled.
  dragSensitivity: 0.006,
  zoomSensitivity: 0.001,

  returnDelay: 1.5,
  returnRate: 3,
  returnMinSpeed: 1,

  // The camera moves in when a building is behind it, quickly in and gently back out.
  wallGap: 0.7,
  closestToWall: 3,
  moveInRate: 14,
  moveOutRate: 1.8
};
