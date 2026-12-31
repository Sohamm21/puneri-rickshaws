import { measureHarmonics } from './harmonics.js';
import { drawReflectionCube } from './reflectionCube.js';
import { setSurroundingLight } from './simpleReflections.js';

// Turns a picture of the surroundings into light for all materials, from sharp reflections to matt ones. `turn` is how
// far it is turned around the vertical axis, and `generator` a PMREMGenerator.
//
// There are two kinds: the full one of three.js, and the cheap one of simpleReflections.js, which is made when it is
// first needed. Returns { prepare, show, dispose }.
export function createSurroundingsLight(renderer, generator, picture, turn) {
  const full = generator.fromEquirectangular(picture);
  let image = picture.image;
  let simple = null;
  picture.dispose();

  // Gets one of the kinds ready.
  function prepare(isFull) {
    if (isFull || simple) return;
    simple = {
      harmonics: measureHarmonics(image, turn),
      cube: drawReflectionCube(renderer, full.texture, turn)
    };
    image = null;
  }

  // Lights a scene with one of the kinds.
  function show(scene, isFull) {
    prepare(isFull);
    if (!isFull) setSurroundingLight(simple.harmonics);
    scene.environment = isFull ? full.texture : simple.cube.texture;
    // The cube has been drawn with the turn in it.
    scene.environmentRotation.y = isFull ? turn : 0;
  }

  function dispose() {
    full.dispose();
    simple?.cube.dispose();
  }

  return { prepare, show, dispose };
}
