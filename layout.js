// Layout admin (dev tool, project pages). The grid button bottom-right (or L) turns on edit mode:
//   - drag any image or video to reorder it
//   - ½ makes an asset half width; two halves in a row sit side by side
//   - ↑ ↓ nudge an asset one place
//   - Hide takes an asset off the page (it stays here, faded, so Show brings it back)
//   - the colour swatch in the bottom bar sets the page's background colour (the Work page uses it too)
// Edits are a draft: they're saved to assets/layout-draft.json (through tools/serve.py) and only
// show while edit mode is on. Turning it off shows the live page. Ask Claude to apply the draft;
// it moves into assets/layout.json and projects.js is rebuilt.
// Remove the <script src="layout.js"> tag to take the tool off the page.
(() => {
  // Dev tool: only on the local server, never on the published site
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  const stack = document.getElementById('stack');
  const slug = new URLSearchParams(location.search).get('p');
  const project = (window.PROJECTS || []).find(x => x.slug === slug);
  if (!stack || !project) return;

  const API = '/__layout', LOCAL = 'layout-draft', ON = 'layout-admin-on';
  const pick = key => project.assets.filter(a => a[key]).map(a => a.src);
  const live = { order: project.assets.map(a => a.src), half: pick('half'), hidden: pick('hidden'), color: (project.color || '').toLowerCase() };
  let drafts = {}, server = true, editing = false;

  // ---------------------------------------------------------------- Styles
  const css = document.createElement('style');
  css.textContent = `
    .ly-ui { font: 400 13px/1.35 var(--font, sans-serif); color: #1d1d1f; }
    .ly-toggle {
      position: fixed; right: 70px; bottom: 16px; z-index: 3001;
      display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; cursor: pointer;
      background: rgba(255,255,255,.6); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      box-shadow: 0 5px 15px rgba(0,0,0,.25); color: #1d1d1f;
    }
    .ly-toggle svg { width: 18px; height: 18px; }
    .ly-toggle.is-on { background: #1d1d1f; color: #fff; }
    .ly-dot { position: absolute; top: -2px; right: -2px; width: 10px; height: 10px; border-radius: 50%; background: #2a6df4; display: none; }
    .ly-toggle.has-draft .ly-dot { display: block; }
    .ly-bar {
      /* Pinned bottom-left with the buttons first, so they never shift when the status text changes */
      position: fixed; left: 16px; bottom: 16px; z-index: 3001;
      display: none; align-items: center; gap: 10px; padding: 6px 16px 6px 6px; border-radius: 24px;
      background: rgba(255,255,255,.85); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      box-shadow: 0 5px 15px rgba(0,0,0,.25); white-space: nowrap;
    }
    html.ly-editing .ly-bar { display: flex; }
    .ly-bar__status { color: rgba(29,29,31,.6); }
    .ly-bar button {
      padding: 7px 14px; border: 0; border-radius: 18px; background: #ecebe4; color: inherit; font: inherit; cursor: pointer;
    }
    .ly-bar button:hover { background: #dfded6; }
    .ly-bar button:disabled { opacity: .4; cursor: default; }
    .ly-color { display: flex; align-items: center; gap: 6px; padding: 0 4px; cursor: pointer; }
    .ly-color input { width: 28px; height: 28px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; }
    .ly-color input::-webkit-color-swatch-wrapper { padding: 0; }
    .ly-color input::-webkit-color-swatch { border: 1px solid rgba(0,0,0,.15); border-radius: 50%; }
    .ly-color input::-moz-color-swatch { border: 1px solid rgba(0,0,0,.15); border-radius: 50%; }
    html.ly-editing .cnav, html.ly-editing .cmenu, html.ly-editing .cslider, html.ly-editing .cback,
    html.ly-editing .cview, html.ly-editing .melt { display: none !important; }
    html.ly-editing #stack > * { cursor: grab; outline: 1px dashed rgba(29,29,31,.35); outline-offset: -1px; }
    html.ly-editing #stack > *:hover { outline: 2px solid #2a6df4; outline-offset: -2px; }
    html.ly-editing #stack > .ly-dragging { opacity: .35; }
    html.ly-editing #stack > .is-hidden { display: block; opacity: .25; }
    .ly-tools {
      position: absolute; z-index: 3000; display: flex; gap: 4px; padding: 4px; border-radius: 18px;
      background: rgba(255,255,255,.85); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      box-shadow: 0 2px 8px rgba(0,0,0,.2);
    }
    .ly-tools span { min-width: 26px; padding: 0 6px; line-height: 26px; text-align: center; color: rgba(29,29,31,.6); font-variant-numeric: tabular-nums; }
    .ly-tools button {
      min-width: 26px; height: 26px; padding: 0 8px; border: 0; border-radius: 13px; background: #ecebe4;
      color: inherit; font: inherit; cursor: pointer;
    }
    .ly-tools button:hover { background: #dfded6; }
    .ly-tools button.is-on { background: #2a6df4; color: #fff; }
    .ly-tools button:disabled { opacity: .3; cursor: default; }
  `;
  document.head.append(css);

  // ---------------------------------------------------------------- DOM
  const ui = document.createElement('div');
  ui.className = 'ly-ui cn-ui'; // cn-ui: the notes tool and link warp leave it alone
  ui.dataset.cnavAvoid = '';
  ui.innerHTML = `
    <button class="ly-toggle" type="button" aria-pressed="false" aria-label="Edit layout (L)" title="Edit layout (L)">
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <rect x="2" y="2" width="14" height="6" rx="1.5"/><rect x="2" y="10" width="6" height="6" rx="1.5"/><rect x="10" y="10" width="6" height="6" rx="1.5"/>
      </svg>
      <span class="ly-dot"></span>
    </button>
    <div class="ly-bar">
      <button type="button" data-act="done">Done</button>
      <button type="button" data-act="reset">Revert to live</button>
      <label class="ly-color" title="Page colour"><input type="color" aria-label="Page colour"> Page colour</label>
      <span class="ly-bar__status"></span>
    </div>`;
  const layer = document.createElement('div');
  layer.className = 'ly-ui cn-ui';
  layer.dataset.cnavAvoid = '';
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0';
  document.body.append(ui, layer);
  const toggle = ui.querySelector('.ly-toggle'), status = ui.querySelector('.ly-bar__status'), resetBtn = ui.querySelector('[data-act=reset]');
  const colorInput = ui.querySelector('.ly-color input');

  // ---------------------------------------------------------------- State
  const items = () => [...stack.children].filter(el => el.dataset.src);
  const having = cls => items().filter(el => el.classList.contains(cls)).map(el => el.dataset.src);
  const current = () => ({ order: items().map(el => el.dataset.src), half: having('is-half'), hidden: having('is-hidden'), color: colorInput.value.toLowerCase() });
  const sameSet = (a = [], b = []) => [...a].sort().join('\n') === [...b].sort().join('\n');
  const same = (a, b) => a.order.join('\n') === b.order.join('\n') && sameSet(a.half, b.half) && sameSet(a.hidden, b.hidden)
    && (a.color || live.color) === (b.color || live.color);

  function show(state) {
    const bySrc = new Map(items().map(el => [el.dataset.src, el]));
    for (const src of state.order) { const el = bySrc.get(src); if (el) { stack.append(el); bySrc.delete(src); } }
    for (const el of bySrc.values()) stack.append(el); // anything new since the draft keeps its place at the end
    const half = new Set(state.half), hidden = new Set(state.hidden || []);
    for (const el of items()) {
      el.classList.toggle('is-half', half.has(el.dataset.src));
      el.classList.toggle('is-hidden', hidden.has(el.dataset.src));
    }
    paint(state.color || live.color);
    place();
  }
  // The page's background colour, with white text when it's dark (as project.html does on load)
  function paint(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color || '')) return;
    colorInput.value = color;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255)
      .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    document.documentElement.style.background = color;
    document.body.style.setProperty('--page-bg', color);
    document.body.classList.toggle('is-dark', 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.22);
  }
  colorInput.addEventListener('input', () => { paint(colorInput.value); commit(); });

  function changes(state) {
    const moved = state.order.filter((src, i) => live.order[i] !== src).length;
    const diff = (was, now) => { const w = new Set(was), n = new Set(now); return [...new Set([...w, ...n])].filter(s => w.has(s) !== n.has(s)).length; };
    return { moved, sized: diff(live.half, state.half), hid: diff(live.hidden, state.hidden) };
  }
  function describe(saved) {
    const s = current(), { moved, sized, hid } = changes(s);
    toggle.classList.toggle('has-draft', !!drafts[slug]);
    resetBtn.disabled = same(s, live);
    if (same(s, live)) { status.textContent = 'No changes — this is the live layout'; return; }
    const bits = [];
    if (moved) bits.push(`${moved} moved`);
    if (sized) bits.push(`${sized} resized`);
    if (hid) bits.push(`${hid} hidden/shown`);
    if ((s.color || live.color) !== live.color) bits.push('colour changed');
    status.textContent = `${bits.join(', ')} · ${saved ? (server ? 'draft saved — ask Claude to apply' : 'draft saved in this browser only') : 'saving…'}`;
  }

  // ---------------------------------------------------------------- Storage
  async function load() {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      drafts = await r.json();
    } catch {
      server = false;
      drafts = JSON.parse(localStorage.getItem(LOCAL) || '{}');
    }
  }
  let saveTimer = 0;
  function commit() {
    const s = current();
    if (same(s, live)) delete drafts[slug]; else drafts[slug] = { title: project.title, ...s };
    describe(false);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 300);
  }
  async function save() {
    if (server) {
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(drafts) });
        if (!r.ok) throw new Error(r.status);
        return describe(true);
      } catch { server = false; }
    }
    localStorage.setItem(LOCAL, JSON.stringify(drafts));
    describe(true);
  }

  // ---------------------------------------------------------------- Per-asset tools
  // Toolbars are kept and moved, not rebuilt, so a click isn't lost if the page reflows mid-click
  // (images loading, videos sizing) between the press and the release
  function place() {
    if (!editing) { layer.replaceChildren(); return; }
    const list = items(), bars = new Map([...layer.children].map(t => [t.dataset.src, t]));
    list.forEach((el, i) => {
      let t = bars.get(el.dataset.src);
      bars.delete(el.dataset.src);
      if (!t) {
        t = document.createElement('div');
        t.className = 'ly-tools';
        t.dataset.src = el.dataset.src;
        t.innerHTML = `
          <span></span>
          <button type="button" data-act="half" title="Half width">½</button>
          <button type="button" data-act="up" title="Move up">↑</button>
          <button type="button" data-act="down" title="Move down">↓</button>
          <button type="button" data-act="hide" title="Hide from the page"></button>`;
        layer.append(t);
      }
      const r = el.getBoundingClientRect(), hidden = el.classList.contains('is-hidden');
      t.style.left = `${r.left + scrollX + 8}px`; t.style.top = `${r.top + scrollY + 8}px`;
      t.querySelector('span').textContent = i + 1;
      t.querySelector('[data-act=half]').classList.toggle('is-on', el.classList.contains('is-half'));
      t.querySelector('[data-act=up]').disabled = i === 0;
      t.querySelector('[data-act=down]').disabled = i === list.length - 1;
      const hide = t.querySelector('[data-act=hide]');
      hide.classList.toggle('is-on', hidden);
      hide.textContent = hidden ? 'Show' : 'Hide';
    });
    for (const t of bars.values()) t.remove();
  }
  layer.addEventListener('click', e => {
    const btn = e.target.closest('button'), act = btn && btn.dataset.act, t = e.target.closest('.ly-tools');
    if (!act || !t) return;
    const el = items().find(x => x.dataset.src === t.dataset.src);
    if (act === 'half') el.classList.toggle('is-half');
    if (act === 'hide') el.classList.toggle('is-hidden');
    if (act === 'up' && el.previousElementSibling) stack.insertBefore(el, el.previousElementSibling);
    if (act === 'down' && el.nextElementSibling) stack.insertBefore(el.nextElementSibling, el);
    place(); commit();
  });
  new ResizeObserver(() => editing && place()).observe(stack);
  addEventListener('resize', () => editing && place());

  // ---------------------------------------------------------------- Drag to reorder
  let dragged = null;
  stack.addEventListener('dragstart', e => {
    if (!editing) return;
    dragged = e.target.closest('#stack > *');
    if (!dragged) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragged.dataset.src);
    requestAnimationFrame(() => dragged && dragged.classList.add('ly-dragging'));
  });
  stack.addEventListener('dragover', e => {
    if (!editing || !dragged) return;
    e.preventDefault();
    const over = e.target.closest('#stack > *');
    if (!over || over === dragged) return;
    const r = over.getBoundingClientRect();
    // Halves sit side by side, so left/right decides; full-width assets stack, so up/down does
    const after = over.classList.contains('is-half') ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    const ref = after ? over.nextElementSibling : over;
    if (ref !== dragged && dragged.nextElementSibling !== ref) stack.insertBefore(dragged, ref);
  });
  stack.addEventListener('drop', e => { if (editing) e.preventDefault(); });
  stack.addEventListener('dragend', () => {
    if (!dragged) return;
    dragged.classList.remove('ly-dragging');
    dragged = null;
    place(); commit();
  });

  // ---------------------------------------------------------------- Edit mode
  function setEditing(on) {
    editing = on;
    document.documentElement.classList.toggle('ly-editing', on);
    toggle.classList.toggle('is-on', on);
    toggle.setAttribute('aria-pressed', String(on));
    localStorage.setItem(ON, on ? '1' : '');
    for (const el of items()) el.draggable = on;
    show(on && drafts[slug] ? drafts[slug] : live); // the draft while editing, the live page otherwise
    describe(true);
  }
  toggle.addEventListener('click', () => setEditing(!editing));
  ui.addEventListener('click', e => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'done') setEditing(false);
    if (act === 'reset') { show(live); commit(); }
  });
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    if (e.key === 'l' || e.key === 'L') setEditing(!editing);
    if (e.key === 'Escape' && editing) setEditing(false);
  });

  load().then(() => {
    toggle.classList.toggle('has-draft', !!drafts[slug]);
    if (localStorage.getItem(ON)) setEditing(true);
  });
})();
