// Centre lines of the letters, shared by the titles that draw them as strokes.
(function () {
  const arc = (cx, rx, from, to, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
      return [cx + rx * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
    });

  // [width, ...centre lines], y up, letter height 1.
  window.LETTERS = {
    N: [0.7, [[0, 0], [0, 1], [0.7, 0], [0.7, 1]]],
    A: [0.8, [[0, 0], [0.4, 1], [0.8, 0]], [[0.132, 0.33], [0.668, 0.33]]],
    O: [0.8, arc(0.4, 0.4, 0, 360, 36)],
    D: [0.72, [[0.3, 0], [0, 0], [0, 1], [0.3, 1]], arc(0.3, 0.42, 90, -90, 18)],
    E: [0.56, [[0.56, 0], [0, 0], [0, 1], [0.56, 1]], [[0, 0.5], [0.48, 0.5]]],
    M: [0.9, [[0, 0], [0, 1], [0.45, 0.15], [0.9, 1], [0.9, 0]]],
  };
})();
