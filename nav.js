(() => {
  const HOLD_MS = 500;    // hold this long to stick / unstick the hamburger
  const FOLLOW = 0.1;     // follow smoothing per 60fps frame: lower = more lag, 1 = locked to cursor
  const STORE = 'cnav';   // sessionStorage key: stuck position survives page changes

  const MENU = [
    { label: 'Work', href: 'index.html' },
    { label: 'About', href: 'about.html' },
    { label: 'Experiments', href: 'experiments.html' },
  ];

  // Figma layout, measured from the hamburger's centre to each card's centre
  // Cards sit around the hamburger: menu above, slider / back to the left, "View" below. Each is
  // the same distance (RING_GAP) from the hamburger's edge, so the gaps read as equal.
  const RING_GAP = 12;
  const MENU_SHIFT_X = -8;   // Figma: menu sits a touch left of the hamburger's centre
  const VIEW_INNER_X = -40.5; // Figma: "View" card's inner edge, from the hamburger's centre
  const STOP_INSET = 3, STOP_SPAN = 69; // Figma: stops run from 3px to 72px along the 75px track
  const CLOSE_DIST = 160; // menu open: moving the mouse this many px away from it and the hamburger closes it

  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- DOM ---
  const nav = document.createElement('div');
  nav.className = 'cnav';
  nav.setAttribute('role', 'button');
  nav.setAttribute('aria-label', 'Menu');
  nav.setAttribute('aria-expanded', 'false');
  const R = 20, C = 2 * Math.PI * R;
  nav.innerHTML = `
    <svg class="cnav__ring" viewBox="0 0 40 40" aria-hidden="true">
      <circle class="cnav__track" cx="20" cy="20" r="${R - 0.5}"></circle>
      <circle class="cnav__progress" cx="20" cy="20" r="${R - 0.5}" stroke-dasharray="${C}" stroke-dashoffset="${C}"></circle>
    </svg>
    <div class="cnav__bars" aria-hidden="true"><span></span><span></span><span></span></div>`;
  const progress = nav.querySelector('.cnav__progress');

  const menu = document.createElement('ul');
  menu.className = 'cmenu';
  const page = location.pathname.split('/').pop() || 'index.html';
  const here = page === 'project.html' ? 'index.html' : page; // project pages count as Work
  menu.innerHTML = MENU.map(m => `<li><a href="${m.href}"${m.href === here ? ' aria-current="page"' : ''}>${m.label}</a></li>`).join('');

  // Contextual slider (Figma: picture button + stepped track). A page opts in with
  // window.navSlider = { value: 0..1, stops, onInput(v), off, onToggle(off) }. The knob snaps to
  // one of `stops` evenly spaced positions; the picture button switches the images off and on.
  const ctx = window.navSlider || null;
  const ICON_ON = '<svg class="cslider__icon is-on" viewBox="0 0 24 24" aria-hidden="true"><rect x="5.94737" y="7.52632" width="12.1053" height="8.94737" rx="1.05263" stroke-width="1.05263" stroke="currentColor" fill="none"/><path d="M9.27747 10.8839L5.94737 16.329H18.0526L15.1675 12.8297C14.9818 12.6044 14.6481 12.5734 14.424 12.7606L12.4044 14.4474L10.1727 10.8794C9.9653 10.5478 9.48152 10.5502 9.27747 10.8839Z" fill="currentColor"/><circle cx="13.5789" cy="10.421" r="1.31579" fill="currentColor"/></svg>';
  const ICON_OFF = '<svg class="cslider__icon is-off" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.8911 15.4965L18.8823 15.6576C18.8069 16.4009 18.2164 16.9924 17.4732 17.0678L17.312 17.0756H7.31202L7.15089 17.0678C7.08334 17.0609 7.01741 17.0477 6.95265 17.0326L12.3569 13.9477L12.7163 14.5229L14.7359 12.8363C14.9599 12.6492 15.2942 12.6804 15.48 12.9057L17.7915 15.7104C17.8208 15.6449 17.8383 15.5728 17.8384 15.4965V10.8197L18.8911 10.2182V15.4965Z" fill="currentColor"/><path d="M18.6655 7.01603C18.9994 6.82544 19.4242 6.94195 19.6148 7.2758C19.8053 7.60958 19.6897 8.03439 19.356 8.22502L18.8814 8.49455L18.8823 8.49552L5.33448 16.2299C5.00066 16.4205 4.57587 16.3039 4.38526 15.9701C4.19471 15.6363 4.31035 15.2116 4.64405 15.0209L18.6655 7.01603Z" fill="currentColor"/><path d="M13.6919 8.12834H7.31202C7.02142 8.12842 6.78565 8.36408 6.78565 8.6547V12.0707L5.73292 12.6713V8.6547C5.73292 7.83706 6.35453 7.16412 7.15089 7.08342L7.31202 7.0756H15.5357L13.6919 8.12834Z" fill="currentColor"/></svg>';
  let slider = null, sliderOff = false, sliderValue = -1;
  const stops = ctx && ctx.stops > 1 ? ctx.stops : 0;
  if (ctx) {
    slider = document.createElement('div');
    slider.className = 'cslider';
    const dots = stops ? Array.from({ length: stops }, (_, i) => `<span class="cslider__dot" style="--p:${i / (stops - 1)}"></span>`).join('') : '';
    slider.innerHTML = `<button type="button" class="cslider__toggle" aria-pressed="false" aria-label="Hide images">${ICON_ON}${ICON_OFF}</button>
      <div class="cslider__rail" role="slider" aria-label="${ctx.label || 'Image size'}" aria-valuemin="0" aria-valuemax="${stops ? stops - 1 : 100}">
        <div class="cslider__track"><div class="cslider__fill"></div>${dots}<div class="cslider__knob"></div></div>
      </div>`;
  }
  function setSlider(v, notify) {
    v = Math.min(1, Math.max(0, v));
    if (stops) v = Math.round(v * (stops - 1)) / (stops - 1); // snap to a stop
    if (v === sliderValue) return;
    sliderValue = v;
    slider.style.setProperty('--v', v);
    slider.querySelectorAll('.cslider__dot').forEach(d => d.classList.toggle('is-passed', Number(d.style.getPropertyValue('--p')) <= v + 1e-6));
    slider.querySelector('.cslider__rail').setAttribute('aria-valuenow', String(stops ? Math.round(v * (stops - 1)) : Math.round(v * 100)));
    if (notify) ctx.onInput(v);
  }
  function setSliderOff(off, notify) {
    sliderOff = off;
    slider.classList.toggle('is-off', off);
    const btn = slider.querySelector('.cslider__toggle');
    btn.setAttribute('aria-pressed', String(off));
    btn.setAttribute('aria-label', off ? 'Show images' : 'Hide images');
    if (notify && ctx.onToggle) ctx.onToggle(off);
  }
  if (slider) { setSlider(ctx.value ?? 0.5, false); setSliderOff(!!ctx.off, false); }

  // Contextual back button: a page opts in with window.navBack = { href } (where to go if there's no history).
  // Optional: active() — show it only while this is true; onBack() — run this instead of navigating.
  let back = null;
  if (window.navBack) {
    back = document.createElement('div');
    back.className = 'cback';
    back.innerHTML = `<a href="${window.navBack.href || 'index.html'}" aria-label="Back">
      <svg viewBox="0 0 17 15" aria-hidden="true"><path fill="currentColor" d="M8.92561 1.52655L3.97388 5.71593L16.0337 6.7204L15.8677 8.7135L3.66774 7.69736L7.98656 12.801L6.45993 14.0938L0 6.45994L1.07953 5.5464L1.08545 5.47535L1.15649 5.48127L7.6338 0L8.92561 1.52655Z"/></svg></a>`;
    // Go back in history (keeps the previous page's scroll); fall back to the link if opened directly.
    // A page can ask for a moment first with navBack.prepare() (the project page scrolls the asset
    // you're on to the middle, so that's the one that flies back to the Work grid).
    const backLink = back.querySelector('a');
    backLink.addEventListener('click', async e => {
      e.preventDefault();
      if (window.navBack.onBack) { setMenu(false); window.navBack.onBack(); return; }
      if (window.navBack.prepare) await window.navBack.prepare();
      if (history.length > 1 && document.referrer.startsWith(location.origin)) history.back();
      else location.href = backLink.href;
    });
  }

  document.body.append(nav, menu);
  if (slider) document.body.append(slider);
  if (back) document.body.append(back);
  const backOn = () => !!back && (!window.navBack.active || !!window.navBack.active());

  // Contextual "View <project> →": a page opts in with window.navView = { at(x, y) } returning
  // { href, label, text?, newTab? } for whatever is under (x, y), or null for nothing to view
  const viewCtx = window.navView || null;
  let view = null;
  if (viewCtx) {
    view = document.createElement('div');
    view.className = 'cview';
    view.innerHTML = '<a href="#"><span>View</span><svg viewBox="0 0 17 15" aria-hidden="true"><path fill="currentColor" d="M7.71062 1.3706L12.1566 6.09332L0.0605595 5.72691L0 7.72599L12.2366 8.09666L7.36806 12.6789L8.73863 14.1361L16.0208 7.28216L15.0515 6.25234L15.0537 6.18108L14.9824 6.17892L9.16685 0L7.71062 1.3706Z"/></svg></a>';
    document.body.append(view);
  }
  const viewLink = view && view.querySelector('a');
  let viewing = false;

  // --- State ---
  let x = innerWidth / 2, y = innerHeight / 2;   // hamburger centre (viewport px)
  let mx = x, my = y;                            // mouse
  let open = false, stuck = false, seen = false;

  function save() {
    if (stuck) sessionStorage.setItem(STORE, JSON.stringify({ x, y }));
    else sessionStorage.removeItem(STORE);
  }
  function setStuck(next) {
    stuck = next;
    nav.classList.toggle('is-stuck', stuck);
    save();
  }

  // --- Menu ---
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  // The menu cards keep their Figma layout around the hamburger, mirrored away from any edge
  // that's too close, and are then nudged so none of them overlap each other or the hamburger
  // (and all stay inside the window), wherever the hamburger is.
  const GAP = 8; // least space between nav pieces, and from the window edge
  // A card's box once tilted
  function tiltedSize(el) {
    const a = Math.abs(parseFloat(getComputedStyle(el).getPropertyValue('--tilt')) || 0) * Math.PI / 180;
    const w = el.offsetWidth, h = el.offsetHeight;
    return [w * Math.cos(a) + h * Math.sin(a), w * Math.sin(a) + h * Math.cos(a)];
  }
  function placeMenu() {
    const size = new Map([menu, slider, backOn() && back, view].filter(Boolean).map(el => [el, tiltedSize(el)]));
    const R = 24 + RING_GAP; // hamburger radius plus the gap
    const [mw, mh] = size.get(menu);
    // Flip below when there isn't room above; to the right when there isn't room on the left
    const sy = y - R - mh < GAP ? -1 : 1;
    const side = slider || (backOn() && back); // only one of them is on a page
    const sx = side && x - R - size.get(side)[0] < GAP ? -1 : 1;
    let menuX = x + sx * MENU_SHIFT_X;
    const rest = [];
    if (side) rest.push([side, x - sx * (R + size.get(side)[0] / 2), y]);
    // "View": below the hamburger (above when the menu flipped below). Its inner edge stays put,
    // so longer titles grow away from the slider.
    if (view && viewing) {
      const [vw, vh] = size.get(view);
      const vy = y + sy * (R + vh / 2);
      const fitsY = sy > 0 ? vy + vh / 2 <= innerHeight - GAP : vy - vh / 2 >= GAP;
      const besideFits = sx > 0 ? x + R + vw <= innerWidth - GAP : x - R - vw >= GAP;
      if (fitsY) rest.push([view, x + sx * (VIEW_INNER_X + vw / 2), vy]);
      else if (besideFits) {
        // No room opposite the menu (hamburger near the top or bottom edge): beside it instead, on
        // the side away from the slider, with the menu moved over so its corner clears it
        rest.push([view, x + sx * (R + vw / 2), y]);
        const over = sx * MENU_SHIFT_X + mw / 2 - (R - GAP);
        if (over > 0) menuX -= sx * over;
      } else {
        // A corner: next to the menu on the slider's side, level with the menu's edge nearest the hamburger
        rest.push([view, menuX - sx * (mw / 2 + GAP + vw / 2), y - sy * (R + vh / 2)]);
      }
    }
    const want = [[menu, menuX, y - sy * (R + mh / 2)], ...rest];

    const placed = [{ l: x - 24, t: y - 24, r: x + 24, b: y + 24 }]; // the hamburger
    const W = innerWidth, H = innerHeight;
    for (const [el, cx, cy] of want) {
      const [w, h] = size.get(el);
      let l = clamp(cx - w / 2, GAP, W - w - GAP), t = clamp(cy - h / 2, GAP, H - h - GAP);
      const hits = (l, t) => placed.filter(o => l < o.r + GAP && l + w > o.l - GAP && t < o.b + GAP && t + h > o.t - GAP);
      const fits = (l, t) => l >= GAP && l + w <= W - GAP && t >= GAP && t + h <= H - GAP;
      for (let i = 0; i < 8 && hits(l, t).length; i++) {
        // Every push that clears one of the cards it's touching. Best: clear of all of them and
        // inside the window, then the shortest move.
        const moves = hits(l, t).flatMap(o => [[o.r + GAP, t], [o.l - GAP - w, t], [l, o.b + GAP], [l, o.t - GAP - h]])
          .map(([nl, nt]) => ({ nl, nt, score: (hits(nl, nt).length ? 2 : 0) + (fits(nl, nt) ? 0 : 1), d: Math.hypot(nl - l, nt - t) }))
          .sort((a, b) => a.score - b.score || a.d - b.d);
        ({ nl: l, nt: t } = moves[0]);
      }
      placed.push({ l, t, r: l + w, b: t + h });
      // The tilted box is centred on the element's own box
      el.style.left = `${l + (w - el.offsetWidth) / 2}px`;
      el.style.top = `${t + (h - el.offsetHeight) / 2}px`;
    }
  }
  let sliding = false;
  function setMenu(next) {
    open = next;
    if (view) {
      // What's under the hamburger when the menu opens decides where "View" goes
      nav.style.pointerEvents = 'none'; // look past the hamburger itself (it catches events when stuck)
      const target = open ? viewCtx.at(x, y) : null;
      nav.style.pointerEvents = '';
      viewing = !!target;
      if (target) {
        viewLink.href = target.href;
        // text: the card's own words (default "View <label>"); newTab: open it in a new tab
        viewLink.firstElementChild.textContent = target.text || (target.label ? `View ${target.label}` : 'View');
        if (target.newTab) { viewLink.target = '_blank'; viewLink.rel = 'noopener'; }
        else { viewLink.removeAttribute('target'); viewLink.removeAttribute('rel'); }
      }
    }
    if (open) placeMenu();
    nav.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('is-open', open);
    if (slider) slider.classList.toggle('is-open', open);
    if (back) back.classList.toggle('is-open', open && backOn());
    if (view) view.classList.toggle('is-open', open && viewing);
    if (!open) sliding = false;
  }
  // Slider value under the pointer, along the track (stops span 3px..72px of it)
  function sliderValueAt(px) {
    const r = slider.querySelector('.cslider__track').getBoundingClientRect();
    return (px - r.left - STOP_INSET) / STOP_SPAN;
  }
  // Is (px, py) on the menu or the slider?
  function onMenu(px, py) {
    const el = document.elementFromPoint(px, py);
    if (!el) return null;
    if (slider && slider.contains(el)) return slider;
    return menu.contains(el) || (back && back.contains(el)) || (view && view.contains(el)) ? el : null;
  }

  addEventListener('keydown', e => { if (e.key === 'Escape' && open) setMenu(false); });

  // Coming back to a page (browser back/forward restores it as it was left): menu closed, no animation
  addEventListener('pageshow', e => {
    if (!e.persisted || !open) return;
    const cards = [menu, slider, back, view].filter(Boolean);
    cards.forEach(c => (c.style.transition = 'none'));
    if (finePointer) setMenu(false);
    else { open = false; menu.classList.remove('is-open'); nav.setAttribute('aria-expanded', 'false'); }
    requestAnimationFrame(() => requestAnimationFrame(() => cards.forEach(c => (c.style.transition = ''))));
  });

  // Touch / coarse pointers: plain tap-to-toggle button, normal links
  if (!finePointer) {
    nav.addEventListener('click', () => {
      const r = nav.getBoundingClientRect();
      menu.style.left = `${Math.max(8, r.right - menu.offsetWidth)}px`;
      menu.style.top = `${r.bottom + 11}px`;
      open = !open;
      menu.classList.toggle('is-open', open);
      nav.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', e => {
      if (open && !nav.contains(e.target) && !menu.contains(e.target)) {
        open = false; menu.classList.remove('is-open'); nav.setAttribute('aria-expanded', 'false');
      }
    });
    return;
  }

  // Restore a stuck hamburger from the previous page
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
    if (s) {
      x = clamp(s.x, 24, innerWidth - 24); y = clamp(s.y, 24, innerHeight - 24);
      seen = true;
      setStuck(true);
    }
  } catch { /* ignore bad storage */ }
  if (!seen) nav.style.opacity = '0';

  // --- Follow the mouse (unless the menu is open or it's stuck) ---
  // A page link under the cursor: the hamburger parks just outside it where the
  // mouse came in, waits there, and eases back to the mouse when it leaves
  let hoverLink = null, park = null;
  function pageLinkAt(px, py) {
    const el = document.elementFromPoint(px, py);
    const a = el && el.closest('a[href], [data-cnav-avoid]'); // links, and anything that opts out (e.g. dev controls)
    return a && !menu.contains(a) && !(back && back.contains(a)) && !(view && view.contains(a)) ? a : null;
  }
  // Nearest point to (px, py) outside rect r, grown by the hamburger's radius plus a gap
  function outside(r, px, py) {
    const pad = 24 + 6;
    const l = r.left - pad, rt = r.right + pad, t = r.top - pad, b = r.bottom + pad;
    if (px <= l || px >= rt || py <= t || py >= b) return [px, py];
    const d = [px - l, rt - px, py - t, b - py];
    const i = d.indexOf(Math.min(...d));
    return i === 0 ? [l, py] : i === 1 ? [rt, py] : i === 2 ? [px, t] : [px, b];
  }
  // Round keep-out zones: an element with data-cnav-gap="20" keeps the hamburger's edge at least that
  // many px from it. Near one, the hamburger sits on the zone's edge, on the cursor's side, and slides
  // round it as the mouse moves
  function keepOut(px, py) {
    for (const el of document.querySelectorAll('[data-cnav-gap]')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const reach = Math.max(r.width, r.height) / 2 + 24 + (+el.dataset.cnavGap || 0);
      const d = Math.hypot(px - cx, py - cy);
      if (d < reach) return d < 0.5 ? [cx - reach, cy] : [cx + (px - cx) / d * reach, cy + (py - cy) / d * reach];
    }
    return null;
  }
  function updateLink() {
    const zone = keepOut(mx, my);
    if (zone) { hoverLink = null; park = zone; return; }
    const a = pageLinkAt(mx, my);
    if (a === hoverLink && !(park && !a)) return;
    hoverLink = a;
    park = a ? outside(a.getBoundingClientRect(), mx, my) : null;
  }

  addEventListener('pointermove', e => {
    mx = e.clientX; my = e.clientY;
    if (!seen) { seen = true; x = mx; y = my; nav.style.opacity = ''; }
    if (sliding) setSlider(sliderValueAt(mx), true);
    else if (open && farFromMenu(mx, my)) setMenu(false);
    updateLink();
  });
  // Is (px, py) more than CLOSE_DIST from the hamburger and every open card?
  function farFromMenu(px, py) {
    if (Math.hypot(px - x, py - y) <= 24 + CLOSE_DIST) return false;
    return [menu, slider, back, view].every(c => {
      if (!c || !c.classList.contains('is-open')) return true;
      const r = c.getBoundingClientRect();
      const dx = Math.max(r.left - px, 0, px - r.right), dy = Math.max(r.top - py, 0, py - r.bottom);
      return Math.hypot(dx, dy) > CLOSE_DIST;
    });
  }
  addEventListener('scroll', updateLink, { passive: true });
  document.addEventListener('pointerleave', () => { if (!stuck) { nav.style.opacity = '0'; seen = false; } });
  addEventListener('resize', () => {
    if (stuck) { x = clamp(x, 24, innerWidth - 24); y = clamp(y, 24, innerHeight - 24); save(); }
  });

  let overNav = false, last = performance.now();
  (function frame(now = performance.now()) {
    const dt = Math.min(64, now - last); last = now;
    if (!open && !stuck) {
      const [tx, ty] = park || [mx, my];
      // Same feel at any refresh rate
      const k = reduceMotion ? 1 : 1 - (1 - FOLLOW) ** (dt / 16.67);
      x += (tx - x) * k; y += (ty - y) * k;
    }
    nav.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    // Pointer cursor while the mouse is over the hamburger (it ignores pointer events while following)
    const over = seen && !open && Math.hypot(mx - x, my - y) <= 24;
    if (over !== overNav) { overNav = over; document.documentElement.classList.toggle('cnav-over', over); }
    requestAnimationFrame(frame);
  })();

  // --- Press ---
  // Click the hamburger: open the menu (it stays open; click an item, drag the slider,
  // or click anywhere else to close). Hold the hamburger 0.5s: stick it / unstick it.
  let pressing = false, pressStart = 0, holdTimer = 0, holdRaf = 0, held = false, swallowClick = false;

  function setProgress(p) { progress.style.strokeDashoffset = String(C * (1 - p)); }
  function stopRing() {
    cancelAnimationFrame(holdRaf);
    clearTimeout(holdTimer);
    nav.classList.remove('is-holding', 'is-bouncing');
    setProgress(0);
  }
  // A click (not a hold): the ring springs a quarter and back, from wherever the press had got
  // it to. Following the mouse it fills to a quarter and empties; stuck (full ring) it unwinds a
  // quarter and fills again.
  const easeOutCubic = t => 1 - (1 - t) ** 3;
  function bounceRing() {
    const from = 1 - parseFloat(progress.style.strokeDashoffset || C) / C;
    stopRing();
    if (reduceMotion) return;
    const REST = stuck ? 1 : 0, PEAK = stuck ? 0.75 : 0.25;
    const UP = 200, DOWN = 340, t0 = performance.now();
    nav.classList.add('is-bouncing');
    (function step(now) {
      const t = now - t0;
      if (t < UP) setProgress(from + (PEAK - from) * easeOutCubic(t / UP));
      else if (t < UP + DOWN) setProgress(PEAK + (REST - PEAK) * easeInOutQuart((t - UP) / DOWN));
      else { stopRing(); return; }
      holdRaf = requestAnimationFrame(step);
    })(t0);
  }
  const easeInOutQuart = t => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
  // Sticking: the ring fills. Unsticking: it starts full and unwinds.
  function tickRing() {
    const p = easeInOutQuart(Math.min(1, (performance.now() - pressStart) / HOLD_MS));
    setProgress(stuck ? 1 - p : p);
    holdRaf = requestAnimationFrame(tickRing);
  }

  // The dev tools (notes, layout editor) hide the hamburger; it mustn't take their clicks
  const toolsActive = e => document.documentElement.matches('.cn-noting, .ly-editing') || (e.target.closest && e.target.closest('.cn-ui'));

  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    swallowClick = false;
    if (toolsActive(e)) { if (open) setMenu(false); return; }

    if (open) {
      const t = onMenu(e.clientX, e.clientY);
      if (t && t === slider) {
        e.preventDefault();
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (el && el.closest('.cslider__toggle')) setSliderOff(!sliderOff, true); // picture button: images off / on
        else {
          if (sliderOff) setSliderOff(false, true); // pressing the slider while images are hidden brings them back
          sliding = true; setSlider(sliderValueAt(e.clientX), true);
        }
      } else if (!t) { setMenu(false); swallowClick = true; } // click outside closes
      return;                                                 // menu links click normally
    }

    // Only a press on the hamburger itself (it may trail the mouse, so test its circle)
    const onHamburger = stuck ? nav.contains(e.target) : Math.hypot(e.clientX - x, e.clientY - y) <= 24;
    if (!onHamburger) return;

    e.preventDefault(); // no text selection / drag ghost while holding
    pressing = true;
    held = false;
    pressStart = performance.now();
    nav.classList.add('is-holding');
    tickRing();
    holdTimer = setTimeout(() => {
      held = true;
      stopRing();
      setStuck(!stuck);
    }, HOLD_MS);
  });

  document.addEventListener('pointerup', () => {
    sliding = false;
    if (!pressing) return;
    pressing = false;
    if (!held) bounceRing(); else stopRing();
    swallowClick = true;           // the hamburger had this click, not what's beneath it
    if (!held) setMenu(true);      // a click, not a hold: open the menu
  });

  addEventListener('blur', () => { if (pressing) { pressing = false; stopRing(); } });
  document.addEventListener('contextmenu', e => { if (pressing || open) e.preventDefault(); });

  // Drop the click that follows a hamburger press or a click-outside-to-close
  document.addEventListener('click', e => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); }
  }, true);
})();
