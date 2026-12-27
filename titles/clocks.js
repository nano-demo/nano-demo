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
  // cycle, so all of them meet at their targets. A pressed pointer inverts the wall
  // around it. While the wall spins it is a magnet: hands near it are pulled to their
  // targets and held there, and those further out only lag or slip. While the wall shows
  // the text, it spins the hands near it instead. Released hands run clockwise to rejoin.
  const setup = (canvas) => {
    const TAU = 2 * Math.PI, n = COLS * ROWS;
    const angles = new Float32Array(n * 4);
    const hands = [];
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const a = random(), b = random();
      for (const k of [0, 1])
        hands.push({ out: i * 4 + k, x: (i % COLS) + 0.5, y: Math.floor(i / COLS) + 0.5, k, a, b, target: (data[i * 4 + k] * TAU) / 8, angle: 0, free: true });
    }

    let magnet = { x: 0, y: 0 }, pressed = false, power = 0;
    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      const cell = Math.min(r.width / (COLS + 0.3), r.height / (ROWS + 0.3));
      magnet = { x: (e.clientX - r.left - r.width / 2) / cell + COLS / 2, y: (e.clientY - r.top - r.height / 2) / cell + ROWS / 2 };
    };
    const press = (on) => { pressed = on; canvas.style.cursor = on ? "grabbing" : "grab"; };
    press(false);
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => { locate(e); press(true); canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
    canvas.addEventListener("pointermove", (e) => { if (pressed) locate(e); });
    canvas.addEventListener("pointerup", () => press(false));
    canvas.addEventListener("pointercancel", () => press(false));

    // The cycle starts mid-spin so that the text forms soon after loading.
    let cycle = 0.7, last = 0, before = null;
    const wrap = (a, low) => a - TAU * Math.floor((a - low) / TAU);   // into [low, low + TAU)

    return (t, p) => {
      const elapsed = t - last;
      last = t;
      cycle = (cycle + elapsed / (p.SPIN + p.DWELL)) % 1;
      const hold = p.DWELL / (p.SPIN + p.DWELL);
      const u = Math.min(1, Math.max(0, (cycle - hold) / (1 - hold)));
      const phase = u * u * (3 - 2 * u);
      const advance = before === null ? 0 : wrap((phase - before) * TAU, 0) / TAU;
      before = phase;

      const dt = Math.min(elapsed, 0.1), steps = Math.max(1, Math.ceil(dt / 0.02)), h = dt / steps;
      power += ((pressed ? 1 : 0) - power) * (1 - Math.exp(-dt / 0.08));

      // How far the wall currently is from showing the text, 0 to 1.
      const e = Math.min(1, Math.max(0, (Math.min(phase, 1 - phase) - 0.004) / 0.026));
      const spinning = e * e * (3 - 2 * e);

      for (const hand of hands) {
        const hourTurns = 1 + Math.floor(p.HOUR_TURNS * hand.a);
        const turns = hand.k ? hourTurns : hourTurns + 1 + Math.floor(p.EXTRA_TURNS * hand.b);
        const scheduled = hand.target + TAU * turns * phase;
        const d2 = ((hand.x - magnet.x) ** 2 + (hand.y - magnet.y) ** 2) / p.MAGNET_RADIUS ** 2;
        const reach = power * Math.exp(-d2);
        const pull = reach * spinning;
        // The threshold keeps hands beyond the magnet radius perfectly still.
        const spin = Math.max(0, reach - 0.3) / 0.7 * (1 - spinning) * p.SCRAMBLE * TAU * turns * 1.5 / p.SPIN;
        if (pull > 1e-3 || spin > 0) hand.free = false;
        else if (!hand.free) {
          // Rejoin only from behind, so that the last step is clockwise too.
          const gap = wrap(scheduled - hand.angle, -Math.PI / 2);
          hand.free = gap > -1e-3 && gap < TAU * turns * advance + 1e-3;
        }
        if (hand.free) {
          hand.angle = scheduled;
        } else {
          for (let i = 0; i < steps; i++) {
            // Behind schedule: catch up. Up to a quarter turn ahead: wait for it, unless
            // the schedule is at rest, when the only way back is on round the clock.
            const behind = wrap(scheduled - hand.angle, advance > 0 ? -Math.PI / 2 : -1e-3);
            const drive = behind > 0 && dt > 0
              ? Math.min(behind / h, (TAU * turns * advance) / dt + Math.max(p.RETURN * behind, 1)) : 0;
            const off = wrap(hand.target - hand.angle, -Math.PI);
            hand.angle += h * ((1 - pull) * (spin > 0 ? 0 : drive) + spin + pull * p.MAGNET_PULL * Math.max(-1, Math.min(1, off)));
          }
        }
        angles[hand.out] = hand.angle = wrap(hand.angle, 0);
      }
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
      MINUTE: ["Minute hand length", 0.58, 0.2, 1, 0.01],
      HOUR: ["Hour hand length", 0.42, 0.1, 1, 0.01],
      MINUTE_WIDTH: ["Minute hand width", 0.05, 0.01, 0.2, 0.005],
      HOUR_WIDTH: ["Hour hand width", 0.07, 0.01, 0.2, 0.005],
      MAGNET_RADIUS: ["Magnet radius", 8, 1, 30, 0.5],
      MAGNET_PULL: ["Magnet strength", 12, 1, 40, 0.5],
      SCRAMBLE: ["Scramble speed", 1, 0.1, 5, 0.1],
      RETURN: ["Return speed", 2, 0.2, 10, 0.1],
      FACE: ["Clock face darkness", 0.12, 0, 1, 0.01],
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

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // The small border leaves room for minute hands that overhang the edge clocks.
  float cell = min(iResolution.x / (GRID.x + 0.3), iResolution.y / (GRID.y + 0.3));
  vec2 g = (fragCoord - 0.5 * iResolution.xy) / cell + 0.5 * GRID;
  float px = 1.0 / cell;

  float face = 1e3, hands = 1e3;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 id = floor(g) + vec2(i, j);
    if (any(lessThan(id, vec2(0.0))) || any(greaterThanEqual(id, GRID))) continue;
    vec2 p = g - id - 0.5;
    // Hand angles in radians, clockwise from 12.
    vec2 angle = texelFetch(iChannel0, ivec2(id.x, GRID.y - 1.0 - id.y), 0).xy;

    face = min(face, abs(length(p) - 0.46) - 0.5 * px);
    hands = min(hands, hand(p, angle.x, MINUTE, max(MINUTE_WIDTH, 0.6 * px)));
    hands = min(hands, hand(p, angle.y, HOUR, max(HOUR_WIDTH, 0.7 * px)));
  }

  vec3 col = vec3(1.0);
  col = mix(col, vec3(1.0 - FACE), clamp(0.5 - face / px, 0.0, 1.0));
  col = mix(col, vec3(0.0), clamp(0.5 - hands / px, 0.0, 1.0));
  fragColor = vec4(col, 1.0);
}`,
  };
})();
