// A slot machine with four drums and a lever. The window shows two rows, so each drum
// carries one stacked pair of letters, and the four pairs together spell NANO / DEMO.
// Units: the box is 8 x 2, with y up.
(function () {
  const FACES = 12;
  const PAIRS = ["ND", "AE", "NM", "OO"];
  const NAMES = Object.keys(LETTERS);

  // Letter strokes, centred, with height 1 and their own width.
  const strokes = [], ranges = [];
  for (const name of NAMES) {
    const [width, ...lines] = LETTERS[name];
    ranges.push(strokes.length / 4);
    for (const line of lines)
      for (let i = 1; i < line.length; i++)
        for (const [x, y] of [line[i - 1], line[i]]) strokes.push(x - width / 2, y - 0.5);
  }
  ranges.push(strokes.length / 4);

  // Each drum has its pair on faces 0 and 1, and a fixed mix of letters elsewhere that
  // does not repeat the pair.
  const FILLER = ["EOMADNAMEO", "DNOMEDANOM", "OEDAMONEDA", "MNADENMAED"];
  const drums = PAIRS.map((pair, i) => [...(pair + FILLER[i])].map((c) => NAMES.indexOf(c)));

  const PIVOT = [3.42, -0.2], ARM = 0.82, BALL = 0.15;
  const DOWN = 2.0;            // lever angle at the end of a pull, from upright
  const TRIGGER = 1.5;         // angle at which a pull starts the drums

  const setup = (canvas) => {
    const mod = (a, n) => ((a % n) + n) % n;
    const isWin = (stops) => stops.every((s) => s === 0);
    const randomStops = () => {
      let stops;
      do stops = PAIRS.map(() => Math.floor(Math.random() * FACES)); while (isWin(stops));
      return stops;
    };

    // A drum at position p shows face p in the upper row and face p + 1 in the lower one.
    const reels = randomStops().map((s) => ({ from: s, to: s, start: -1e9, time: 1, pos: s, speed: 0 }));
    let now = 0, win = false, settled = -1e9, spinning = false, fade = 0;
    let angle = 0, velocity = 0, held = false, fired = false, offset = 0, tap = null, auto = -1;
    let nextTwitch = 2, latest = null;

    // Share of the distance covered after a share u of the time: speed up, run, slow down
    // to END of full speed. The rest of the speed goes into the bounce when a drum stops.
    const UP = 0.12, RUN = 0.62, END = 0.22;
    const area = (u) => {
      if (u < UP) return (u * u) / (2 * UP);
      if (u < RUN) return u - UP / 2;
      const x = u - RUN;
      return RUN - UP / 2 + x - ((1 - END) * x * x) / (2 * (1 - RUN));
    };
    const AREA = area(1);

    const spin = () => {
      if (spinning) return;
      const p = latest;
      const stops = Math.random() < p.WIN_CHANCE ? PAIRS.map(() => 0) : randomStops();
      win = isWin(stops);
      spinning = true;
      settled = 0;
      reels.forEach((r, i) => {
        r.from = mod(r.to, FACES);
        r.start = now + 0.04 * i;
        r.time = p.SPIN_TIME + i * p.STAGGER;
        // Positions fall, so that the drums roll downwards.
        const distance = Math.round(p.SPIN_SPEED * r.time * AREA);
        r.to = r.from - distance - mod(r.from - distance - stops[i], FACES);
        settled = Math.max(settled, r.start + r.time + 0.35);
      });
    };

    const place = (r) => {
      const u = (now - r.start) / r.time, distance = r.to - r.from;
      if (u <= 0) { r.pos = r.from; return; }
      if (u < 1) { r.pos = r.from + (distance * area(u)) / AREA; return; }
      const s = now - r.start - r.time, speed = (distance * END) / (AREA * r.time);
      r.pos = r.to + (speed / 24) * Math.exp(-9 * s) * Math.sin(24 * s);
    };

    // The lever is grabbed by its ball or arm; a click pulls it automatically.
    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width - 0.5) * 8, y: 1 - (2 * (e.clientY - r.top)) / r.height };
    };
    const ballY = () => PIVOT[1] + ARM * Math.cos(angle);
    const onLever = (q) => q.x > 3.0 && q.y < Math.max(ballY(), PIVOT[1]) + 0.35 && q.y > Math.min(ballY(), PIVOT[1]) - 0.35;
    const angleAt = (y) => Math.acos(Math.min(1, Math.max(Math.cos(DOWN), (y - PIVOT[1]) / ARM)));
    canvas.style.touchAction = "pan-y";
    canvas.addEventListener("pointerdown", (e) => {
      const q = locate(e);
      if (!onLever(q)) return;
      held = true;
      fired = false;
      auto = -1;
      offset = ballY() - q.y;
      tap = { y: q.y, moved: false };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", (e) => {
      const q = locate(e);
      if (!held) { canvas.style.cursor = onLever(q) ? "grab" : ""; return; }
      if (Math.abs(q.y - tap.y) > 0.06) tap.moved = true;
      if (!tap.moved) return;
      angle = angleAt(q.y + offset);
      velocity = 0;
      if (angle > TRIGGER && !fired) { fired = true; spin(); }
    });
    const release = () => {
      if (!held) return;
      held = false;
      canvas.style.cursor = "";
      if (!tap.moved) auto = 0;
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", () => { held = false; });
    // Without this a touch on the lever would scroll the page instead of pulling it.
    canvas.addEventListener("touchstart", (e) => { if (onLever(locate(e.touches[0]))) e.preventDefault(); }, { passive: false });
    canvas.tabIndex = 0;
    canvas.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (auto < 0 && !held) auto = 0;
    });

    const moveLever = (dt, p) => {
      if (held) return;
      if (auto >= 0) {                       // the automatic pull after a click
        auto += dt;
        const u = Math.min(1, auto / 0.28);
        angle = Math.max(angle, DOWN * u * u * (3 - 2 * u));
        velocity = 0;
        if (u === 1) { auto = -1; spin(); }
        return;
      }
      // A damped spring returns the lever; a twitch is a small push on it.
      const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
      if (spinning) nextTwitch = settled + 0.6 * p.TWITCH_EVERY + (win ? 8 * p.FILL_GAP : 0);
      if (now >= nextTwitch && dt > 0) {
        velocity += p.TWITCH;
        nextTwitch = now + p.TWITCH_EVERY * (0.7 + 0.6 * Math.random());
      }
      for (let i = 0; i < steps; i++) {
        velocity += h * (-330 * angle - 11 * velocity);
        angle += h * velocity;
        if (angle < 0) { angle = 0; velocity = Math.max(0, -0.45 * velocity); }
      }
    };

    return (t, p) => {
      const dt = Math.min(Math.max(0, t - now), 0.1);
      now = t;
      latest = p;
      moveLever(dt, p);

      for (const r of reels) {
        const before = r.pos;
        place(r);
        if (dt > 0) r.speed = Math.min(0.6, Math.abs(r.pos - before));
      }
      if (spinning && now >= settled) spinning = false;

      // After a win the letters fill in and hop one by one. A new spin empties them.
      fade = spinning ? Math.max(0, fade - dt / 0.2) : win ? 1 : 0;
      const fill = [], hop = [];
      for (let i = 0; i < 8; i++) {
        const s = win && !spinning ? now - settled - i * p.FILL_GAP : -1;
        fill.push(spinning ? fade * (reels.filled ? 1 : 0) : Math.min(1, Math.max(0, s / 0.25)));
        hop.push(s > 0 ? Math.exp(-5 * s) * Math.abs(Math.sin(9 * s)) * p.HOP : 0);
      }
      if (!spinning) reels.filled = fill[7] > 0;

      return {
        uStrokes: [4, strokes],
        uRanges: [1, ranges],
        uDrums: [1, drums.flat()],
        uPos: [1, reels.map((r) => mod(r.pos, FACES))],
        uBlur: [1, reels.map((r) => r.speed)],
        uHome: [1, reels.map((r) => mod(r.from, FACES))],
        uFill: [1, fill],
        uHop: [1, hop],
        uSpinning: [1, [spinning ? 1 : 0]],
        uAngle: [1, [angle]],
      };
    };
  };

  TITLES.slots = {
    label: "Slots",
    hidden: true,
    params: {
      WIN_CHANCE: ["Win chance", 0.2, 0, 1, 0.01],
      SPIN_TIME: ["Spin time (s)", 1.3, 0.3, 6, 0.1],
      STAGGER: ["Drum delay (s)", 0.4, 0, 2, 0.05],
      SPIN_SPEED: ["Spin speed (faces/s)", 18, 4, 40, 1],
      FILL_GAP: ["Letter delay (s)", 0.22, 0.05, 1, 0.01],
      HOP: ["Letter bounce", 0.16, 0, 0.5, 0.01],
      TWITCH: ["Lever twitch", 14, 0, 30, 0.5],
      TWITCH_EVERY: ["Twitch interval (s)", 4, 1, 20, 0.5],
      RADIUS: ["Drum radius", 1.3, 1, 2.5, 0.05],
      BULGE: ["Drum perspective", 0.16, 0, 0.5, 0.01],
      SHADE: ["Drum shading", 0.6, 0, 1, 0.05],
      SIZE: ["Letter size", 0.44, 0.2, 0.7, 0.01],
      WIDE: ["Letter width", 1.5, 0.6, 2.5, 0.05],
      BOLD: ["Letter weight", 0.055, 0.01, 0.12, 0.005],
      LINE: ["Outline weight", 0.016, 0.005, 0.05, 0.001],
    },
    setup,
    frag: `
uniform vec4 uStrokes[${strokes.length / 4}];
uniform float uRanges[${ranges.length}];
uniform float uDrums[${4 * FACES}];
uniform float uPos[4];
uniform float uBlur[4];
uniform float uHome[4];
uniform float uFill[8];
uniform float uHop[8];
uniform float uSpinning;
uniform float uAngle;

const float FACES = ${FACES}.0;
const float STEP = 6.2831853 / FACES;
const vec4 WINDOW = vec4(-3.94, -0.94, 2.86, 0.94);   // left, bottom, right, top
const vec2 PIVOT = vec2(${PIVOT[0]}, ${PIVOT[1]});
const float ARM = ${ARM};
const float BALL = ${BALL};

float cover(float d, float w) { return clamp(0.5 - d / w, 0.0, 1.0); }

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float line(vec2 p, vec2 a, vec2 b) {
  p -= a; b -= a;
  return length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0));
}

// Distance to the centre line of a letter.
float letter(vec2 p, int k) {
  float d = 1e3;
  int end = int(uRanges[k + 1]);
  vec2 scale = vec2(WIDE, 1.0) * SIZE;
  for (int i = int(uRanges[k]); i < end; i++)
    d = min(d, line(p, uStrokes[i].xy * scale, uStrokes[i].zw * scale));
  return d;
}

// How inked the drum surface is at height p.y along its circumference, in faces from pos.
float ink(vec2 p, float rows, int reel, float w) {
  float face = floor(rows + 0.5);
  float y = -(rows - face) * STEP * RADIUS;
  float id = mod(face, FACES);

  // The winning letters are the ones in the two rows of the window.
  float base = uSpinning > 0.5 ? uHome[reel] : floor(uPos[reel] + 0.5);
  float row = mod(id - base + 0.5, FACES);
  int slot = row < 1.0 ? reel : row < 2.0 ? reel + 4 : -1;
  float fill = 0.0, hop = 0.0;
  if (slot >= 0) { fill = uFill[slot]; hop = uHop[slot]; }

  vec2 q = (vec2(p.x, y - 0.35 * hop)) / (1.0 + hop);
  float d = letter(q, int(uDrums[reel * ${FACES} + int(id)] + 0.5)) * (1.0 + hop);
  float outline = cover(abs(d - BOLD) - 0.5 * LINE, w);
  float solid = fill > 0.0 ? cover(d - BOLD * fill, w) : 0.0;
  float seam = 0.16 * cover(abs(abs(y) - 0.5 * STEP * RADIUS) - 0.004, w);
  return max(max(outline, solid), seam);
}

vec3 drums(vec2 s, float px, float dither) {
  float width = (WINDOW.z - WINDOW.x) / 4.0;
  int reel = int(clamp((s.x - WINDOW.x) / width, 0.0, 3.0));
  float cx = WINDOW.x + (float(reel) + 0.5) * width;

  // The visible front of a cylinder that turns about a horizontal axis.
  float sine = clamp(s.y / RADIUS, -0.999, 0.999), depth = sqrt(1.0 - sine * sine);
  float near = 1.0 - BULGE * (1.0 - depth) * 2.0;
  float x = (s.x - cx) / near;
  float rows = uPos[reel] + 0.5 - asin(sine) / STEP;
  float w = px / mix(depth, 1.0, 0.4);

  float amount = 0.0;
  if (uBlur[reel] < 0.02) amount = ink(vec2(x, 0.0), rows, reel, w);
  else for (int i = 0; i < 8; i++)
    amount += 0.125 * ink(vec2(x, 0.0), rows + uBlur[reel] * (float(i) + dither) / 8.0, reel, w);

  float edge = sqrt(1.0 - min(WINDOW.w / RADIUS, 0.99) * min(WINDOW.w / RADIUS, 0.99));
  float dark = (1.0 - depth) / (1.0 - edge);
  float light = 1.0 - SHADE * pow(dark, 1.4);
  vec3 col = vec3(light) * (1.0 - amount);

  // Drum sides: a dark gap that widens as the surface curves away.
  return col * cover(abs(x) - 0.5 * width + 0.045, px);
}

vec3 lever(vec3 col, vec2 s, float px) {
  float toward = sin(uAngle);                      // how far the arm points at the viewer
  vec2 tip = PIVOT + vec2(0.0, ARM * cos(uAngle));
  float r = BALL * (1.0 + 0.22 * toward);

  float mount = min(box(s - PIVOT, vec2(0.115, 0.3), 0.115), box(s - vec2(3.12, PIVOT.y), vec2(0.24, 0.075), 0.0));
  col = mix(col, vec3(0.0), cover(mount, px));
  col = mix(col, vec3(1.0), cover(box(s - PIVOT, vec2(0.03, 0.215), 0.03), px));

  // The arm thickens towards the viewer.
  vec2 a = s - PIVOT, b = tip - PIVOT;
  float along = clamp(dot(a, b) / max(dot(b, b), 1e-5), 0.0, 1.0);
  float rod = length(a - b * along) - mix(0.036, 0.036 * (1.0 + 0.5 * toward), along);
  col = mix(col, vec3(1.0), cover(rod - 0.022, px));
  col = mix(col, vec3(0.0), cover(rod, px));

  float ball = length(s - tip) - r;
  col = mix(col, vec3(1.0), cover(ball - 0.022, px));
  col = mix(col, vec3(0.0), cover(ball, px));
  vec2 g = (s - tip) / r - vec2(-0.32, 0.36);
  return mix(col, vec3(1.0), cover(length(mat2(0.8, 0.6, -0.6, 0.8) * g / vec2(0.7, 1.15)) * r - 0.2 * r, px));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float px = 2.0 / iResolution.y;
  vec2 s = (fragCoord - 0.5 * iResolution.xy) * px;
  vec2 centre = 0.5 * (WINDOW.xy + WINDOW.zw), size = 0.5 * (WINDOW.zw - WINDOW.xy);

  float dither = fract(52.9829189 * fract(dot(floor(fragCoord), vec2(0.06711056, 0.00583715))));

  vec3 col = vec3(1.0);
  float frame = box(s - centre, size + 0.05, 0.1), inside = box(s - centre, size, 0.05);
  col = mix(col, vec3(0.0), cover(frame, px));
  if (inside < px) col = mix(col, drums(s, px, dither), cover(inside, px));
  fragColor = vec4(lever(col, s, px), 1.0);
}`,
  };
})();
