// Shadertoy-style title runner. Each titles/*.js file adds an entry to TITLES:
//   TITLES.name = { label, frag, channel0? }
// `frag` defines mainImage(out vec4, in vec2) and may use iTime, iResolution, iMouse, iChannel0.
// `channel0` is optional RGBA texture data: { width, height, data }, as bytes or as floats.
// `params` is optional: { NAME: [label, default, min, max, step] }. Each one is a float uniform
// that `frag` can use by name, and gets a slider when the page is opened with ?tune.
// `setup(canvas)` is optional, for interaction. It returns update(iTime, params), called every frame,
// which returns uniforms as { name: [components, flatArray] }; declare them in `frag`.
// It may also return iChannel0, a Float32Array that replaces a float texture's contents.
// Optional `still` is the iTime at which the title waits, paused, for visitors who prefer
// reduced motion.
// Optional `hidden: true` leaves a title out of the dots and the random choice; it can still
// be opened with ?title=name.
// The page opens on a random title, or on the one named by ?title=name in the URL.
window.TITLES = {};

// Current parameter values of a title, starting from its defaults.
window.titleValues = function (title) {
  if (!title.values) {
    title.values = {};
    for (const [key, p] of Object.entries(title.params || {})) title.values[key] = p[1];
  }
  return title.values;
};

// Runs a title on a fresh canvas, with time from clock(now) in seconds. Returns a function
// that stops it, or null without WebGL2.
window.startTitle = function (canvas, name, clock) {
  const title = TITLES[name];
  const values = titleValues(title);

  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return null;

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
    ${Object.keys(values).map((key) => `uniform float ${key};`).join("\n")}
    ${title.frag}
    void main() {
      vec4 c = vec4(0.0);
      mainImage(c, gl_FragCoord.xy);
      outColor = vec4(c.rgb, 1.0);
    }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  if (title.channel0) {
    const { width, height, data } = title.channel0;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const float = data instanceof Float32Array;
    gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA32F : gl.RGBA8, width, height, 0, gl.RGBA, float ? gl.FLOAT : gl.UNSIGNED_BYTE, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  }

  const locations = {};
  const loc = (n) => (n in locations ? locations[n] : (locations[n] = gl.getUniformLocation(prog, n)));
  const uRes = loc("iResolution"), uTime = loc("iTime"), uMouse = loc("iMouse");
  const mouse = [0, 0];
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse[0] = (e.clientX - r.left) / r.width;
    mouse[1] = 1 - (e.clientY - r.top) / r.height;
  });

  const update = title.setup ? title.setup(canvas) : () => ({});
  let running = true;
  const frame = (now) => {
    if (!running) return;
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    const t = clock(now);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform3f(uRes, w, h, 1);
    gl.uniform1f(uTime, t);
    for (const key in values) gl.uniform1f(loc(key), values[key]);
    const { iChannel0, ...uniforms } = update(t, values);
    if (iChannel0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, title.channel0.width, title.channel0.height, gl.RGBA, gl.FLOAT, iChannel0);
    for (const [n, [size, array]] of Object.entries(uniforms)) gl[`uniform${size}fv`](loc(n), array);
    gl.uniform4f(uMouse, mouse[0] * w, mouse[1] * h, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => {
    running = false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
};

// Fills `heading` with a title, `nav` with one dot per title to switch between them, and
// `controls` with play/pause and reset buttons.
window.initTitles = function (heading, nav, controls) {
  const names = Object.keys(TITLES).filter((name) => !TITLES[name].hidden);
  const tuner = window.createTuner && createTuner();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stop = null, current = null, paused = false, time = 0, last = null;

  // Title time runs only while playing.
  const clock = (now) => {
    if (!paused && last !== null) time += Math.max(0, now - last) / 1000;
    last = now;
    return time;
  };
  const ICONS = {
    Pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
    Play: '<path d="M8 4.8v14.4L19.5 12z"/>',
    Reset: '<path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="#000" stroke-width="2.2"/><path d="M12.6 1.2v7.6L7.4 5z"/>',
  };
  const button = (action) => {
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", action);
    controls.append(b);
    return b;
  };
  const label = (b, name) => {
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
    b.title = name;
    b.setAttribute("aria-label", name);
  };
  const setPaused = (on) => { paused = on; label(toggle, on ? "Play" : "Pause"); };
  const toggle = button(() => setPaused(!paused));
  label(button(() => { show(current); setPaused(false); }), "Reset");

  const show = (name) => {
    if (stop) stop();
    current = name;
    time = reduced ? TITLES[name].still || 0 : 0;
    last = null;
    setPaused(reduced);
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", heading.dataset.text);
    heading.replaceChildren(canvas);
    stop = startTitle(canvas, name, clock);
    if (!stop) { heading.textContent = heading.dataset.text; nav.hidden = controls.hidden = true; return; }
    for (const dot of nav.children) dot.setAttribute("aria-pressed", dot.dataset.name === name);
    if (tuner) tuner(TITLES[name], name);
  };

  for (const name of names) {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.dataset.name = name;
    dot.title = TITLES[name].label;
    dot.setAttribute("aria-label", TITLES[name].label);
    dot.addEventListener("click", () => { if (dot.getAttribute("aria-pressed") !== "true") show(name); });
    nav.append(dot);
  }
  const asked = new URLSearchParams(location.search).get("title");
  show(Object.hasOwn(TITLES, asked) ? asked : names[Math.floor(Math.random() * names.length)]);
};
