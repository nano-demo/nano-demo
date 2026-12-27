// Sliders for the parameters of the current title. Shown only with ?tune in the URL.
window.createTuner = function () {
  if (!window.FORCE_TUNE && !new URLSearchParams(location.search).has("tune")) return null;

  const style = document.createElement("style");
  style.textContent = `
    #tuner { box-sizing: border-box; width: min(92vw, 1200px); margin: 1rem 0 2rem; padding: 1rem 0 0; border-top: 1px solid #ccc; text-align: left; font-size: 1rem; }
    #tuner div { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 0.25rem 2rem; }
    #tuner label { display: grid; grid-template-columns: 9.5rem minmax(0, 1fr) 4.5rem; gap: 0.6rem; align-items: center; min-height: 34px; }
    #tuner input { min-width: 0; margin: 0; font: inherit; accent-color: #000; }
    #tuner input[type=number] { width: 100%; box-sizing: border-box; border: 1px solid #bbb; padding: 2px 4px; background: #fff; color: #000; }
    #tuner p { display: flex; gap: 0.6rem; margin-top: 0.8rem; font-size: 1rem; }
    #tuner button { font: inherit; padding: 0.35rem 0.9rem; border: 1px solid #000; background: #fff; color: #000; cursor: pointer; }
    #tuner button:hover { background: #eee; }
    #tuner textarea { width: 100%; box-sizing: border-box; margin-top: 0.8rem; font: 14px monospace; }`;
  document.head.append(style);
  const panel = document.createElement("section");
  panel.id = "tuner";
  panel.setAttribute("aria-label", "Parameters");
  document.body.append(panel);

  const button = (text, action) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", () => action(b));
    return b;
  };

  // Only values that differ from the defaults are remembered, in this browser.
  const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };

  return (title, name) => {
    const values = titleValues(title), store = "nanodemo-tune-" + name;
    const saved = load(store);
    for (const key in values) if (Number.isFinite(saved[key])) values[key] = saved[key];

    const grid = document.createElement("div"), refresh = [];
    const changed = () => save(store, Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== title.params[k][1])));
    for (const [key, [text, , min, max, step]] of Object.entries(title.params || {})) {
      const label = document.createElement("label"), span = document.createElement("span");
      const slider = document.createElement("input"), number = document.createElement("input");
      span.textContent = text;
      label.title = key;
      slider.type = "range";
      number.type = "number";
      slider.id = `${name}-${key}-slider`;
      number.id = `${name}-${key}`;
      number.setAttribute("aria-label", text + " value");
      for (const input of [slider, number]) {
        Object.assign(input, { min, max, step });
        input.addEventListener("input", () => {
          const v = input.valueAsNumber;
          if (!Number.isFinite(v)) return;
          values[key] = Math.min(max, Math.max(min, v));
          (input === slider ? number : slider).value = values[key];
          changed();
        });
      }
      number.addEventListener("change", () => { number.value = values[key]; });
      refresh.push(() => { slider.value = number.value = values[key]; });
      label.append(span, slider, number);
      grid.append(label);
    }

    const actions = document.createElement("p"), out = document.createElement("textarea");
    out.readOnly = true;
    out.rows = 4;
    out.hidden = true;
    out.setAttribute("aria-label", "Parameter values");
    actions.append(
      button("Copy values", async (b) => {
        const text = name + " " + JSON.stringify(values);
        try {
          await navigator.clipboard.writeText(text);
          b.textContent = "Copied";
          setTimeout(() => { b.textContent = "Copy values"; }, 1200);
        } catch {
          out.value = text;
          out.hidden = false;
          out.select();
        }
      }),
      button("Reset", () => {
        for (const key in values) values[key] = title.params[key][1];
        changed();
        refresh.forEach((f) => f());
      }),
    );
    refresh.forEach((f) => f());
    panel.replaceChildren(grid, actions, out);
  };
};
