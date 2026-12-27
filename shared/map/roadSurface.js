import { STREET } from '../config.js';
import { clamp, lerp } from '../math.js';

const { edgeHeight, middleHeight, edgeOffset, shoulderWidth } = STREET.tar;

// How high the tar is, this far to the side of the middle of the road. Layer upon layer of repairs
// has raised it above the parking strips, and it is highest in the middle so that water runs off.
export function getTarHeight(offset) {
  const outward = Math.abs(offset);
  if (outward <= edgeOffset) {
    return lerp(middleHeight, edgeHeight, (outward / edgeOffset) ** 2);
  }
  return edgeHeight * clamp(1 - (outward - edgeOffset) / shoulderWidth, 0, 1);
}

// How far the ground below something at { x, z, yaw } leans sideways, in radians. Positive when
// its right side is higher. `halfTrack` is how far its wheels are from its middle.
export function getCrossfall(surfaceHeightAt, { x, z, yaw }, halfTrack) {
  const right = { x: Math.cos(yaw) * halfTrack, z: -Math.sin(yaw) * halfTrack };
  const rise =
    surfaceHeightAt(x + right.x, z + right.z) - surfaceHeightAt(x - right.x, z - right.z);
  return Math.atan(rise / (2 * halfTrack));
}
