const VERTEX = `
attribute vec2 corner;
varying vec2 place;
void main() {
  place = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT = `
precision highp float;
varying vec2 place;
uniform sampler2D picture;
uniform float zoom, turn, split, rays, flash, ink, dark, pulse;
uniform vec2 shake, whip;
const int LOOKS = 18;
// Beyond its edges the picture goes on as in a mirror.
vec2 mirror(vec2 at) { return 1.0 - abs(mod(at, 2.0) - 1.0); }
void main() {
  vec2 middle = place - 0.5;
  middle.x *= 0.5625;
  middle = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * middle / zoom;
  middle.x /= 0.5625;
  vec2 at = middle + 0.5 + shake;
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 colour = vec3(0.0);
  for (int i = 0; i < LOOKS; i++) {
    float share = (float(i) + noise) / float(LOOKS) - 0.5;
    vec2 blurred = (at - 0.5) * (1.0 + share * rays) + 0.5 + whip * share;
    vec2 apart = (at - 0.5) * split;
    colour += vec3(
      texture2D(picture, mirror(blurred + apart)).r,
      texture2D(picture, mirror(blurred)).g,
      texture2D(picture, mirror(blurred - apart)).b
    );
  }
  colour /= float(LOOKS);
  float light = dot(colour, vec3(0.21, 0.72, 0.07));
  // More contrast, cold shadows and warm lights.
  colour = mix(vec3(light), colour, 1.1);
  colour = mix(colour, colour * colour * (3.0 - 2.0 * colour), 0.45);
  colour += mix(vec3(-0.012, 0.004, 0.022), vec3(0.02, 0.006, -0.018), smoothstep(0.1, 0.7, light));
  float edge = smoothstep(0.35, 0.95, length((place - 0.5) * vec2(1.0, 1.1)) * 1.25);
  colour *= (1.0 + pulse) * (1.0 - 0.5 * edge);
  // The moment of an explosion, light and dark turned round like a drawing in ink.
  vec3 drawn = mix(vec3(1.0, 0.95, 0.88), vec3(0.02), smoothstep(0.3, 0.42, light));
  colour = mix(colour, drawn, ink);
  gl_FragColor = vec4(mix(colour, vec3(1.0, 0.93, 0.8), flash) * (1.0 - dark), 1.0);
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT]
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

// Paints pictures of a film with the effects of look.js on its `canvas`.
export function createPainter(width, height) {
  const canvas = new OffscreenCanvas(width, height);
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, alpha: false });
  const program = createProgram(gl);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // One triangle that covers everything.
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
  ])
    gl.texParameteri(gl.TEXTURE_2D, name, value);

  function paint(frame, look) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
    for (const [name, value] of Object.entries(look)) {
      const uniform = gl.getUniformLocation(program, name);
      if (Array.isArray(value)) gl.uniform2f(uniform, ...value);
      else gl.uniform1f(uniform, value);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { canvas, paint };
}
