// On-canvas notes (dev tool). The button bottom-right turns on note mode: click anywhere to drop
// a numbered pin and write a note. Pins stick to the element you clicked, so they follow layout
// changes. Click a pin to edit, mark done or delete it. N toggles note mode, Esc leaves it.
//
// Notes are saved to notes.json in the project through tools/serve.py (so Claude can read them),
// falling back to this browser's localStorage if that server isn't running.
// Remove the <script src="notes.js"> tag to take the tool off a page.
(() => {
  // Dev tool: only on the local server, never on the published site
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  const API = '/__notes', LOCAL = 'canvas-notes';
  const page = location.pathname.replace(/\/$/, '/index.html') + location.search;
  let notes = [], server = true, noting = false;

  // ---------------------------------------------------------------- Styles
  const css = document.createElement('style');
  css.textContent = `
    .cn-ui { font: 400 13px/1.35 var(--font, sans-serif); color: #1d1d1f; }
    .cn-toggle {
      position: fixed; right: 16px; bottom: 16px; z-index: 3001;
      display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; cursor: pointer;
      background: rgba(255,255,255,.6); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      box-shadow: 0 5px 15px rgba(0,0,0,.25); color: #1d1d1f;
    }
    .cn-toggle svg { width: 20px; height: 20px; }
    .cn-toggle.is-on { background: #1d1d1f; color: #fff; }
    .cn-badge {
      position: absolute; top: -4px; right: -4px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px;
      background: #ff4b2b; color: #fff; font-size: 11px; line-height: 18px; text-align: center;
    }
    .cn-badge:empty { display: none; }
    .cn-hint {
      position: fixed; left: 50%; bottom: 20px; z-index: 3001; transform: translateX(-50%);
      padding: 8px 14px; border-radius: 20px; background: #1d1d1f; color: #fff; pointer-events: none;
      opacity: 0; transition: opacity .2s ease;
    }
    html.cn-noting .cn-hint { opacity: 1; }
    html.cn-noting, html.cn-noting * { cursor: crosshair !important; }
    html.cn-noting .cn-ui, html.cn-noting .cn-ui * { cursor: auto !important; }
    html.cn-noting .cn-ui button, html.cn-noting .cn-pin { cursor: pointer !important; }
    html.cn-noting .cnav, html.cn-noting .cmenu, html.cn-noting .cslider, html.cn-noting .cback, html.cn-noting .cview { display: none !important; }
    .cn-outline {
      position: fixed; z-index: 2999; pointer-events: none; display: none;
      outline: 2px solid #ff4b2b; outline-offset: 2px; border-radius: 2px;
    }
    html.cn-noting .cn-outline.is-on { display: block; }
    .cn-pin {
      position: absolute; z-index: 3000; width: 26px; height: 26px; margin: -13px 0 0 -13px; border: 2px solid #fff;
      border-radius: 50% 50% 50% 4px; background: #ff4b2b; color: #fff; cursor: pointer;
      font: 600 12px/22px var(--font, sans-serif); text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,.3);
    }
    .cn-pin.is-done { background: #8a8a8f; opacity: .55; }
    .cn-pin.is-active { transform: scale(1.15); }
    .cn-card {
      position: absolute; z-index: 3002; width: 260px; padding: 10px; border-radius: 16px;
      background: rgba(255,255,255,.85); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      box-shadow: 0 5px 15px rgba(0,0,0,.25);
    }
    .cn-card__where { margin: 0 0 6px; color: rgba(29,29,31,.55); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cn-card textarea {
      display: block; width: 100%; min-height: 72px; box-sizing: border-box; resize: vertical;
      padding: 8px 10px; border: 0; border-radius: 10px; background: #fff; color: inherit; font: inherit; outline: none;
    }
    .cn-card__text { margin: 0; white-space: pre-wrap; }
    .cn-card__row { display: flex; gap: 6px; margin-top: 8px; }
    .cn-card__row button {
      flex: 1; padding: 6px 0; border: 0; border-radius: 16px; background: #ecebe4; color: inherit; font: inherit; cursor: pointer;
    }
    .cn-card__row button:hover { background: #dfded6; }
    .cn-card__row button.is-primary { background: #1d1d1f; color: #fff; }
    .cn-toast {
      position: fixed; right: 124px; bottom: 26px; z-index: 3001; padding: 6px 12px; border-radius: 14px;
      background: #1d1d1f; color: #fff; opacity: 0; transition: opacity .2s ease; pointer-events: none;
    }
    .cn-toast.is-on { opacity: 1; }
  `;
  document.head.append(css);

  // ---------------------------------------------------------------- DOM
  const ui = document.createElement('div');
  ui.className = 'cn-ui';
  ui.dataset.cnavAvoid = ''; // the hamburger waits outside this, like a link
  ui.innerHTML = `
    <button class="cn-toggle" type="button" aria-pressed="false" aria-label="Notes (N)" title="Notes (N)">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h11A1.5 1.5 0 0 1 17 4.5v8a1.5 1.5 0 0 1-1.5 1.5H8l-4 3v-3.2A1.5 1.5 0 0 1 3 12.5z"/>
      </svg>
      <span class="cn-badge"></span>
    </button>
    <div class="cn-hint">Click anywhere to leave a note · Esc to finish</div>
    <div class="cn-toast"></div>`;
  const outline = document.createElement('div');
  outline.className = 'cn-outline';
  const layer = document.createElement('div'); // pins + cards, positioned in page coordinates
  layer.className = 'cn-ui';
  layer.dataset.cnavAvoid = '';
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0';
  document.body.append(ui, outline, layer);
  const toggle = ui.querySelector('.cn-toggle'), badge = ui.querySelector('.cn-badge'), toast = ui.querySelector('.cn-toast');

  const inUI = el => el && el.closest && el.closest('.cn-ui');
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let toastTimer = 0;
  function say(msg) {
    toast.textContent = msg; toast.classList.add('is-on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('is-on'), 1800);
  }

  // ---------------------------------------------------------------- Storage
  async function load() {
    try {
      const r = await fetch(API, { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      notes = await r.json();
    } catch {
      server = false;
      notes = JSON.parse(localStorage.getItem(LOCAL) || '[]');
    }
    render();
  }
  async function save() {
    if (server) {
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(notes) });
        if (!r.ok) throw new Error(r.status);
        return say('Saved to notes.json');
      } catch { server = false; }
    }
    localStorage.setItem(LOCAL, JSON.stringify(notes));
    say('Saved in this browser (notes server not running)');
  }

  // ---------------------------------------------------------------- Anchoring
  // A CSS path from <body> to el, so the pin can find the same element after layout changes
  function pathTo(el) {
    const parts = [];
    for (let n = el; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
      if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
      let i = 1;
      for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === n.tagName) i++;
      parts.unshift(`${n.tagName.toLowerCase()}:nth-of-type(${i})`);
    }
    return parts.join(' > ');
  }
  // Human-readable "where" for the note: page › project › element
  function describe(el) {
    const bits = [document.querySelector('.page-title')?.textContent.trim() || document.title];
    const project = el.closest('.project');
    if (project) bits.push(project.querySelector('.project__title')?.textContent.trim());
    const media = el.closest('img, video');
    if (media) {
      const list = [...(media.parentElement?.children || [])];
      bits.push(`${media.tagName === 'IMG' ? 'image' : 'video'} ${list.indexOf(media) + 1}`);
    } else {
      const text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
      bits.push(text ? `“${text.slice(0, 40)}${text.length > 40 ? '…' : ''}”` : el.tagName.toLowerCase());
    }
    return bits.filter(Boolean).join(' › ');
  }
  function targetAt(x, y) {
    outline.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    outline.style.display = '';
    return el && !inUI(el) && el !== document.documentElement ? el : document.body;
  }
  // Page position of a note: on its element if it's still there, else where it was dropped
  function posOf(n) {
    let el = null;
    try { el = n.selector && document.querySelector(n.selector.startsWith('#') ? n.selector : `body > ${n.selector}`); } catch { /* bad selector */ }
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width || r.height) return [r.left + scrollX + n.fx * r.width, r.top + scrollY + n.fy * r.height];
    }
    return [n.x, n.y];
  }

  // ---------------------------------------------------------------- Rendering
  let active = null; // id of the note whose card is open ('new' while composing)
  const pageNotes = () => notes.filter(n => n.page === page);
  function render() {
    layer.querySelectorAll('.cn-pin').forEach(p => p.remove());
    pageNotes().forEach((n, i) => {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'cn-pin' + (n.status === 'done' ? ' is-done' : '') + (active === n.id ? ' is-active' : '');
      pin.textContent = i + 1;
      pin.dataset.id = n.id;
      pin.title = n.text;
      layer.append(pin);
    });
    place();
    const open = notes.filter(n => n.status !== 'done').length;
    badge.textContent = open || '';
  }
  function place() {
    layer.querySelectorAll('.cn-pin').forEach(pin => {
      const n = notes.find(x => x.id === pin.dataset.id);
      if (!n) return;
      const [x, y] = posOf(n);
      pin.style.left = `${x}px`; pin.style.top = `${y}px`;
    });
    const card = layer.querySelector('.cn-card');
    if (card) placeCard(card, card._x, card._y);
  }
  function placeCard(card, x, y) {
    card._x = x; card._y = y;
    const w = 260, h = card.offsetHeight;
    const vx = Math.min(Math.max(x + 18, scrollX + 8), scrollX + innerWidth - w - 8);
    const vy = Math.min(Math.max(y - 10, scrollY + 8), scrollY + innerHeight - h - 8);
    card.style.left = `${vx}px`; card.style.top = `${vy}px`;
  }
  new ResizeObserver(place).observe(document.body);
  addEventListener('resize', place);
  addEventListener('load', place);

  function closeCard() {
    layer.querySelector('.cn-card')?.remove();
    active = null;
    render();
  }
  function openCard(x, y, note, draft) {
    closeCard();
    active = note ? note.id : 'new';
    const card = document.createElement('div');
    card.className = 'cn-card';
    const editing = !note || note._editing;
    card.innerHTML = `
      <p class="cn-card__where">${esc((note || draft).where)}</p>
      ${editing
        ? `<textarea placeholder="What should change?">${esc(note ? note.text : '')}</textarea>
           <div class="cn-card__row"><button type="button" data-act="cancel">Cancel</button><button type="button" class="is-primary" data-act="save">Save</button></div>`
        : `<p class="cn-card__text">${esc(note.text)}</p>
           <div class="cn-card__row">
             <button type="button" data-act="edit">Edit</button>
             <button type="button" data-act="done">${note.status === 'done' ? 'Reopen' : 'Done'}</button>
             <button type="button" data-act="delete">Delete</button>
           </div>`}`;
    layer.append(card);
    placeCard(card, x, y);
    render();
    const ta = card.querySelector('textarea');
    if (ta) {
      ta.focus();
      ta.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); card.querySelector('[data-act=save]').click(); }
        if (e.key === 'Escape') { e.stopPropagation(); closeCard(); }
      });
    }
    card.addEventListener('click', e => {
      const act = e.target.dataset.act;
      if (!act) return;
      if (act === 'cancel') { if (note) delete note._editing; return closeCard(); }
      if (act === 'save') {
        const text = ta.value.trim();
        if (!text) return closeCard();
        if (note) { note.text = text; delete note._editing; note.updated = new Date().toISOString(); }
        else notes.push({ ...draft, text });
        closeCard(); save();
      }
      if (act === 'edit') { note._editing = true; openCard(x, y, note); }
      if (act === 'done') { note.status = note.status === 'done' ? 'open' : 'done'; closeCard(); save(); }
      if (act === 'delete') { notes = notes.filter(n => n !== note); closeCard(); save(); }
    });
  }

  // ---------------------------------------------------------------- Note mode
  function setNoting(on) {
    noting = on;
    document.documentElement.classList.toggle('cn-noting', on);
    toggle.classList.toggle('is-on', on);
    toggle.setAttribute('aria-pressed', String(on));
    if (!on) outline.classList.remove('is-on');
  }
  toggle.addEventListener('click', () => setNoting(!noting));
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    if (e.key === 'n' || e.key === 'N') setNoting(!noting);
    if (e.key === 'Escape' && (noting || active)) { closeCard(); setNoting(false); }
  });

  // Highlight what you'd be commenting on
  addEventListener('pointermove', e => {
    if (!noting || inUI(e.target)) { outline.classList.remove('is-on'); return; }
    const el = targetAt(e.clientX, e.clientY);
    const r = el.getBoundingClientRect();
    Object.assign(outline.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    outline.classList.add('is-on');
  });

  // In note mode, the page underneath gets no clicks (links, hamburger); the click drops a note
  const block = e => {
    if (!noting || inUI(e.target)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  };
  addEventListener('pointerdown', block, true);
  addEventListener('mousedown', block, true);
  addEventListener('click', e => {
    // Pins: open their note (in or out of note mode)
    const pin = e.target.closest && e.target.closest('.cn-pin');
    if (pin) {
      const n = notes.find(x => x.id === pin.dataset.id);
      if (n) openCard(...posOf(n), n);
      return;
    }
    if (!noting || inUI(e.target)) return;
    block(e);
    const el = targetAt(e.clientX, e.clientY);
    const r = el.getBoundingClientRect();
    const draft = {
      id: Math.random().toString(36).slice(2, 10),
      page,
      where: describe(el),
      selector: pathTo(el),
      fx: r.width ? +((e.clientX - r.left) / r.width).toFixed(4) : 0,
      fy: r.height ? +((e.clientY - r.top) / r.height).toFixed(4) : 0,
      x: Math.round(e.clientX + scrollX), y: Math.round(e.clientY + scrollY),
      viewport: [innerWidth, innerHeight],
      target: {
        tag: el.tagName.toLowerCase(),
        src: el.getAttribute('src') || undefined,
        text: (el.innerText || '').trim().slice(0, 120) || undefined,
      },
      status: 'open',
      created: new Date().toISOString(),
    };
    openCard(draft.x, draft.y, null, draft);
  }, true);

  load();
})();
