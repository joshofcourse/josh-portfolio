// Dev controls for the melt effect: a small panel bottom-right with a slider per setting.
// Changes apply live and are remembered (localStorage). "Copy" puts the current values on the
// clipboard, ready to paste into DEFAULTS in melt.js. Remove this script tag to hide the panel.
(() => {
  if (!window.Melt) return;

  const CONTROLS = [
    { key: 'band',      label: 'Band height',   min: 0.02, max: 0.5, step: 0.01, pct: true },
    { key: 'goo',       label: 'Stretch',       min: 0,    max: 1,   step: 0.01 },
    { key: 'ramp',      label: 'Bend',          min: 0,    max: 1,   step: 0.01 },
    { key: 'waveAmp',   label: 'Wave size',     min: 0,    max: 80,  step: 1,    unit: 'px' },
    { key: 'waveLen',   label: 'Wave length',   min: 6,    max: 300, step: 1,    unit: 'px' },
    { key: 'waveSpeed', label: 'Wave speed',    min: 0,    max: 4,   step: 0.05, unit: '/s' },
    { key: 'sway',      label: 'Sway',          min: 0,    max: 200, step: 1,    unit: 'px' },
    { key: 'swaySpeed', label: 'Sway speed',    min: 0,    max: 2,   step: 0.01, unit: '/s' },
    { key: 'spread',    label: 'Pulled out',    min: 0,    max: 1.5, step: 0.01 },
  ];
  const OPEN = 'melt-controls-open';

  const css = document.createElement('style');
  css.textContent = `
    .mctl { position: fixed; right: 16px; bottom: 16px; z-index: 2000; font: 400 12px/1.2 var(--font, sans-serif); color: #1d1d1f; }
    .mctl__toggle {
      display: grid; place-items: center; width: 40px; height: 40px; margin-left: auto;
      border: 0; border-radius: 50%; background: #fff; color: inherit; cursor: pointer;
      box-shadow: 0 5px 15px rgba(0,0,0,.25);
    }
    .mctl__toggle svg { width: 18px; height: 18px; }
    .mctl__panel {
      display: none; width: 248px; margin-bottom: 10px; padding: 14px 14px 12px;
      background: #fff; border-radius: 16px; box-shadow: 0 5px 15px rgba(0,0,0,.25);
    }
    .mctl.is-open .mctl__panel { display: block; }
    .mctl__title { display: flex; justify-content: space-between; align-items: baseline; margin: 0 0 10px; font-size: 13px; }
    .mctl__row { display: grid; grid-template-columns: 1fr auto; gap: 4px 8px; margin-bottom: 9px; }
    .mctl__row label { color: rgba(29,29,31,.7); }
    .mctl__row output { font-variant-numeric: tabular-nums; }
    .mctl__row input { grid-column: 1 / -1; width: 100%; margin: 0; accent-color: #1d1d1f; cursor: pointer; }
    .mctl__actions { display: flex; gap: 6px; margin-top: 12px; }
    .mctl__actions button {
      flex: 1; padding: 7px 0; border: 0; border-radius: 20px; cursor: pointer;
      background: #ecebe4; color: inherit; font: inherit;
    }
    .mctl__actions button:hover { background: #dfded6; }
  `;
  document.head.append(css);

  const root = document.createElement('div');
  root.className = 'mctl';
  root.dataset.cnavAvoid = ''; // the hamburger waits outside, like it does for links
  root.innerHTML = `
    <div class="mctl__panel" role="group" aria-label="Melt controls">
      <div class="mctl__title"><strong>Melt</strong><span>bottom of screen</span></div>
      ${CONTROLS.map(c => `
        <div class="mctl__row">
          <label for="mctl-${c.key}">${c.label}</label><output id="mctl-${c.key}-v"></output>
          <input id="mctl-${c.key}" type="range" min="${c.min}" max="${c.max}" step="${c.step}" data-key="${c.key}">
        </div>`).join('')}
      <div class="mctl__actions">
        <button type="button" data-act="copy">Copy</button>
        <button type="button" data-act="reset">Reset</button>
      </div>
    </div>
    <button class="mctl__toggle" type="button" aria-label="Melt controls" aria-expanded="false">
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
        <path d="M2 4.5h9M15 4.5h1M2 9h2M8 9h8M2 13.5h7M13 13.5h3"/>
        <circle cx="13" cy="4.5" r="2"/><circle cx="6" cy="9" r="2"/><circle cx="11" cy="13.5" r="2"/>
      </svg>
    </button>`;
  document.body.append(root);

  const fmt = (c, v) => c.pct ? `${Math.round(v * 100)}%` : `${+(+v).toFixed(3)}${c.unit || ''}`;
  function sync() {
    const p = Melt.get();
    for (const c of CONTROLS) {
      root.querySelector(`#mctl-${c.key}`).value = p[c.key];
      root.querySelector(`#mctl-${c.key}-v`).textContent = fmt(c, p[c.key]);
    }
  }
  sync();

  root.addEventListener('input', e => {
    const k = e.target.dataset.key;
    if (!k) return;
    const v = +e.target.value;
    Melt.set({ [k]: v });
    root.querySelector(`#mctl-${k}-v`).textContent = fmt(CONTROLS.find(c => c.key === k), v);
  });

  const toggle = root.querySelector('.mctl__toggle');
  const setOpen = open => {
    root.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    localStorage.setItem(OPEN, open ? '1' : '');
  };
  setOpen(!!localStorage.getItem(OPEN));
  toggle.addEventListener('click', () => setOpen(!root.classList.contains('is-open')));

  root.addEventListener('click', async e => {
    const act = e.target.dataset.act;
    if (act === 'reset') { Melt.reset(); sync(); }
    if (act === 'copy') {
      const text = JSON.stringify(Melt.get(), null, 2);
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; }
      catch { console.log(text); e.target.textContent = 'In console'; }
      setTimeout(() => (e.target.textContent = 'Copy'), 1200);
    }
  });
})();
