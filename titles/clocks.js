// A 52 x 13 wall of clocks. Each clock is a node on a letter outline: one hand
// points to the previous node, the other to the next, so the hands draw the text.
(function () {
  const COLS = 52, ROWS = 13, GAP = 4;

  // Closed outlines as "x,y" corners, y down. Edges are horizontal, vertical or 45 degrees.
  // The uprights are two clocks wide, the bars one.
  const GLYPHS = {
    N: [8, "0,0 2,0 5,3 5,0 7,0 7,5 5,5 2,2 2,5 0,5"],
    A: [8, "0,1 1,0 6,0 7,1 7,5 5,5 5,4 2,4 2,5 0,5", "2,1 5,1 5,3 2,3"],
    O: [8, "0,1 1,0 6,0 7,1 7,4 6,5 1,5 0,4", "2,1 5,1 5,4 2,4"],
    D: [8, "0,0 6,0 7,1 7,4 6,5 0,5", "2,1 5,1 5,4 2,4"],
    E: [8, "0,0 7,0 7,1 2,1 2,2 6,2 6,3 2,3 2,4 7,4 7,5 0,5"],
    M: [9, "0,0 2,0 4,2 6,0 8,0 8,5 6,5 6,2 4,4 2,2 2,5 0,5"],
  };

  // Clocks enclosed by a stroke follow it: "x,y,minute,hour", in 45 degree steps.
  const upright = (x) => [1, 2, 3, 4].map((y) => `${x},${y},0,4`).join(" ");
  const FILL = {
    N: `${upright(1)} ${upright(6)} 2,1,3,7 3,2,3,7 4,3,3,7 5,4,3,7`,
    A: `${upright(1)} ${upright(6)}`,
    O: `${upright(1)} ${upright(6)}`,
    D: `${upright(1)} ${upright(6)}`,
    E: upright(1),
    M: `${upright(1)} ${upright(7)} 2,1,3,7 3,2,3,7 4,3,1,7 5,2,1,5 6,1,1,5`,
  };

  // Target (minute angle, hour angle) of each clock in 45 degree steps, clockwise from 12.
  // Clocks outside the letters rest at 12 and 3, which forms a grid.
  const data = new Uint8Array(COLS * ROWS * 4);
  for (let i = 0; i < data.length; i += 4) data.set([0, 2, 0, 255], i);

  const heading = (a, b) =>
    (Math.round(Math.atan2(b[0] - a[0], a[1] - b[1]) / (Math.PI / 4)) + 8) % 8;

  ["NANO", "DEMO"].forEach((line, row) => {
    const y0 = row * 7;
    const total = [...line].reduce((w, ch) => w + GLYPHS[ch][0], 0) + GAP * (line.length - 1);
    let x0 = Math.floor((COLS - total) / 2);
    const set = (x, y, minute, hour) => data.set([minute, hour, 0, 255], ((y + y0) * COLS + x0 + x) * 4);

    for (const ch of line) {
      const [width, ...outlines] = GLYPHS[ch];
      for (const outline of outlines) {
        const corners = outline.split(" ").map((p) => p.split(",").map(Number));
        const nodes = [];
        corners.forEach(([x, y], i) => {
          const [u, v] = corners[(i + 1) % corners.length];
          const n = Math.max(Math.abs(u - x), Math.abs(v - y));
          for (let k = 0; k < n; k++) nodes.push([x + ((u - x) * k) / n, y + ((v - y) * k) / n]);
        });
        nodes.forEach((p, i) => {
          const next = nodes[(i + 1) % nodes.length], prev = nodes[(i + nodes.length - 1) % nodes.length];
          set(p[0], p[1], heading(p, next), heading(p, prev));
        });
      }
      for (const f of FILL[ch].split(" ")) set(...f.split(",").map(Number));
      x0 += width + GAP;
    }
  });

  // Hands follow a schedule on which each makes a whole number of clockwise turns per
  // cycle, so all of them meet at their targets. The wall can also be stroked like fur: hands
  // near the pointer are combed along its path, and a press without a drag parts them. Each
  // clock keeps a comb vector, whose length from 0 to 1 is how far its hands leave the
  // schedule for the vector's direction. It dies away steadily with time constant SETTLE.
  const setup = (canvas) => {
    const TAU = 2 * Math.PI;
    const angles = new Float32Array(COLS * ROWS * 4);
    const clocks = [];
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < COLS * ROWS; i++)
      clocks.push({ x: (i % COLS) + 0.5, y: Math.floor(i / COLS) + 0.5, a: random(), b: random(), combX: 0, combY: 0, leanX: 0, leanY: 0 });

    // Pointer positions in clocks since the last frame; the first is where that frame ended.
    let trail = [], pressed = false, start = null;
    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      const cell = Math.min(r.width / (COLS + 0.3), r.height / (ROWS + 0.3));
      return { x: (e.clientX - r.left - r.width / 2) / cell + COLS / 2, y: (e.clientY - r.top - r.height / 2) / cell + ROWS / 2 };
    };
    const press = (on) => { pressed = on; canvas.style.cursor = on ? "grabbing" : "grab"; };
    press(false);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => { start = locate(e); trail = [start]; press(true); canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
    canvas.addEventListener("pointermove", (e) => {
      if (!pressed) return;
      const at = locate(e);
      // Until the pointer has clearly moved, this is a press and has no direction.
      if (start && Math.hypot(at.x - start.x, at.y - start.y) < 0.4) return;
      start = null;
      trail.push(at);
    });
    canvas.addEventListener("pointerup", () => press(false));
    canvas.addEventListener("pointercancel", () => press(false));

    // The cycle starts mid-spin so that the text forms soon after loading.
    let cycle = 0.7, last = 0, drawn = null;

    return (t, p) => {
      cycle = (cycle + (t - last) / (p.SPIN + p.DWELL)) % 1;
      last = t;
      const hold = p.DWELL / (p.SPIN + p.DWELL);
      const u = Math.min(1, Math.max(0, (cycle - hold) / (1 - hold)));
      const phase = u * u * (3 - 2 * u);

      // Strokes and relaxation run in real time, so they also work while paused.
      const real = performance.now(), dt = drawn === null ? 1 : (real - drawn) / 1000;
      // A hand that points straight at the pointer swings round instead of flipping over.
      // The limit, in radians, is well above the speed of the schedule.
      const limit = 3 * TAU * dt;
      drawn = real;

      const ease = 1 - Math.exp(-dt / p.LAG), relax = Math.exp(-dt / p.SETTLE);
      const most = p.STROKE / (1 + p.STROKE);

      // Short steps along the pointer's path. Combing depends on the distance stroked, so a
      // quick flick works as well as a slow drag.
      const strokes = [];
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i], length = Math.hypot(b.x - a.x, b.y - a.y);
        const n = Math.ceil(length / (0.4 * p.STROKE_RADIUS));
        for (let k = 0; k < n; k++)
          strokes.push({
            x: a.x + ((b.x - a.x) * (k + 0.5)) / n, y: a.y + ((b.y - a.y) * (k + 0.5)) / n,
            toX: (most * (b.x - a.x)) / length, toY: (-most * (b.y - a.y)) / length, grip: length / n / p.GRIP,
          });
      }
      trail = trail.slice(-1);
      // A hand combed to exactly the opposite of its place in the text would wait and then flip
      // back. While the text rests, such hands are combed slightly less far, so they swing back.
      const widest = Math.PI - 0.45 * Math.max(0, 1 - 20 * Math.min(u, 1 - u));
      const parting = pressed && start;

      clocks.forEach((clock, i) => {
        clock.combX *= relax;
        clock.combY *= relax;
        for (const s of strokes) {
          const near = Math.exp(-((clock.x - s.x) ** 2 + (clock.y - s.y) ** 2) / p.STROKE_RADIUS ** 2);
          const take = 1 - Math.exp(-near * s.grip);
          clock.combX += (s.toX - clock.combX) * take;
          clock.combY += (s.toY - clock.combY) * take;
        }
        if (parting) {
          const dx = clock.x - start.x, dy = clock.y - start.y, d = Math.max(Math.hypot(dx, dy), 1e-3);
          const near = Math.exp(-((d / p.STROKE_RADIUS) ** 2)), take = 1 - Math.exp((-near * dt) / 0.1);
          clock.combX += ((most * near * dx) / d - clock.combX) * take;
          clock.combY += ((-most * near * dy) / d - clock.combY) * take;
        }
        clock.leanX += (clock.combX - clock.leanX) * ease;
        clock.leanY += (clock.combY - clock.leanY) * ease;
        const lean = Math.hypot(clock.leanX, clock.leanY), toward = Math.atan2(clock.leanX, clock.leanY);

        const hourTurns = 1 + Math.floor(p.HOUR_TURNS * clock.a);
        const minuteTurns = hourTurns + 1 + Math.floor(p.EXTRA_TURNS * clock.b);
        for (const [k, turns] of [[0, minuteTurns], [1, hourTurns]]) {
          const scheduled = (data[i * 4 + k] * TAU) / 8 + TAU * turns * phase;
          let away = toward - scheduled;
          away -= TAU * Math.round((away + 0.1) / TAU);
          away = Math.min(widest, Math.max(-widest, away));
          const angle = scheduled + Math.atan2(lean * Math.sin(away), 1 - lean + lean * Math.cos(away));
          let turn = angle - angles[i * 4 + k];
          turn -= TAU * Math.round(turn / TAU);
          angles[i * 4 + k] = Math.abs(turn) <= limit ? angle : angles[i * 4 + k] + Math.sign(turn) * limit;
        }
      });
      return { iChannel0: angles };
    };
  };

  TITLES.clocks = {
    label: "Clocks",
    params: {
      SPIN: ["Spin time (s)", 14, 2, 60, 0.5],
      DWELL: ["Dwell on text (s)", 4, 0, 20, 0.25],
      HOUR_TURNS: ["Max hour turns", 5, 1, 12, 1],
      EXTRA_TURNS: ["Extra minute turns", 3, 1, 12, 1],
      MINUTE: ["Minute hand length", 0.63, 0.2, 1, 0.01],
      HOUR: ["Hour hand length", 0.59, 0.1, 1, 0.01],
      MINUTE_WIDTH: ["Minute hand width", 0.06, 0.01, 0.2, 0.005],
      HOUR_WIDTH: ["Hour hand width", 0.085, 0.01, 0.2, 0.005],
      STROKE: ["Stroke strength", 15, 0, 40, 0.5],
      STROKE_RADIUS: ["Stroke radius", 3.5, 0.5, 30, 0.5],
      GRIP: ["Stroke distance to comb", 1, 0.2, 20, 0.1],
      LAG: ["Hand lag (s)", 0.2, 0.02, 1, 0.01],
      SETTLE: ["Relax time (s)", 5, 0.1, 30, 0.1],
      SATURATION: ["Colour saturation", 0.9, 0, 1, 0.01],
      LIGHTNESS: ["Colour lightness", 0.6, 0, 1, 0.01],
      FACE: ["Clock face darkness", 0.16, 0, 1, 0.01],
    },
    setup,
    channel0: { width: COLS, height: ROWS, data: new Float32Array(COLS * ROWS * 4) },
    still: 6,
    frag: `
const vec2 GRID = vec2(${COLS}.0, ${ROWS}.0);

// A minute hand and the hour hand it meets halfway together span one cell, so
// the letters read as unbroken lines against the broken grid of resting clocks.
float hand(vec2 p, float angle, float len, float r) {
  vec2 d = vec2(sin(angle), cos(angle));
  return length(p - d * clamp(dot(p, d), 0.0, len)) - r;
}

vec3 oklch(float l, float c, float h) {
  float a = c * cos(h), b = c * sin(h);
  vec3 m = vec3(l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.2914855480 * b);
  m = m * m * m;
  return vec3(dot(m, vec3(4.0767416621, -3.3077115913, 0.2309699292)), dot(m, vec3(-1.2684380046, 2.6097574011, -0.3413193965)), dot(m, vec3(-0.0041960863, -0.7034186147, 1.7076147010)));
}

// Colour of a hand by its direction, round the hue circle: left red, up yellow-green, right
// blue, down magenta. Saturation is relative to the most vivid colour a screen can show at
// that hue and lightness.
vec3 tint(float angle) {
  float turn = fract(angle / 6.2831853 + 0.25);         // 0 left, 0.25 up, 0.5 right, 0.75 down
  float h = radians(turn < 0.5 ? mix(29.0, 264.0, 2.0 * turn) : mix(264.0, 389.0, 2.0 * turn - 1.0));
  float low = 0.0, high = 0.4;
  for (int i = 0; i < 9; i++) {
    float c = 0.5 * (low + high);
    vec3 rgb = oklch(LIGHTNESS, c, h);
    if (all(greaterThanEqual(rgb, vec3(-1e-4))) && all(lessThanEqual(rgb, vec3(1.0001)))) low = c; else high = c;
  }
  vec3 rgb = clamp(oklch(LIGHTNESS, SATURATION * low, h), 0.0, 1.0);
  return mix(12.92 * rgb, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // The small border leaves room for minute hands that overhang the edge clocks.
  float cell = min(iResolution.x / (GRID.x + 0.3), iResolution.y / (GRID.y + 0.3));
  vec2 g = (fragCoord - 0.5 * iResolution.xy) / cell + 0.5 * GRID;
  float px = 1.0 / cell;

  float face = 1e3, hands = 1e3, nearest = 0.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 id = floor(g) + vec2(i, j);
    if (any(lessThan(id, vec2(0.0))) || any(greaterThanEqual(id, GRID))) continue;
    vec2 p = g - id - 0.5;
    // Hand angles in radians, clockwise from 12.
    vec2 angle = texelFetch(iChannel0, ivec2(id.x, GRID.y - 1.0 - id.y), 0).xy;

    face = min(face, abs(length(p) - 0.46) - 0.5 * px);
    float minute = hand(p, angle.x, MINUTE, max(MINUTE_WIDTH, 0.6 * px));
    float hour = hand(p, angle.y, HOUR, max(HOUR_WIDTH, 0.7 * px));
    if (minute < hands) { hands = minute; nearest = angle.x; }
    if (hour < hands) { hands = hour; nearest = angle.y; }
  }

  vec3 col = vec3(1.0);
  col = mix(col, vec3(1.0 - FACE), clamp(0.5 - face / px, 0.0, 1.0));
  if (hands < px) col = mix(col, tint(nearest), clamp(0.5 - hands / px, 0.0, 1.0));
  fragColor = vec4(col, 1.0);
}`,
  };
})();
