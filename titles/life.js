// Conway's Game of Life on an 80 x 20 board. The word is a still life: under the plain rules
// it never changes. The opening board looks like noise, but the same rules turn it into the
// word. Tapping or dragging switches cells on.
(function () {
  const START = [
    "................................................................................",
    "...###.#......##..##...###..##.##..#.##..#.#.#......##..##..##....##.##..#.##...",
    "...#######....#.......###....#.##....#....##.###....#...........#..#.#..#..##...",
    "....#.....#....#..##..####.......#..#.#..##.....#....#..##......##.....##.......",
    "...##..##..#..##..##...##..####.###...#......##..#..##..##...###........#.#.....",
    ".......#....#...###...####.#..#..........#...#....#...###...#...##.....##..##...",
    "...##...#....###.##...#####.....##.#......#...#....###.###..#...#..#.#....###...",
    "...##..##......#.###...##...#.....#.###...#..##........###........#####.#.##....",
    "....##.....#....####..####...#..#.#.###..###.........#.##...###...........###...",
    "...##.....#.#.#.###...####..#...#...##...##.....##.#...###..#####...#....###....",
    "...##.####.....#####...##.........#.##....##....#.#....###...####...#...#####...",
    "....##.#........####..####..#..#....###...##.#..........#...###...........###...",
    "...###..##..##..###...###.#.#######.###..###...#....#.#.##..###...#####...##....",
    "...###...#..#..#####...####.......####...###.##.#..#.#####...##.#..#.#..####....",
    "....#...#....#.#.###..###..#.#..#.#####...###...#..#........######.....##.###...",
    "...###..##......###...###.##.##########..##..##..##..##..#..###...........###...",
    "...###...#....##.###...##..#.......###...##..#........#......####.#...#.####....",
    "....##.#.#.##..#..##..##..#..###.######.......#......#...#..#####..#.#..#####...",
    "...##...##.#.##..#....##...##.#.##.####..##..##..##..##..#..###...##.##...###...",
    "................................................................................",
  ];
  const WORD = [
    "................................................................................",
    ".......#......##............##.##............#......##............##.##.........",
    ".......###....#............#.#.#.#...........###....#...........#..#.#..#.......",
    "..........#....#..........#.......#.............#....#..........##.....##.......",
    ".......##..#..##..........#########..........##..#..##..........................",
    ".......#....#.................#..............#....#.............##.....##.......",
    "........#....###..........##.....##...........#....###..........#..#.#..#.......",
    ".......##......#..........##.....##..........##......#............##.##.........",
    "................................................................................",
    "................................................................................",
    "................................................................................",
    "...........................##..#..#.............................................",
    "........##..##............#.#######..........#.#....#.#...........##.##.........",
    ".........#..#..#..........#..................##.#..#.##.........#..#.#..#.......",
    "........#.....##...........#.#..#...............#..#............##.....##.......",
    "........##................##.####............##..##..##.........................",
    ".........#....##...........#.................#........#.........##.....##.......",
    ".........#.##..#..........#..###.#............#......#..........#..#.#..#.......",
    "........##.#.##............##.#.##...........##......##...........##.##.........",
    "................................................................................",
  ];
  // Life continues for a few cells beyond the visible board, so patterns can leave it.
  const COLS = 80, ROWS = 20, EDGE = 8, W = COLS + 2 * EDGE, H = ROWS + 2 * EDGE;
  const index = (x, y) => (y + EDGE) * W + x + EDGE;
  const parse = (rows) => {
    const cells = new Uint8Array(W * H);
    rows.forEach((row, y) => [...row].forEach((c, x) => { cells[index(x, y)] = c === "#" ? 1 : 0; }));
    return cells;
  };
  const start = parse(START), word = parse(WORD);

  const step = (cells) => {
    const next = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const n = cells[i - W - 1] + cells[i - W] + cells[i - W + 1] + cells[i - 1] + cells[i + 1]
          + cells[i + W - 1] + cells[i + W] + cells[i + W + 1];
        next[i] = n === 3 || (n === 2 && cells[i]) ? 1 : 0;
      }
    return next;
  };

  const setup = (canvas) => {
    let cells = start.slice(), now = null, due = 0, touched = -1e9, drawn = performance.now();
    let last = null, hover = [-1, -1], tapped = false, opening = true;
    const shown = new Float32Array(COLS * ROWS * 4);      // red: how far each cell is switched on
    for (let i = 0; i < COLS * ROWS; i++) shown[4 * i] = cells[index(i % COLS, Math.floor(i / COLS))];

    const locate = (e) => {
      const r = canvas.getBoundingClientRect();
      return [Math.floor(((e.clientX - r.left) / r.width) * COLS), Math.floor(((e.clientY - r.top) / r.height) * ROWS)];
    };
    const inside = ([x, y]) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
    const draw = (to) => {
      const from = last || to, n = Math.max(1, Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
      for (let k = 0; k <= n; k++) {
        const c = [0, 1].map((a) => Math.round(from[a] + ((to[a] - from[a]) * k) / n));
        if (inside(c)) cells[index(...c)] = 1;
      }
      last = to;
      tapped = true;
    };
    canvas.style.touchAction = "pan-y";
    canvas.style.cursor = "crosshair";
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      last = null;
      draw(locate(e));
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", (e) => {
      hover = e.pointerType === "mouse" ? locate(e) : [-1, -1];
      if (last) for (const c of e.getCoalescedEvents?.() || [e]) draw(locate(c));
    });
    canvas.addEventListener("pointerleave", () => { hover = [-1, -1]; });
    for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { last = null; });

    return (t, p) => {
      const first = now === null;
      if (first) due = p.HOLD;
      now = t;

      // The board waits while someone draws, and for a moment after, so shapes can be built.
      if (tapped || last) { opening = false; touched = t; due = t + p.WAIT; tapped = false; }
      const gap = 1 / (opening ? p.OPENING : p.RATE);
      for (let n = 0; due <= t && n < (first ? 500 : 4); n++) { cells = step(cells); due += gap; }
      if (due <= t) due = t + gap;

      // Left alone, a disturbed board starts again from the noise.
      if (t - touched > p.RESTART && touched > -1e8) {
        touched = -1e9;
        if (cells.some((c, i) => c !== word[i])) { cells = start.slice(); due = t + p.HOLD; opening = true; }
      }

      // Cells grow and shrink in real time, so drawing also shows while paused.
      const real = performance.now(), ease = 1 - Math.exp(-(real - drawn) / 1000 / Math.max(p.FADE, 1e-3));
      drawn = real;
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          const i = 4 * (y * COLS + x);
          shown[i] += (cells[index(x, y)] - shown[i]) * (first ? 1 : ease);
        }
      return { iChannel0: shown, uHover: [2, hover] };
    };
  };

  TITLES.life = {
    label: "Life",
    still: 30,
    params: {
      RATE: ["Generations per second", 8, 1, 30, 1],
      OPENING: ["Opening generations per second", 4, 1, 30, 1],
      HOLD: ["Opening pause (s)", 1, 0, 5, 0.1],
      WAIT: ["Pause after a tap (s)", 0.6, 0, 3, 0.1],
      RESTART: ["Restart when idle (s)", 15, 3, 120, 1],
      FADE: ["Cell fade (s)", 0.04, 0, 0.3, 0.01],
      CELL: ["Cell size", 0.88, 0.4, 1, 0.02],
      GRID: ["Grid strength", 0.1, 0, 0.4, 0.01],
    },
    channel0: { width: COLS, height: ROWS, data: new Float32Array(COLS * ROWS * 4) },
    setup,
    frag: `
uniform vec2 uHover;

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 grid = vec2(${COLS}.0, ${ROWS}.0);
  vec2 s = vec2(fragCoord.x, iResolution.y - fragCoord.y) / iResolution.xy * grid;
  vec2 cell = min(floor(s), grid - 1.0), q = abs(s - cell - 0.5);
  float w = grid.x / iResolution.x;                    // one pixel, in cells
  float on = texelFetch(iChannel0, ivec2(cell), 0).r;

  float line = GRID * clamp((max(q.x, q.y) - 0.5) / w + 1.0, 0.0, 1.0);
  float hover = all(lessThan(abs(cell - uHover), vec2(0.5))) ? 0.25 : 0.0;
  float ink = on > 0.01 ? clamp((0.5 * CELL * sqrt(on) - max(q.x, q.y)) / w + 0.5, 0.0, 1.0) : 0.0;
  fragColor = vec4(vec3(1.0 - max(ink, max(line, hover))), 1.0);
}`,
  };
})();
