import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';

// Brightens glass towards the top, where it reflects the sky instead of the street.
export function reflectSky(geometry, bottomShade, topShade) {
  const { position } = geometry.attributes;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const shade = Array.from({ length: position.count }, (_, i) =>
    lerp(bottomShade, topShade, (position.getY(i) - min.y) / (max.y - min.y))
  );
  return geometry.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
}
