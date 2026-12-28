import { expect, it, vi } from 'vitest';
import { createDestinationMarker } from '../client/world/passengers/destinationMarker.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';

// The picture of the glow needs a page.
vi.mock('../client/canvasTexture.js', () => ({ createCanvasTexture: () => null }));

it('keeps the whole ring just above the road at every place to get off', () => {
  const map = loadMap();
  const marker = createDestinationMarker(map);
  const [, ring] = marker.group.children;
  for (const spot of findKerbSpots(map)) {
    marker.show(spot);
    const { x, y, z } = marker.group.position;
    const { position } = ring.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const ground = map.surfaceHeightAt(x + position.getX(i), z + position.getZ(i));
      expect(y + position.getY(i) - ground).toBeCloseTo(0.05, 4);
    }
  }
});
