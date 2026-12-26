// Upright walls trace NANODEMO on a white floor, seen from above. A red, a green
// and a blue light hang over them and can be dragged. Units: the box is 8 x 1.
(function () {
  const LETTER = 0.58;        // letter height
  const STRETCH = 1.2;        // horizontal stretch of the letters
  const GAP = 0.62;           // letter spacing, relative to letter height
  const CAMERA = 9;           // camera height
  const LIGHT = 1.4;          // light height

  const arc = (cx, rx, from, to, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
      return [cx + rx * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
    });

  // [width, ...centre lines], y up, letter height 1.
  const GLYPHS = {
    N: [0.7, [[0, 0], [0, 1], [0.7, 0], [0.7, 1]]],
    A: [0.8, [[0, 0], [0.4, 1], [0.8, 0]], [[0.132, 0.33], [0.668, 0.33]]],
    O: [0.8, arc(0.4, 0.4, 0, 360, 28)],
    D: [0.72, [[0.3, 0], [0, 0], [0, 1], [0.3, 1]], arc(0.3, 0.42, 90, -90, 14)],
    E: [0.56, [[0.56, 0], [0, 0], [0, 1], [0.56, 1]], [[0, 0.5], [0.48, 0.5]]],
    M: [0.9, [[0, 0], [0, 1], [0.45, 0.15], [0.9, 1], [0.9, 0]]],
  };

  const word = [..."NANODEMO"].map((c) => GLYPHS[c]);
  const total = word.reduce((w, g) => w + g[0] * STRETCH, 0) + GAP * (word.length - 1);
  const segments = [];
  let x0 = -total / 2;
  for (const [width, ...lines] of word) {
    const place = ([x, y]) => [(x0 + x * STRETCH) * LETTER, (y - 0.5) * LETTER];
    for (const line of lines)
      for (let i = 1; i < line.length; i++) segments.push(...place(line[i - 1]), ...place(line[i]));
    x0 += width * STRETCH + GAP;
  }

  // Drag the lights by their on-screen position; untouched lights drift slowly.
  const setup = (canvas) => {
    const lights = [
      { x: -2.3, y: 0.3, sway: 0.7, rate: 0.17 },
      { x: 0.1, y: -0.34, sway: 0.7, rate: 0.13 },
      { x: 2.4, y: 0.26, sway: 0.7, rate: 0.15 },
    ].map((l) => ({ ...l, px: l.x, py: l.y, held: false }));
    let active = null, dx = 0, dy = 0;

    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width - 0.5) * 8, 0.5 - (e.clientY - r.top) / r.height, 8 / r.width];
    };
    const pick = (x, y, unitsPerPixel) => {
      const near = lights.map((l) => [Math.hypot(l.px - x, l.py - y), l]).sort((a, b) => a[0] - b[0])[0];
      return near[0] < Math.max(0.2, 24 * unitsPerPixel) ? near[1] : null;
    };
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => {
      const [x, y, u] = locate(e);
      active = pick(x, y, u);
      if (!active) return;
      active.held = true;
      dx = active.px - x;
      dy = active.py - y;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", (e) => {
      const [x, y, u] = locate(e);
      if (!active) { canvas.style.cursor = pick(x, y, u) ? "grab" : ""; return; }
      active.px = Math.min(3.9, Math.max(-3.9, x + dx));
      active.py = Math.min(0.42, Math.max(-0.42, y + dy));
    });
    const drop = () => { active = null; canvas.style.cursor = ""; };
    canvas.addEventListener("pointerup", drop);
    canvas.addEventListener("pointercancel", drop);

    return (t) => {
      for (const l of lights) if (!l.held) l.px = l.x + l.sway * Math.sin(l.rate * t);
      return { uSegments: [4, segments], uLights: [2, lights.flatMap((l) => [l.px, l.py])] };
    };
  };

  TITLES.walls = {
    setup,
    frag: `
const int COUNT = ${segments.length / 4};
uniform vec4 uSegments[COUNT];
uniform vec2 uLights[3];           // on-screen positions

const float CAMERA = ${CAMERA.toFixed(2)};
const float LIGHT = ${LIGHT.toFixed(2)};
const float WALL = 0.18;           // wall height
const float HALF = 0.016;          // half the wall thickness
const float SOFT = 0.07;           // light radius
const float REACH = 3.6;           // distance at which a light has halved

// Signed distance to the walls in plan view, and the outward normal.
vec3 walls(vec2 p) {
  float best = 1e9;
  vec2 dir = vec2(0.0);
  for (int i = 0; i < COUNT; i++) {
    vec2 a = p - uSegments[i].xy, b = uSegments[i].zw - uSegments[i].xy;
    vec2 v = a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0);
    float d = dot(v, v);
    if (d < best) { best = d; dir = v; }
  }
  best = sqrt(best);
  return vec3(best - HALF, dir / max(best, 1e-6));
}

// Each light is an area light with 32 samples, one per bit. Sample i sits at
// u = i / 32 across the light and at v = bitreverse(i) / 32 up it. A wall hides a
// contiguous range in u and everything below some v, so it is a mask, and taking
// the OR over walls gives their exact union.
uint below(int n) { return n <= 0 ? 0u : n >= 32 ? 0xffffffffu : (1u << uint(n)) - 1u; }

uint lower(int n) {
  if (n <= 0) return 0u;
  if (n >= 32) return 0xffffffffu;
  uint m = 0u;
  // Bits whose reversed index is below n: split n into aligned power-of-two blocks.
  int start = 0;
  for (int k = 4; k >= 0; k--) {
    if ((n & (1 << k)) == 0) continue;
    int r = start, rev = 0;
    for (int b = 0; b < 5; b++) { rev = (rev << 1) | (r & 1); r >>= 1; }
    int stride = 32 >> k;
    for (int j = rev; j < 32; j += stride) m |= 1u << uint(j);
    start += 1 << k;
  }
  return m;
}

float ones(uint x) {
  x -= (x >> 1) & 0x55555555u;
  x = (x & 0x33333333u) + ((x >> 2) & 0x33333333u);
  x = (x + (x >> 4)) & 0x0f0f0f0fu;
  return float((x * 0x01010101u) >> 24);
}

// Area of a unit disc to one side of a chord, which gives a round light's falloff.
float disc(float x) { return smoothstep(-1.0, 1.0, x); }

// Tangent of the angle to either edge of a wall end seen from the origin.
vec2 edges(vec2 q) {
  float m = length(q);
  float s = min(HALF / m, 1.0), c = sqrt(1.0 - s * s);
  vec2 lo = vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  vec2 hi = vec2(q.x * c - q.y * s, q.y * c + q.x * s);
  return vec2(lo.x > 1e-5 ? lo.y / lo.x : sign(lo.y) * 1e5,
              hi.x > 1e-5 ? hi.y / hi.x : sign(hi.y) * 1e5);
}

// Fraction of the light that is visible from the point p at height z.
float visible(vec2 p, float z, vec2 light, float dither) {
  float h = LIGHT - z, top = WALL - z;
  if (top <= 0.0) return 1.0;
  float D = max(length(light - p), 1e-4);
  vec2 d = (light - p) / D, n = vec2(-d.y, d.x);
  float l = length(vec2(D, h));
  float reach = top * (D + SOFT) / (h - SOFT) + HALF;
  float spread = HALF + SOFT * min(reach / D, 1.0) + 1e-3;
  uint hidden = 0u;

  for (int i = 0; i < COUNT; i++) {
    vec2 a = uSegments[i].xy - p, b = uSegments[i].zw - p;
    a = vec2(dot(a, d), dot(a, n));
    b = vec2(dot(b, d), dot(b, n));
    if (a.x > b.x) { vec2 t = a; a = b; b = t; }
    if (b.x < 1e-3 || a.x > reach || min(a.y, b.y) > spread || max(a.y, b.y) < -spread) continue;
    if (a.x < 1e-3) a = mix(a, b, (1e-3 - a.x) / (b.x - a.x));

    vec2 ea = edges(a), eb = edges(b);
    float lo = min(ea.x, eb.x) * D / SOFT, hi = max(ea.y, eb.y) * D / SOFT;
    if (hi <= -1.0 || lo >= 1.0) continue;

    // Nearest point where the central ray is inside the wall.
    float dy = b.y - a.y;
    dy = abs(dy) < 1e-5 ? 1e-5 : dy;
    vec2 s = clamp((vec2(-HALF, HALF) - a.y) / dy, 0.0, 1.0);
    float x = max(mix(a.x, b.x, min(s.x, s.y)), 0.0);
    float v = (top * D - x * h) * l / (SOFT * (x * D + top * h));
    if (v <= -1.0) continue;

    uint across = below(int(disc(hi) * 32.0 + dither)) & ~below(int(disc(lo) * 32.0 + dither));
    hidden |= across & lower(int(disc(v) * 32.0 + dither));
  }
  return 1.0 - ones(hidden) / 32.0;
}

// Light arriving at a surface point. Each light only feeds its own channel, so
// the three add up to white where nothing is in the way.
vec3 shade(vec2 p, float z, vec3 normal, float dither) {
  vec3 e = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    vec2 light = uLights[k] * (1.0 - LIGHT / CAMERA);
    vec3 toLight = vec3(light - p, LIGHT - z);
    float facing = normal.z > 0.5 ? 1.0 : max(dot(normal, normalize(toLight)), 0.0);
    if (facing <= 0.0) continue;
    float D = length(toLight.xy) / REACH;
    e[k] = facing / (1.0 + D * D) * visible(p, z, light, dither);
  }
  return e;
}

// Trace one view ray, given by the point where it meets the floor.
vec3 trace(vec2 s, float dither) {
  vec2 p = s * (1.0 - WALL / CAMERA);
  vec2 step = s - p;
  float far = length(step), t = 0.0;
  vec3 w = walls(p);
  if (w.x < 0.0) return shade(p, WALL, vec3(0.0, 0.0, 1.0), dither);
  for (int i = 0; i < 12 && t < far; i++) {
    if (w.x < 4e-4) {
      vec2 q = p + step * t / far;
      return shade(q + w.yz * 1e-3, WALL * (1.0 - t / far), vec3(w.yz, 0.0), dither);
    }
    t += w.x;
    if (t < far) w = walls(p + step * t / far);
  }
  return shade(s, 0.0, vec3(0.0, 0.0, 1.0), dither);
}

vec3 display(vec3 e) {
  e = 1.0 - exp(-2.8 * e);         // soft exposure curve
  e = 0.012 + 0.988 * e;
  return mix(12.92 * e, 1.055 * pow(e, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, e));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 s = (fragCoord - 0.5 * iResolution.xy) * px;
  float dither = fract(52.9829189 * fract(dot(floor(fragCoord), vec2(0.06711056, 0.00583715))));

  // Supersample only around the walls; shadow edges are already smooth.
  vec3 e;
  if (walls(s * (1.0 - 0.5 * WALL / CAMERA)).x < 0.5 * WALL / CAMERA * length(s) + 1.5 * px) {
    e = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i & 1, i >> 1) * 0.5 - 0.25;
      o = mat2(0.894, 0.447, -0.447, 0.894) * o;
      e += trace(s + o * px, fract(dither + 0.25 * float(i))) * 0.25;
    }
  } else {
    e = trace(s, dither);
  }
  vec3 col = display(e);

  // The bulbs.
  for (int k = 0; k < 3; k++) {
    vec3 hue = vec3(k == 0, k == 1, k == 2);
    float d = length(s - uLights[k]);
    col = mix(col, vec3(1.0), clamp((0.062 - d) / px + 0.5, 0.0, 1.0));
    col = mix(col, mix(hue, vec3(1.0), 0.12), clamp((0.048 - d) / px + 0.5, 0.0, 1.0));
  }
  fragColor = vec4(col, 1.0);
}`,
  };
})();
