// Shadertoy-style title runner. Each titles/*.js file adds an entry to TITLES:
//   TITLES.name = { frag, channel0? }
// `frag` defines mainImage(out vec4, in vec2) and may use iTime, iResolution, iMouse, iChannel0.
// `channel0` is optional RGBA8 texture data: { width, height, data }.
// `setup(canvas)` is optional, for interaction. It returns update(iTime), called every frame,
// which returns uniforms as { name: [components, flatArray] }; declare them in `frag`.
// Optional `still` is the iTime shown to visitors who prefer reduced motion.
// Append ?title=name to the URL to force a specific title.
window.TITLES = {};

window.startTitle = function (canvas) {
  const names = Object.keys(TITLES);
  const forced = new URLSearchParams(location.search).get("title");
  const name = names.includes(forced) ? forced : names[Math.floor(Math.random() * names.length)];
  const title = TITLES[name];

  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return false;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(name, gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(2.0 * p - 1.0, 0.0, 1.0);
    }`));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    precision highp int;
    uniform vec3 iResolution;
    uniform float iTime;
    uniform vec4 iMouse;
    uniform sampler2D iChannel0;
    out vec4 outColor;
    ${title.frag}
    void main() {
      vec4 c = vec4(0.0);
      mainImage(c, gl_FragCoord.xy);
      outColor = vec4(c.rgb, 1.0);
    }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);

  if (title.channel0) {
    const { width, height, data } = title.channel0;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  }

  const loc = (n) => gl.getUniformLocation(prog, n);
  const uRes = loc("iResolution"), uTime = loc("iTime"), uMouse = loc("iMouse");
  const mouse = [0, 0];
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse[0] = (e.clientX - r.left) / r.width;
    mouse[1] = 1 - (e.clientY - r.top) / r.height;
  });

  const update = title.setup ? title.setup(canvas) : () => ({});
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const start = performance.now();
  const frame = (now) => {
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    const t = still.matches ? (title.still || 0) : Math.max(0, now - start) / 1000;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform3f(uRes, w, h, 1);
    gl.uniform1f(uTime, t);
    for (const [n, [size, values]] of Object.entries(update(t))) gl[`uniform${size}fv`](loc(n), values);
    gl.uniform4f(uMouse, mouse[0] * w, mouse[1] * h, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return true;
};
