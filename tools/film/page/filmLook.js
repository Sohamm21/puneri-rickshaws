const VERTEX = `#version 300 es
in vec2 corner;
out vec2 spot;
void main() {
  spot = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform float light;
uniform float colour;
uniform float warmth;
uniform float depth;
uniform float moment;
in vec2 spot;
out vec4 result;
float getGrain(vec2 place) {
  vec3 mixed = fract(vec3(place.xyx) * 0.1031 + moment);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}
void main() {
  vec3 tone = texture(picture, vec2(spot.x, 1.0 - spot.y)).rgb;
  tone *= light * vec3(1.0 + warmth, 1.0, 1.0 - warmth);
  // A little deeper in the shadows, but never quite black.
  tone = mix(tone, tone * tone * (3.0 - 2.0 * tone), depth) * 0.985 + 0.01;
  // Lamps and sunlit road come softly to white instead of burning out.
  vec3 over = max(tone - 0.7, 0.0);
  tone = min(tone, 0.7) + 0.27 * (1.0 - exp(-over / 0.27));
  float grey = dot(tone, vec3(0.2126, 0.7152, 0.0722));
  tone = mix(vec3(grey), tone, colour);
  // Cool shadows and warm light.
  tone += mix(vec3(-0.006, 0.0, 0.012), vec3(0.01, 0.002, -0.012), smoothstep(0.08, 0.7, grey));
  float grain = getGrain(gl_FragCoord.xy) + getGrain(gl_FragCoord.xy + 71.0) - 1.0;
  tone += grain * 0.018 * (1.0 - 0.6 * grey);
  result = vec4(tone, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

// The one look of the whole reel, for all clips and the effects between them. `draw` takes the picture of `source` with how
// much `light`, `colour`, `warmth` and `depth` of its shadows it gets, and puts it on `canvas`.
export function createFilmLook(source) {
  const canvas = new OffscreenCanvas(source.width, source.height);
  const gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true });
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'corner');
  gl.vertexAttribPointer(
    gl.getAttribLocation(program, 'corner'),
    2,
    gl.FLOAT,
    false,
    0,
    0
  );
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const set = (name, value) => gl.uniform1f(gl.getUniformLocation(program, name), value);
  let count = 0;

  function draw({ light = 1, colour = 1, warmth = 0, depth = 0.16 }) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    set('light', light);
    set('colour', colour);
    set('warmth', warmth);
    set('depth', depth);
    set('moment', (count++ * 0.61803) % 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { canvas, draw };
}
