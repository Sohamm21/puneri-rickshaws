import { getWeatherNoise } from './weathering.js';

// How many looks into a picture a graphics card takes for one pixel, at most, where the ground is seen from low down.
// More looks keep it sharp far ahead. The noise is so soft that a few are enough.
const NOISE_SHARPNESS = 4;

// Limits those looks for the scans of scans.js and the noise of weathering.js, which lie on nearly everything. It
// works at once: three.js would send every picture to the graphics card again. `scans` is null if they did not load.
export function setSurfaceSharpness(renderer, scans, most) {
  const { properties, state } = renderer;
  const gl = renderer.getContext();
  const filter = renderer.extensions.get('EXT_texture_filter_anisotropic');
  const limit = Math.min(most, renderer.capabilities.getMaxAnisotropy());

  function change(texture, looks) {
    // For a picture that is only sent later.
    texture.anisotropy = looks;
    const sent = properties.get(texture).__webglTexture;
    if (!sent || !filter) return;
    state.bindTexture(gl.TEXTURE_2D, sent);
    gl.texParameterf(gl.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, looks);
  }

  for (const scan of Object.values(scans ?? {}))
    for (const texture of Object.values(scan)) change(texture, limit);
  change(getWeatherNoise(), Math.min(NOISE_SHARPNESS, limit));
}
