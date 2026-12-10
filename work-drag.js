// Work page: while the hamburger is stuck, an image or video can be picked up and dragged to a new
// place in its own project. The others slide out of the way as it passes over them; letting go
// drops it there. Only within the same project (not into another one), only with a mouse, and not
// in list view or while the menu is open.
//
// On the local server (tools/serve.py) the new order is also saved to the layout draft,
// assets/layout-draft.json, the same draft the project page's layout tool writes: ask Claude to
// apply it. Locally the Work page shows the draft's order (and any drafted page colour), so an
// arrangement survives a reload.
(() => {
  const work = document.getElementById('work');
  if (!work || !window.Masonry || !window.PROJECTS) return;
  const root = document.documentElement;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NUDGE = 6;     // px the mouse moves before a press becomes a drag
  const SETTLE = 10;   // px the mouse moves after a swap before another is allowed (no flip-flopping)
  const EDGE = 70;     // px from the top or bottom of the screen where dragging scrolls the page
  const SLIDE_MS = 260;

  const css = document.createElement('style');
  css.textContent = `
    html.can-drag:not(.is-list) .project__asset { cursor: grab; }
    html.is-dragging, html.is-dragging * { cursor: grabbing !important; user-select: none; }
    .project__asset.is-drag-source { opacity: .2; }
    .work-drag { position: fixed; z-index: 990; margin: 0; pointer-events: none; object-fit: cover;
      border-radius: 4px; box-shadow: 0 14px 34px rgba(0,0,0,.3); transition: scale .2s ease; }
    .work-drag.is-up { scale: 1.04; }`;
  document.head.append(css);

  const nav = document.querySelector('.cnav');
  const stuck = () => !!nav && nav.classList.contains('is-stuck');
  const menuOpen = () => !!nav && nav.getAttribute('aria-expanded') === 'true';
  // The grab cursor shows only while dragging is possible
  const sync = () => root.classList.toggle('can-drag', stuck());
  if (nav) new MutationObserver(sync).observe(nav, { attributes: true, attributeFilter: ['class'] });
  sync();

  const gridOf = el => el.closest('.project__grid');
  const projectOf = grid => window.PROJECTS[[...work.children].indexOf(grid.closest('.project'))];

  // Others glide to their new places after a swap (the dragged one is under the cursor already)
  function reorder(grid, els, skip) {
    const before = new Map(Masonry.order(grid).map(el => [el, el.getBoundingClientRect()]));
    Masonry.setOrder(grid, els);
    if (still) return;
    for (const [el, r] of before) {
      if (el === skip) continue;
      const n = el.getBoundingClientRect();
      const dx = r.left - n.left, dy = r.top - n.top;
      if (!dx && !dy) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: SLIDE_MS, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }

  let press = null, drag = null, swallow = false;
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType !== 'mouse' || !stuck() || menuOpen() || root.classList.contains('is-list')) return;
    const el = e.target.closest && e.target.closest('.project__asset');
    if (!el || !work.contains(el)) return;
    e.preventDefault(); // no text selection or the browser's own image drag
    press = { el, grid: gridOf(el), x: e.clientX, y: e.clientY };
  });
  document.addEventListener('dragstart', e => { if (press) e.preventDefault(); });

  function start(e) {
    const { el, grid } = press;
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.className = 'work-drag';
    ghost.removeAttribute('loading');
    ghost.style.viewTransitionName = '';
    Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    if (ghost.tagName === 'VIDEO') { ghost.muted = true; ghost.currentTime = el.currentTime; ghost.play().catch(() => {}); }
    document.body.append(ghost);
    requestAnimationFrame(() => ghost.classList.add('is-up'));
    el.classList.add('is-drag-source');
    root.classList.add('is-dragging');
    drag = { el, grid, ghost, ox: press.x - r.left, oy: press.y - r.top, x: e.clientX, y: e.clientY, lastSwap: null, sx: 0, sy: 0, moved: false };
    scroller();
  }

  // Swap with whatever asset of the same project is under the cursor
  function check() {
    const d = drag;
    if (d.lastSwap && Math.hypot(d.x - d.sx, d.y - d.sy) < SETTLE) return;
    const over = document.elementFromPoint(d.x, d.y);
    const target = over && over.closest('.project__asset');
    if (!target || target === d.el || gridOf(target) !== d.grid) return;
    const els = Masonry.order(d.grid);
    const from = els.indexOf(d.el), to = els.indexOf(target);
    if (from < 0 || to < 0) return;
    els.splice(from, 1);
    els.splice(to, 0, d.el);
    reorder(d.grid, els, d.el);
    d.lastSwap = target; d.sx = d.x; d.sy = d.y; d.moved = true;
  }

  document.addEventListener('pointermove', e => {
    if (!press) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < NUDGE) return;
      start(e);
    }
    drag.x = e.clientX; drag.y = e.clientY;
    drag.ghost.style.transform = `translate(${drag.x - press.x}px, ${drag.y - press.y}px)`;
    check();
  });

  // Near the top or bottom of the screen the page scrolls, so an asset can travel the whole project
  function scroller() {
    if (!drag) return;
    const d = drag, v = d.y < EDGE ? -(EDGE - d.y) / EDGE : d.y > innerHeight - EDGE ? (d.y - innerHeight + EDGE) / EDGE : 0;
    if (v) { scrollBy(0, v * 18); check(); }
    requestAnimationFrame(scroller);
  }

  function end() {
    const d = drag;
    press = null; drag = null;
    if (!d) return;
    swallow = true; // the release isn't a click on whatever's underneath
    setTimeout(() => { swallow = false; }, 0);
    root.classList.remove('is-dragging');
    // The ghost settles into the asset's new spot, then hands back to it
    const r = d.el.getBoundingClientRect(), g = d.ghost;
    g.classList.remove('is-up');
    const land = () => { g.remove(); d.el.classList.remove('is-drag-source'); };
    if (still) land();
    else {
      g.animate([{ transform: g.style.transform }, { transform: `translate(${r.left - parseFloat(g.style.left)}px, ${r.top - parseFloat(g.style.top)}px)` }],
        { duration: SLIDE_MS, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }).finished.then(land, land);
    }
    if (d.moved) save(d.grid);
  }
  document.addEventListener('pointerup', end);
  addEventListener('blur', end);
  document.addEventListener('click', e => { if (swallow) { e.preventDefault(); e.stopPropagation(); } }, true);

  // ---------------------------------------------------------------- Layout draft (local only)
  const API = '/__layout';
  const getDrafts = () => fetch(API, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  async function save(grid) {
    if (!local) return;
    const p = projectOf(grid);
    const drafts = await getDrafts();
    if (!p || !drafts) return;
    // The page leaves hidden assets out; they keep their places in the full order
    const shown = Masonry.order(grid).map(el => el.dataset.src);
    let k = 0;
    const order = p.assets.map(a => (a.hidden ? a.src : shown[k++]));
    const base = drafts[p.slug] || { half: p.assets.filter(a => a.half).map(a => a.src), hidden: p.assets.filter(a => a.hidden).map(a => a.src) };
    drafts[p.slug] = { ...base, title: p.title, order };
    const live = p.assets.map(a => a.src).join('\n') === order.join('\n')
      && !drafts[p.slug].half.some(s => !p.assets.find(a => a.src === s && a.half))
      && !drafts[p.slug].hidden.some(s => !p.assets.find(a => a.src === s && a.hidden))
      && (!drafts[p.slug].color || drafts[p.slug].color === (p.color || '').toLowerCase());
    if (live) delete drafts[p.slug]; // back to the live layout: nothing to apply
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(drafts) }).catch(() => {});
  }
  // Locally, show any drafted order, so an arrangement survives a reload
  if (local) getDrafts().then(drafts => {
    if (!drafts) return;
    work.querySelectorAll('.project__grid').forEach(grid => {
      const p = projectOf(grid), d = p && drafts[p.slug];
      if (d && d.color) p.color = d.color; // a drafted page colour (layout admin): the background picks it up as you scroll
      if (!d || !d.order) return;
      const rank = new Map(d.order.map((src, i) => [src, i]));
      const els = Masonry.order(grid);
      const sorted = [...els].sort((a, b) => (rank.get(a.dataset.src) ?? 1e9) - (rank.get(b.dataset.src) ?? 1e9));
      if (sorted.some((el, i) => el !== els[i])) Masonry.setOrder(grid, sorted);
    });
  });
})();
