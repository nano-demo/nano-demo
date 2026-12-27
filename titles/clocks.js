// A 64 x 8 wall of clocks. Each clock is a node on a letter outline: one hand
// points to the previous node, the other to the next, so the hands draw the text.
(function () {
  const COLS = 64, ROWS = 8, GAP = 2, MARGIN_X = 3, MARGIN_Y = 1;

  // Closed outlines as "x,y" corners, y down. Edges are horizontal, vertical or 45 degrees.
  const GLYPHS = {
    N: [6, "0,0 1,0 4,3 4,0 5,0 5,5 4,5 1,2 1,5 0,5"],
    A: [5, "0,1 1,0 3,0 4,1 4,5 3,5 3,4 1,4 1,5 0,5", "1,1 3,1 3,3 1,3"],
    O: [5, "0,1 1,0 3,0 4,1 4,4 3,5 1,5 0,4", "1,1 3,1 3,4 1,4"],
    D: [5, "0,0 3,0 4,1 4,4 3,5 0,5", "1,1 3,1 3,4 1,4"],
    E: [5, "0,0 4,0 4,1 1,1 1,2 3,2 3,3 1,3 1,4 4,4 4,5 0,5"],
    M: [7, "0,0 1,0 3,2 5,0 6,0 6,5 5,5 5,2 3,4 1,2 1,5 0,5"],
  };

  // Clocks enclosed by a diagonal stroke, as "x,y,minute,hour": they follow the stroke.
  const FILL = {
    N: "1,1,3,7 2,2,3,7 3,3,3,7 4,4,3,7",
    M: "1,1,3,7 2,2,3,7 3,3,1,7 4,2,1,5 5,1,1,5",
  };

  // Texel = (minute angle, hour angle) in 45 degree steps, clockwise from 12.
  // Clocks outside the letters rest at 12 and 3, which forms a grid.
  const data = new Uint8Array(COLS * ROWS * 4);
  for (let i = 0; i < data.length; i += 4) data.set([0, 2, 0, 255], i);

  const heading = (a, b) =>
    (Math.round(Math.atan2(b[0] - a[0], a[1] - b[1]) / (Math.PI / 4)) + 8) % 8;

  let x0 = MARGIN_X;
  for (const ch of "NANODEMO") {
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
        const next = nodes[(i + 1) % nodes.length];
        const prev = nodes[(i + nodes.length - 1) % nodes.length];
        data.set([heading(p, next), heading(p, prev), 0, 255], ((p[1] + MARGIN_Y) * COLS + x0 + p[0]) * 4);
      });
    }
    for (const f of FILL[ch] ? FILL[ch].split(" ") : []) {
      const [x, y, minute, hour] = f.split(",").map(Number);
      data.set([minute, hour, 0, 255], ((y + MARGIN_Y) * COLS + x0 + x) * 4);
    }
    x0 += width + GAP;
  }

  TITLES.clocks = {
    label: "Clocks",
    params: {
      SPIN: ["Spin time (s)", 14, 2, 60, 0.5],
      DWELL: ["Dwell on text (s)", 4, 0, 20, 0.25],
      HOUR_TURNS: ["Max hour turns", 5, 1, 12, 1],
      EXTRA_TURNS: ["Extra minute turns", 3, 1, 12, 1],
      MINUTE: ["Minute hand length", 0.58, 0.2, 1, 0.01],
      HOUR: ["Hour hand length", 0.42, 0.1, 1, 0.01],
      MINUTE_WIDTH: ["Minute hand width", 0.05, 0.01, 0.2, 0.005],
      HOUR_WIDTH: ["Hour hand width", 0.07, 0.01, 0.2, 0.005],
      FACE: ["Clock face darkness", 0.12, 0, 1, 0.01],
    },
    // Position in the cycle. It starts mid-spin so that the text forms soon after loading.
    setup: () => {
      let cycle = 0.7, last = 0;
      return (t, p) => {
        cycle = (cycle + (t - last) / (p.SPIN + p.DWELL)) % 1;
        last = t;
        return { uCycle: [1, [cycle]] };
      };
    },
    channel0: { width: COLS, height: ROWS, data },
    still: 6,
    frag: `
const vec2 GRID = vec2(${COLS}.0, ${ROWS}.0);
uniform float uCycle;
const float TAU = 6.2831853;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// A minute hand and the hour hand it meets halfway together span one cell, so
// the letters read as unbroken lines against the broken grid of resting clocks.
float hand(vec2 p, float angle, float len, float r) {
  vec2 d = vec2(sin(angle), cos(angle));
  return length(p - d * clamp(dot(p, d), 0.0, len)) - r;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // The small border leaves room for minute hands that overhang the edge clocks.
  float cell = min(iResolution.x / (GRID.x + 0.3), iResolution.y / (GRID.y + 0.3));
  vec2 g = (fragCoord - 0.5 * iResolution.xy) / cell + 0.5 * GRID;
  float px = 1.0 / cell;

  float phase = smoothstep(DWELL / (SPIN + DWELL), 1.0, uCycle);

  float face = 1e3, hands = 1e3;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 id = floor(g) + vec2(i, j);
    if (any(lessThan(id, vec2(0.0))) || any(greaterThanEqual(id, GRID))) continue;
    vec2 p = g - id - 0.5;
    vec2 rest = texelFetch(iChannel0, ivec2(id.x, GRID.y - 1.0 - id.y), 0).xy * 255.0 / 8.0;

    // Whole turns per cycle bring every hand back on target at the same moment.
    // They are positive, hence clockwise, and the minute hand is always faster.
    float hourTurns = 1.0 + floor(HOUR_TURNS * hash(id));
    float minuteTurns = hourTurns + 1.0 + floor(EXTRA_TURNS * hash(id + 71.7));

    face = min(face, abs(length(p) - 0.46) - 0.5 * px);
    hands = min(hands, hand(p, TAU * (rest.x + phase * minuteTurns), MINUTE, max(MINUTE_WIDTH, 0.6 * px)));
    hands = min(hands, hand(p, TAU * (rest.y + phase * hourTurns), HOUR, max(HOUR_WIDTH, 0.7 * px)));
  }

  vec3 col = vec3(1.0);
  col = mix(col, vec3(1.0 - FACE), clamp(0.5 - face / px, 0.0, 1.0));
  col = mix(col, vec3(0.0), clamp(0.5 - hands / px, 0.0, 1.0));
  fragColor = vec4(col, 1.0);
}`,
  };
})();
