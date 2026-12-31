// Upright walls, infinitely thin by default, trace NANODEMO on a white floor, seen from above. A red, a green
// and a blue light hang over them and can be dragged. Units: the box is 8 x 2.
// The second title makes the walls of rainbow coloured glass.
(function () {
  const LINES = ["NANO", "DEMO"].map((line) => [...line].map((c) => LETTERS[c]));
  const build = (p) => {
    const segments = [];
    LINES.forEach((line, row) => {
      const y0 = (0.5 - row) * p.LEADING;
      let x0 = -(line.reduce((w, g) => w + g[0] * p.STRETCH, 0) + p.GAP * (line.length - 1)) / 2;
      for (const [width, ...strokes] of line) {
        const place = ([x, y]) => [
          (x0 + x * p.STRETCH + p.SLANT * (y - 0.5)) * p.LETTER,
          (y - 0.5 + p.RISE * (x - width / 2) * p.STRETCH) * p.LETTER + y0,
        ];
        for (const s of strokes)
          for (let i = 1; i < s.length; i++) segments.push(...place(s[i - 1]), ...place(s[i]));
        x0 += width * p.STRETCH + p.GAP;
      }
    });
    return segments;
  };
  const count = LINES.flat().reduce((n, g) => n + g.slice(1).reduce((m, s) => m + s.length - 1, 0), 0);

  // The lights drift slowly and bounce off the edges of the box. A held light stays
  // with the pointer. It can be thrown, and then slows down to its drift speed; let go
  // at rest, it carries on in its old direction.
  const setup = (canvas) => {
    const X = 3.91, Y = 0.91;
    const lights = [
      { px: 3.8, py: 0.62, vx: -0.15, vy: -0.082 },
      { px: 3.8, py: 0, vx: -0.11, vy: 0.093 },
      { px: 3.8, py: -0.62, vx: -0.13, vy: 0.071 },
    ].map((l) => ({ ...l, driftX: Math.abs(l.vx), driftY: Math.abs(l.vy), size: 1 }));
    let trail = [], thrown = null;
    let pointer = null, held = null, dx = 0, dy = 0, last = 0;

    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width - 0.5) * 8, y: 1 - (2 * (e.clientY - r.top)) / r.height, reach: Math.max(0.16, (24 * 8) / r.width) };
    };
    const pick = (p) => {
      if (!p) return null;
      const [d, light] = lights.map((l) => [Math.hypot(l.px - p.x, l.py - p.y), l]).sort((a, b) => a[0] - b[0])[0];
      return d < p.reach ? light : null;
    };
    const clamp = (v, m) => Math.min(m, Math.max(-m, v));
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => {
      pointer = locate(e);
      held = pick(pointer);
      if (!held) return;
      trail = [];
      dx = held.px - pointer.x;
      dy = held.py - pointer.y;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", (e) => {
      pointer = locate(e);
      if (!held) return;
      held.px = clamp(pointer.x + dx, X);
      held.py = clamp(pointer.y + dy, Y);
      // Coalesced events keep the timing accurate when frames are slow.
      const events = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
      for (const c of events.length ? events : [e]) {
        const q = locate(c);
        trail.push({ x: q.x + dx, y: q.y + dy, t: c.timeStamp });
      }
      while (trail.length > 2 && e.timeStamp - trail[0].t > 100) trail.shift();
    });
    // The throw is the mean velocity over about the last 100 ms, if the pointer was still
    // moving. Slow devices send fewer events, so the time limit follows their spacing.
    canvas.addEventListener("pointerup", (e) => {
      if (!held) return;
      const a = trail[0], b = trail[trail.length - 1];
      let vx = 0, vy = 0;
      if (trail.length > 1 && b.t > a.t && e.timeStamp - b.t < Math.max(80, (1.5 * (b.t - a.t)) / (trail.length - 1))) {
        vx = (1000 * (b.x - a.x)) / (b.t - a.t);
        vy = (1000 * (b.y - a.y)) / (b.t - a.t);
      }
      thrown = { light: held, vx, vy };
      held = null;
    });
    canvas.addEventListener("pointercancel", () => { held = null; });
    canvas.addEventListener("pointerleave", () => { pointer = null; });

    return (t, p) => {
      const dt = Math.min(t - last, 0.1);   // no jump after the tab was hidden
      last = t;
      if (thrown) {
        const { light, vx, vy } = thrown, speed = Math.hypot(vx, vy);
        const scale = Math.min(1, p.MAX_THROW / Math.max(speed, 1e-6));
        const toss = speed > 0.3;
        light.vx = toss ? vx * scale || 1e-6 : Math.sign(light.vx) * light.driftX * p.SPEED;
        light.vy = toss ? vy * scale || 1e-6 : Math.sign(light.vy) * light.driftY * p.SPEED;
        thrown = null;
      }
      const settle = 1 - Math.exp(-dt / p.THROW_TIME);
      const target = held || pick(pointer);
      canvas.style.cursor = held ? "grabbing" : target ? "grab" : "";
      for (const l of lights) {
        if (l !== held) {
          l.vx += (Math.sign(l.vx) * l.driftX * p.SPEED - l.vx) * settle;
          l.vy += (Math.sign(l.vy) * l.driftY * p.SPEED - l.vy) * settle;
          l.px += l.vx * dt;
          l.py += l.vy * dt;
          if (Math.abs(l.px) >= X) { l.px = clamp(l.px, X); l.vx = -Math.sign(l.px) * Math.abs(l.vx); }
          if (Math.abs(l.py) >= Y) { l.py = clamp(l.py, Y); l.vy = -Math.sign(l.py) * Math.abs(l.vy); }
        }
        l.size += ((l === target ? 1.15 : 1) - l.size) * 0.2;
      }
      return {
        uSegments: [4, build(p)],
        uLights: [2, lights.flatMap((l) => [l.px, l.py])],
        uSizes: [1, lights.map((l) => l.size * p.DOT)],
      };
    };
  };

  const PARAMS = {
    WALL: ["Wall height", 0.09, 0.01, 0.4, 0.005],
    THICKNESS: ["Wall thickness", 0, 0, 0.1, 0.002],
    LIGHT: ["Light height", 3.4, 0.6, 10, 0.1],
    SOFT: ["Light softness", 0.07, 0.005, 0.5, 0.005],
    REACH: ["Light reach", 5, 1, 20, 0.25],
    EXPOSURE: ["Exposure", 2.8, 0.5, 8, 0.1],
    SPEED: ["Drift speed", 1, 0, 10, 0.1],
    MAX_THROW: ["Max throw speed", 5, 0.5, 20, 0.5],
    THROW_TIME: ["Throw slowdown (s)", 1.2, 0.1, 10, 0.1],
    DOT: ["Dot size", 1, 0.4, 2, 0.05],
    CAMERA: ["Camera height", 9, 2, 40, 0.5],
    LETTER: ["Letter size", 0.68, 0.3, 1, 0.01],
    LEADING: ["Line spacing", 0.92, 0.5, 1.3, 0.01],
    STRETCH: ["Letter width", 1.6, 0.6, 2.4, 0.02],
    GAP: ["Letter spacing", 1, 0.1, 2, 0.02],
    SLANT: ["Italic slant", 0.2, -0.6, 0.6, 0.02],
    RISE: ["Bar tilt", 0.14, -0.6, 0.6, 0.02],
  };

  const COMMON = `
const int COUNT = ${count};
uniform vec4 uSegments[COUNT];
uniform float uSizes[3];
uniform vec2 uLights[3];           // plan positions, drawn where they are

#define HALF (0.5 * THICKNESS)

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

// Area of a unit disc to one side of a chord, which gives a round light's falloff.
float disc(float x) { return smoothstep(-1.0, 1.0, x); }

vec3 display(vec3 e) {
  e = 1.0 - exp(-EXPOSURE * e);         // soft exposure curve
  e = 0.012 + 0.988 * e;
  return mix(12.92 * e, 1.055 * pow(e, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, e));
}

float cover(float d, float w) { return clamp(0.5 - d / w, 0.0, 1.0); }

// A flat coloured point inside a thin ring, on white. w is one pixel.
vec3 point(vec3 col, vec2 q, vec3 hue, float w) {
  float d = length(q);
  hue = mix(hue, vec3(1.0), 0.12);
  col = mix(col, vec3(1.0), cover(d - 0.078, w));
  col = mix(col, hue, cover(abs(d - 0.067) - max(0.0035, 0.5 * w), w));
  return mix(col, hue, cover(d - 0.046, w));
}

`;

  TITLES.walls = {
    label: "Lights",
    params: PARAMS,
    setup,
    frag: `${COMMON}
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

// Slopes of the two tangents from the origin to a wall end of radius HALF.
vec2 edges(vec2 q) {
  float s = min(HALF / max(length(q), 1e-6), 1.0), c = sqrt(1.0 - s * s);
  vec2 lo = vec2(q.x * c + q.y * s, q.y * c - q.x * s);
  vec2 hi = vec2(q.x * c - q.y * s, q.y * c + q.x * s);
  return vec2(lo.x > 1e-6 ? lo.y / lo.x : sign(lo.y) * 1e6,
              hi.x > 1e-6 ? hi.y / hi.x : sign(hi.y) * 1e6);
}

// Fraction of the light that is visible from the point p at height z.
float visible(vec2 p, float z, vec2 light, float dither) {
  float h = LIGHT - z, top = WALL - z;
  if (top <= 0.0) return 1.0;
  float D = max(length(light - p), 1e-4);
  vec2 d = (light - p) / D, n = vec2(-d.y, d.x);
  if (z == 0.0) p -= 1e-4 * d;     // floor points exactly on a wall line count as behind it
  float l = length(vec2(D, h));
  float reach = top * (D + SOFT) / (h - SOFT) + HALF;
  float spread = HALF + SOFT * min(reach / D, 1.0) + 1e-3;
  uint hidden = 0u;

  for (int i = 0; i < COUNT; i++) {
    vec2 a = uSegments[i].xy - p, b = uSegments[i].zw - p;
    a = vec2(dot(a, d), dot(a, n));
    b = vec2(dot(b, d), dot(b, n));
    if (a.x > b.x) { vec2 t = a; a = b; b = t; }
    if (b.x < 1e-5 || a.x > reach || min(a.y, b.y) > spread || max(a.y, b.y) < -spread) continue;
    if (a.x < 1e-5) a = mix(a, b, (1e-5 - a.x) / (b.x - a.x));

    // Project both ends of the wall onto the light.
    vec2 ea = edges(a), eb = edges(b);
    float lo = min(ea.x, eb.x) * D / SOFT, hi = max(ea.y, eb.y) * D / SOFT;
    if (hi <= -1.0 || lo >= 1.0) continue;

    // Where the central ray, or the nearest one to it, crosses the wall.
    float dy = b.y - a.y;
    vec2 cross_ = abs(dy) < 1e-6 ? vec2(0.0) : clamp((vec2(-HALF, HALF) - a.y) / dy, 0.0, 1.0);
    float x = mix(a.x, b.x, min(cross_.x, cross_.y));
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

// The same for walls with thickness: march through the plan view distance field.
vec3 traceThick(vec2 s, vec2 p, float dither) {
  vec2 r = s - p;
  float far = length(r), t = 0.0, d = nearest(p) - HALF;
  if (d < 0.0) return shade(p, WALL, vec3(0.0, 0.0, 1.0), dither);
  for (int i = 0; i < 16 && t < far; i++) {
    vec2 q = p + r * t / far;
    d = nearest(q) - HALF;
    if (d < 4e-4) {
      vec2 e = vec2(1e-3, 0.0);
      vec2 n = normalize(vec2(nearest(q + e) - nearest(q - e), nearest(q + e.yx) - nearest(q - e.yx)) + 1e-9);
      return shade(q + n * 1e-3, WALL * (1.0 - t / far), vec3(n, 0.0), dither);
    }
    t += d;
  }
  return shade(s, 0.0, vec3(0.0, 0.0, 1.0), dither);
}

// Trace one view ray, given by the point where it meets the floor. In plan view
// it is a short segment from p, at wall height, out to s.
vec3 trace(vec2 s, float dither) {
  vec2 p = s * (1.0 - WALL / CAMERA), r = s - p, along = vec2(0.0);
  if (THICKNESS > 0.0) return traceThick(s, p, dither);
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

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 2.0 / iResolution.y;
  vec2 s = (fragCoord - 0.5 * iResolution.xy) * px;
  float dither = fract(52.9829189 * fract(dot(floor(fragCoord), vec2(0.06711056, 0.00583715))));

  // Supersample only around the walls; shadow edges are already smooth.
  vec3 e;
  if (nearest(s * (1.0 - 0.5 * WALL / CAMERA)) - HALF < 0.5 * WALL / CAMERA * length(s) + 1.5 * px) {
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

  for (int k = 0; k < 3; k++)
    col = point(col, (s - uLights[k]) / uSizes[k], k == 1 ? vec3(0.0, 0.5, 0.16) : vec3(k == 0, 0, k == 2), px / uSizes[k]);
  fragColor = vec4(col, 1.0);
}`,
  };

  const tuned = (values) =>
    Object.fromEntries(Object.entries(PARAMS).filter(([k]) => k !== "THICKNESS").map(([k, [label, value, ...range]]) => [k, [label, values[k] ?? value, ...range]]));

  TITLES.glass = {
    label: "Glass",
    params: {
      TINT: ["Glass tint", 0.75, 0, 4, 0.05],
      FIRST: ["First hue", 0.97, 0, 1, 0.01],
      HUES: ["Hue range", 0.79, -1, 3, 0.01],
      RIM: ["Glass edge", 0.037, 0, 0.06, 0.001],
      ...tuned({ WALL: 0.225, SOFT: 0.12, EXPOSURE: 2.7, THROW_TIME: 1.8, DOT: 1.4, SLANT: 0.04, RISE: -0.16 }),
    },
    setup,
    frag: `
#define THICKNESS 0.0
${COMMON}
// Colour that the glass lets through, by position along the text.
vec3 rainbow(float x) {
  float h = FIRST + HUES * (x + 3.0) / 6.0;
  return smoothstep(0.1, 0.9, 0.5 + 0.5 * cos(6.2831853 * (h - vec3(0.0, 1.0, 2.0) / 3.0)));
}

// Optical density: it adds up over panes, and light falls off as exp(-density).
vec3 density(float x) { return -TINT * log(mix(vec3(0.03), vec3(0.97), rainbow(x))); }

// Share of one light that reaches the floor at p, for the light's own channel.
float through(vec2 p, vec2 light, vec3 channel) {
  float D = max(length(light - p), 1e-4);
  vec2 d = (light - p) / D, n = vec2(-d.y, d.x);
  float l = length(vec2(D, LIGHT)), total = 0.0;
  float reach = WALL * (D + SOFT) / max(LIGHT - SOFT, 0.05);

  for (int i = 0; i < COUNT; i++) {
    vec2 a = uSegments[i].xy - p, b = uSegments[i].zw - p;
    a = vec2(dot(a, d), dot(a, n));
    b = vec2(dot(b, d), dot(b, n));
    if (a.x > b.x) { vec2 t = a; a = b; b = t; }
    float spread = SOFT + 1e-3;
    if (b.x < 1e-5 || a.x > reach || min(a.y, b.y) > spread || max(a.y, b.y) < -spread) continue;
    if (a.x < 1e-5) a = mix(a, b, (1e-5 - a.x) / (b.x - a.x));

    // Part of the light seen through this pane, across and up.
    float s0 = a.y / a.x * D / SOFT, s1 = b.y / b.x * D / SOFT;
    float across = abs(disc(s1) - disc(s0));
    float dy = b.y - a.y, u = abs(dy) < 1e-6 ? 0.0 : clamp(-a.y / dy, 0.0, 1.0);
    float x = mix(a.x, b.x, u);
    float up = disc((WALL * D - x * LIGHT) * l / (SOFT * (x * D + WALL * LIGHT)));
    if (across * up > 0.0) total += across * up * dot(density(p.x + d.x * x), channel);
  }
  return exp(-total);
}

vec3 trace(vec2 s) {
  vec3 e;
  for (int k = 0; k < 3; k++) {
    float D = length(uLights[k] - s) / REACH;
    e[k] = through(s, uLights[k], vec3(k == 0, k == 1, k == 2)) / (1.0 + D * D);
  }
  // The floor is seen through any pane between it and the camera.
  vec2 p = s * (1.0 - WALL / CAMERA), r = s - p;
  vec3 total = vec3(0.0);
  for (int i = 0; i < COUNT; i++) {
    vec2 a = uSegments[i].xy - p, b = uSegments[i].zw - uSegments[i].xy;
    float det = r.x * b.y - r.y * b.x;
    if (abs(det) < 1e-9) continue;
    float hit = (a.x * b.y - a.y * b.x) / det, u = (a.x * r.y - a.y * r.x) / det;
    if (hit >= 0.0 && hit < 1.0 && u >= 0.0 && u < 1.0) total += density(p.x + r.x * hit);
  }
  return e * exp(-total);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 2.0 / iResolution.y;
  vec2 s = (fragCoord - 0.5 * iResolution.xy) * px;

  // Supersample only around the panes; shadow edges are already smooth.
  vec3 e = vec3(0.0);
  if (nearest(s * (1.0 - 0.5 * WALL / CAMERA)) < 0.5 * WALL / CAMERA * length(s) + 1.5 * px) {
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i & 1, i >> 1) * 0.5 - 0.25;
      e += trace(s + mat2(0.894, 0.447, -0.447, 0.894) * o * px) * 0.25;
    }
  } else {
    e = trace(s);
  }
  vec3 col = display(e);

  // The top edge of the glass, where the colour is deepest.
  vec2 top = s * (1.0 - WALL / CAMERA);
  col = mix(col, 0.82 * rainbow(top.x), step(1e-4, RIM) * cover(nearest(top) - 0.5 * RIM, px));

  for (int k = 0; k < 3; k++)
    col = point(col, (s - uLights[k]) / uSizes[k], k == 1 ? vec3(0.0, 0.5, 0.16) : vec3(k == 0, 0, k == 2), px / uSizes[k]);
  fragColor = vec4(col, 1.0);
}`,
  };
})();
