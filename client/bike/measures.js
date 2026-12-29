// Where the main parts of the bike are, in metres from the road below its middle. x is right, y is
// up and -z is the front.

export const WHEEL_RADIUS = 0.3;
export const FRONT_AXLE = { y: WHEEL_RADIUS, z: -0.71 };
export const REAR_AXLE = { y: WHEEL_RADIUS, z: 0.64 };
// The rear wheel goes up and down around this point.
export const SWINGARM_PIVOT = { y: 0.36, z: 0.14 };
// Everything that steers turns about a line through this point, which leans back by `rake` radians.
export const STEERING = { y: 0.985, z: -0.405, rake: 0.42, turn: 0.42 };
// Middle of the right grip, and how far its outer end is turned back, in radians.
export const GRIP = { x: 0.3, y: 1.045, z: -0.345, sweep: 0.22 };
export const HEADLAMP = { y: 0.9, z: -0.665 };
// Where the silencer ends, and how far it points up from there, in radians.
export const SILENCER_END = { x: 0.17, y: 0.39, z: 0.875, rise: 0.21 };
export const TAIL_LAMP = { x: 0, y: 0.85, z: 0.985 };
// Tops of the pegs under the shoes, and how far out the middle of a shoe is.
export const RIDER_PEG = { x: 0.18, top: 0.315, z: 0.0 };
export const PASSENGER_PEG = { x: 0.225, top: 0.4, z: 0.33 };
