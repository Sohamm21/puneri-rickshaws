// Pixels along each side of the test picture. It never appears on the page.
const SIZE = 512;
// Pixels along each side of the picture that is spread over it.
const GRAIN_SIZE = 256;

const CORNERS = `#version 300 es
out vec2 place;
void main() {
  // One triangle that covers everything.
  place = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(place * 2.0 - 1.0, 0.0, 1.0);
}`;

// The same kind of work as the surfaces of the street: looking into pictures, and working out light and shine.
const SURFACE = `#version 300 es
precision highp float;
uniform sampler2D grain;
in vec2 place;
out vec4 colour;
void main() {
  vec3 light = vec3(0.0);
  vec2 at = place;
  for (int i = 0; i < 48; i++) {
    vec3 look = texture(grain, at * 3.0).rgb;
    vec3 normal = normalize(look * 2.0 - 1.0 + vec3(0.0, 0.0, 1.5));
    vec3 from = normalize(vec3(sin(float(i)), 0.6, 1.0) + light * 0.01);
    float shine = pow(max(dot(normal, from), 0.001), 8.0 + look.r * 40.0);
    light += look * max(normal.z, 0.0) * 0.1 + shine * 0.2;
    at += normal.xy * 0.03 + 0.017;
  }
  colour = vec4(light / 48.0, 1.0);
}`;

// Builds the program that draws the test picture.
function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, SURFACE]
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

// Makes the picture with coarse grain that the test looks into.
function addGrain(gl) {
  const pixels = new Uint8Array(GRAIN_SIZE * GRAIN_SIZE * 4);
  for (let i = 0; i < pixels.length; i++)
    pixels[i] = (i * 7919 + (i >> 5) * 104729) % 256;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    GRAIN_SIZE,
    GRAIN_SIZE,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels
  );
  gl.generateMipmap(gl.TEXTURE_2D);
}

// Draws the picture again and again, and returns the milliseconds of the fastest one.
function timePictures(gl, program, tries, getNow) {
  addGrain(gl);
  gl.useProgram(program);
  gl.viewport(0, 0, SIZE, SIZE);
  const pixel = new Uint8Array(4);
  let best = Infinity;
  // The first picture is only there to get everything ready.
  for (let i = 0; i <= tries; i++) {
    const startedAt = getNow();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Waits until the picture is really there.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (i > 0) best = Math.min(best, getNow() - startedAt);
  }
  return best;
}

// How many milliseconds the graphics chip needs for a small picture with surfaces like those of the street, or Infinity
// if it cannot draw it. The best of `tries` counts, because the chip has to wake up first, and something else may be
// going on.
export function measureDrawing(
  tries,
  { canvas = document.createElement('canvas'), getNow = () => performance.now() } = {}
) {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false });
  if (!gl) return Infinity;
  const program = createProgram(gl);
  const best = program ? timePictures(gl, program, tries, getNow) : Infinity;
  // Phones only have room for a few of these.
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return best;
}
