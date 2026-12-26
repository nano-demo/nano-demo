// A 60 x 6 wall of clocks. Each clock is a node on a letter outline: one hand
// points to the previous node, the other to the next, so the hands draw the text.
(function () {
  const COLS = 60, ROWS = 6, GAP = 2, MARGIN = 1;

  // Closed outlines as "x,y" corners, y down. Edges are horizontal, vertical or 45 degrees.
  const GLYPHS = {
    N: [6, "0,0 1,0 4,3 4,0 5,0 5,5 4,5 1,2 1,5 0,5"],
    A: [5, "0,1 1,0 3,0 4,1 4,5 3,5 3,4 1,4 1,5 0,5", "1,1 3,1 3,3 1,3"],
    O: [5, "0,1 1,0 3,0 4,1 4,4 3,5 1,5 0,4", "1,1 3,1 3,4 1,4"],
    D: [5, "0,0 3,0 4,1 4,4 3,5 0,5", "1,1 3,1 3,4 1,4"],
    E: [5, "0,0 4,0 4,1 1,1 1,2 3,2 3,3 1,3 1,4 4,4 4,5 0,5"],
    M: [7, "0,0 1,0 3,2 5,0 6,0 6,5 5,5 5,2 3,4 1,2 1,5 0,5"],
  };

  // Texel = (minute angle, hour angle, in a letter?), angles in 45 degree steps, clockwise from 12.
  // Clocks outside the letters rest with both hands folded towards 7:30.
  const data = new Uint8Array(COLS * ROWS * 4);
  for (let i = 0; i < data.length; i += 4) data.set([5, 5, 0, 255], i);

  const heading = (a, b) =>
    (Math.round(Math.atan2(b[0] - a[0], a[1] - b[1]) / (Math.PI / 4)) + 8) % 8;

  let x0 = MARGIN;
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
        data.set([heading(p, next), heading(p, prev), 1, 255], (p[1] * COLS + x0 + p[0]) * 4);
      });
    }
    x0 += width + GAP;
  }

  TITLES.clocks = {
    channel0: { width: COLS, height: ROWS, data },
    still: 6,
    frag: `
const vec2 GRID = vec2(${COLS}.0, ${ROWS}.0);
const float PERIOD = 14.0;  // seconds per cycle
const float HOLD = 0.25;    // fraction of the cycle spent showing the text
const float TAU = 6.2831853;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Whole turns per cycle, in either direction. Integers guarantee that every
// hand is back on target at the end of the cycle, whatever its speed.
float turns(vec2 id) {
  float n = 1.0 + floor(4.0 * hash(id));
  return hash(id + 71.7) < 0.5 ? -n : n;
}

float hand(vec2 p, float angle, float len, float r) {
  vec2 d = vec2(sin(angle), cos(angle));
  return length(p - d * clamp(dot(p, d), 0.0, len)) - r;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float cell = min(iResolution.x / GRID.x, iResolution.y / GRID.y);
  vec2 g = (fragCoord - 0.5 * iResolution.xy) / cell + 0.5 * GRID;
  vec2 id = floor(g);
  vec2 p = g - id - 0.5;
  vec3 col = vec3(1.0);

  if (all(greaterThanEqual(id, vec2(0.0))) && all(lessThan(id, GRID))) {
    vec4 clock = texelFetch(iChannel0, ivec2(id.x, GRID.y - 1.0 - id.y), 0) * 255.0;

    // Begin mid-spin so that the text first forms a few seconds after loading.
    float u = fract(iTime / PERIOD + 0.65);
    float phase = smoothstep(HOLD, 1.0, u);
    float minute = TAU * (clock.x / 8.0 + phase * turns(id));
    float hour = TAU * (clock.y / 8.0 + phase * turns(id + 137.0));

    float px = 1.0 / cell;
    float face = abs(length(p) - 0.46) - 0.5 * px;
    float hands = min(hand(p, minute, 0.46, max(0.045, 0.6 * px)),
                      hand(p, hour, 0.38, max(0.065, 0.7 * px)));
    col = mix(col, vec3(0.86), clamp(0.5 - face / px, 0.0, 1.0));
    // Clocks outside the letters fade back while the text is formed.
    float formed = 1.0 - smoothstep(0.0, 0.12, min(phase, 1.0 - phase));
    vec3 ink = vec3(0.72 * formed * (1.0 - clock.z));
    col = mix(col, ink, clamp(0.5 - hands / px, 0.0, 1.0));
  }
  fragColor = vec4(col, 1.0);
}`,
  };
})();
