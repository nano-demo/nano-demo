// Infinitely thin upright walls trace NANODEMO on a white floor, seen from above. A red, a green
// and a blue light hang over them and can be dragged. Units: the box is 8 x 1.
(function () {
  const LETTER = 0.58;        // letter height
  const STRETCH = 1.2;        // horizontal stretch of the letters
  const GAP = 0.62;           // letter spacing, relative to letter height
  const SLANT = 0.2;          // italic lean of the uprights
  const RISE = 0.2;           // upward tilt of the bars, so side light catches them
  const CAMERA = 9;           // camera height
  const LIGHT = 3.4;          // light height

  const arc = (cx, rx, from, to, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
      return [cx + rx * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
    });

  // [width, ...centre lines], y up, letter height 1.
  const GLYPHS = {
    N: [0.7, [[0, 0], [0, 1], [0.7, 0], [0.7, 1]]],
    A: [0.8, [[0, 0], [0.4, 1], [0.8, 0]], [[0.132, 0.33], [0.668, 0.33]]],
    O: [0.8, arc(0.4, 0.4, 0, 360, 36)],
    D: [0.72, [[0.3, 0], [0, 0], [0, 1], [0.3, 1]], arc(0.3, 0.42, 90, -90, 18)],
    E: [0.56, [[0.56, 0], [0, 0], [0, 1], [0.56, 1]], [[0, 0.5], [0.48, 0.5]]],
    M: [0.9, [[0, 0], [0, 1], [0.45, 0.15], [0.9, 1], [0.9, 0]]],
  };

  const word = [..."NANODEMO"].map((c) => GLYPHS[c]);
  const total = word.reduce((w, g) => w + g[0] * STRETCH, 0) + GAP * (word.length - 1);
  const segments = [];
  let x0 = -total / 2;
  for (const [width, ...lines] of word) {
    const place = ([x, y]) => [
      (x0 + x * STRETCH + SLANT * (y - 0.5)) * LETTER,
      (y - 0.5 + RISE * (x - width / 2) * STRETCH) * LETTER,
    ];
    for (const line of lines)
      for (let i = 1; i < line.length; i++) segments.push(...place(line[i - 1]), ...place(line[i]));
    x0 += width * STRETCH + GAP;
  }

  // Drag the lights by their on-screen position. They start in a column on the right.
  const setup = (canvas) => {
    const lights = [[3.88, 0.35], [3.88, -0.03], [3.88, -0.41]].map(([px, py]) => ({ px, py, size: 1 }));
    let active = null, hover = null, dx = 0, dy = 0;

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
      dx = active.px - x;
      dy = active.py - y;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", (e) => {
      const [x, y, u] = locate(e);
      if (!active) { hover = pick(x, y, u); canvas.style.cursor = hover ? "grab" : ""; return; }
      active.px = Math.min(3.9, Math.max(-3.9, x + dx));
      active.py = Math.min(0.36, Math.max(-0.41, y + dy));
    });
    const drop = () => { active = null; canvas.style.cursor = ""; };
    canvas.addEventListener("pointerup", drop);
    canvas.addEventListener("pointercancel", drop);
    canvas.addEventListener("pointerleave", () => { hover = null; });

    return () => {
      // Lights swell slightly while hovered or held.
      for (const l of lights) l.size += ((l === (active || hover) ? 1.12 : 1) - l.size) * 0.25;
      return {
        uSegments: [4, segments],
        uLights: [2, lights.flatMap((l) => [l.px, l.py])],
        uSizes: [1, lights.map((l) => l.size)],
      };
    };
  };

  TITLES.walls = {
    label: "Lights",
    setup,
    frag: `
const int COUNT = ${segments.length / 4};
uniform vec4 uSegments[COUNT];
uniform float uSizes[3];
uniform vec2 uLights[3];           // plan positions, drawn where they are

const float CAMERA = ${CAMERA.toFixed(2)};
const float LIGHT = ${LIGHT.toFixed(2)};
const float WALL = 0.09;           // wall height
const float SOFT = 0.07;           // light radius
const float REACH = 5.0;           // distance at which a light has halved

// Distance to the nearest wall in plan view.
float nearest(vec2 p) {
  float best = 1e9;
  for (int i = 0; i < COUNT; i++) {
    vec2 a = p - uSegments[i].xy, b = uSegments[i].zw - uSegments[i].xy;
    vec2 v = a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0);
    best = min(best, dot(v, v));
  }
  return sqrt(best);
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

// Fraction of the light that is visible from the point p at height z.
float visible(vec2 p, float z, vec2 light, float dither) {
  float h = LIGHT - z, top = WALL - z;
  if (top <= 0.0) return 1.0;
  float D = max(length(light - p), 1e-4);
  vec2 d = (light - p) / D, n = vec2(-d.y, d.x);
  if (z == 0.0) p -= 1e-4 * d;     // floor points exactly on a wall line count as behind it
  float l = length(vec2(D, h));
  float reach = top * (D + SOFT) / (h - SOFT);
  float spread = SOFT * min(reach / D, 1.0) + 1e-3;
  uint hidden = 0u;

  for (int i = 0; i < COUNT; i++) {
    vec2 a = uSegments[i].xy - p, b = uSegments[i].zw - p;
    a = vec2(dot(a, d), dot(a, n));
    b = vec2(dot(b, d), dot(b, n));
    if (a.x > b.x) { vec2 t = a; a = b; b = t; }
    if (b.x < 1e-5 || a.x > reach || min(a.y, b.y) > spread || max(a.y, b.y) < -spread) continue;
    if (a.x < 1e-5) a = mix(a, b, (1e-5 - a.x) / (b.x - a.x));

    // Project both ends of the wall onto the light.
    vec2 ends = vec2(a.y / a.x, b.y / b.x) * D / SOFT;
    float lo = min(ends.x, ends.y), hi = max(ends.x, ends.y);
    if (hi <= -1.0 || lo >= 1.0) continue;

    // Where the central ray, or the nearest one to it, crosses the wall.
    float dy = b.y - a.y;
    float x = mix(a.x, b.x, abs(dy) < 1e-6 ? 0.0 : clamp(-a.y / dy, 0.0, 1.0));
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
    vec2 light = uLights[k];
    vec3 toLight = vec3(light - p, LIGHT - z);
    float facing = normal.z > 0.5 ? 1.0 : max(dot(normal, normalize(toLight)), 0.0);
    if (facing <= 0.0) continue;
    float D = length(toLight.xy) / REACH;
    e[k] = facing / (1.0 + D * D) * visible(p, z, light, dither);
  }
  return e;
}

// Trace one view ray, given by the point where it meets the floor. In plan view
// it is a short segment from p, at wall height, out to s.
vec3 trace(vec2 s, float dither) {
  vec2 p = s * (1.0 - WALL / CAMERA), r = s - p, along = vec2(0.0);
  float t = 1.0;
  for (int i = 0; i < COUNT; i++) {
    vec2 a = uSegments[i].xy - p, b = uSegments[i].zw - uSegments[i].xy;
    float det = r.x * b.y - r.y * b.x;
    if (abs(det) < 1e-9) continue;
    float hit = (a.x * b.y - a.y * b.x) / det, u = (a.x * r.y - a.y * r.x) / det;
    if (hit >= 0.0 && hit < t && u >= 0.0 && u <= 1.0) { t = hit; along = b; }
  }
  if (t == 1.0) return shade(s, 0.0, vec3(0.0, 0.0, 1.0), dither);
  vec2 n = normalize(vec2(-along.y, along.x));
  if (dot(n, r) > 0.0) n = -n;     // the side that faces the camera
  return shade(p + r * t + n * 1e-4, WALL * (1.0 - t), vec3(n, 0.0), dither);
}

vec3 display(vec3 e) {
  e = 1.0 - exp(-2.8 * e);         // soft exposure curve
  e = 0.012 + 0.988 * e;
  return mix(12.92 * e, 1.055 * pow(e, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, e));
}

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 1.0 / iResolution.y;
  vec2 s = (fragCoord - 0.5 * iResolution.xy) * px;
  float dither = fract(52.9829189 * fract(dot(floor(fragCoord), vec2(0.06711056, 0.00583715))));

  // Supersample only around the walls; shadow edges are already smooth.
  vec3 e;
  if (nearest(s * (1.0 - 0.5 * WALL / CAMERA)) < 0.5 * WALL / CAMERA * length(s) + 1.5 * px) {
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

  // The lamps: a coloured disc in a black ring, with a ridged grab bar on top.
  for (int k = 0; k < 3; k++) {
    vec3 hue = vec3(k == 0, k == 1, k == 2);
    vec2 q = (s - uLights[k]) / uSizes[k];
    float w = px / uSizes[k];
    vec2 g = q - vec2(0.0, 0.094);
    float body = min(length(q) - 0.072, box(g, vec2(0.046, 0.024), 0.012));
    float ridges = box(vec2(abs(abs(g.x) - 0.01) - 0.01, g.y), vec2(0.0035, 0.011), 0.002);
    col = mix(col, vec3(1.0), clamp((0.009 - body) / w + 0.5, 0.0, 1.0));
    col = mix(col, vec3(0.0), clamp(0.5 - body / w, 0.0, 1.0));
    col = mix(col, vec3(1.0), clamp(0.5 - ridges / w, 0.0, 1.0));
    col = mix(col, mix(hue, vec3(1.0), 0.12), clamp((0.053 - length(q)) / w + 0.5, 0.0, 1.0));
  }
  fragColor = vec4(col, 1.0);
}`,
  };
})();
