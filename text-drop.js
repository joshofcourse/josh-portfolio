// Work page: the black circle top right drops the text. Every letter on screen (not the nav) falls
// on its own to the bottom of the window under gravity, bouncing a little and piling up, and stays
// there, fixed to the bottom of the window as the page scrolls, until the page is reloaded. After
// PAUSE the page's text comes back in the other typeface (Neue Montreal ↔ Editorial New), rising in
// with the warp. Each click drops the text again onto the pile, alternating typefaces.
//
// Physics by Matter.js (loaded from the jsDelivr CDN the first time the circle is clicked).
(() => {
  const button = document.querySelector('.text-drop');
  if (!button || !window.IntroIn) return;
  const root = document.documentElement;
  const MATTER = 'https://cdn.jsdelivr.net/npm/matter-js@0.20.0/build/matter.min.js';
  const PAUSE = 2000; // ms with no text on the page before the new text comes in
  // Text that never falls: the nav, dev tools, the circle itself, the pile, and hidden things
  const SKIP = '.cnav, .cmenu, .cslider, .cback, .cview, .cn-ui, .ly-ui, .text-drop, .text-fall, script, style, noscript, svg, .page-title, .list-preview, [aria-hidden="true"]';

  const css = document.createElement('style');
  css.textContent = `
    .text-fall { position: fixed; inset: 0; z-index: 880; overflow: hidden; pointer-events: none; }
    .text-fall__word { position: absolute; left: 0; top: 0; white-space: nowrap; will-change: transform; }`;
  document.head.append(css);

  let matter = null;
  const loadMatter = () => matter || (matter = new Promise((ok, fail) => {
    if (window.Matter) return ok(window.Matter);
    const s = document.createElement('script');
    s.src = MATTER;
    s.onload = () => ok(window.Matter);
    s.onerror = fail;
    document.head.append(s);
  }));

  // ---- The world: a floor along the bottom of the window and a wall each side ----
  let world = null;
  function makeWorld(M) {
    const engine = M.Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.2;
    const wall = { isStatic: true, friction: 0.6 };
    const floor = M.Bodies.rectangle(0, 0, 1, 1, wall), left = M.Bodies.rectangle(0, 0, 1, 1, wall), right = M.Bodies.rectangle(0, 0, 1, 1, wall);
    M.Composite.add(engine.world, [floor, left, right]);
    const layer = document.createElement('div');
    layer.className = 'text-fall';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
    const pieces = []; // { body, el, w, h }
    // The walls fit the window; resizing moves them (and wakes the pile so it settles again)
    const fit = () => {
      const W = innerWidth, H = innerHeight, T = 200;
      const place = (b, x, y, w, h) => { M.Body.setPosition(b, { x, y }); M.Body.setVertices(b, M.Vertices.fromPath(`0 0 ${w} 0 ${w} ${h} 0 ${h}`)); M.Body.setPosition(b, { x, y }); };
      place(floor, W / 2, H + T / 2, W + 2 * T, T);
      place(left, -T / 2, H / 2 - H, T, H * 4);
      place(right, W + T / 2, H / 2 - H, T, H * 4);
      pieces.forEach(p => M.Sleeping.set(p.body, false));
    };
    fit();
    addEventListener('resize', fit);
    // Each step, every word's element follows its body
    M.Events.on(engine, 'afterUpdate', () => {
      for (const p of pieces) {
        if (p.body.isSleeping && p.drawn) continue;
        const { x, y } = p.body.position;
        p.el.style.transform = `translate(${(x - p.w / 2).toFixed(1)}px, ${(y - p.h / 2).toFixed(1)}px) rotate(${p.body.angle.toFixed(4)}rad)`;
        p.drawn = true;
      }
    });
    M.Runner.run(M.Runner.create(), engine);
    return { M, engine, layer, pieces };
  }

  // ---- The text ----
  // Every element holding text of its own, outside the nav and the rest of SKIP
  function textBlocks() {
    const blocks = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.textContent.trim() && !n.parentElement.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
    });
    while (walker.nextNode()) blocks.add(walker.currentNode.parentElement);
    return [...blocks];
  }
  const onScreen = r => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;

  let busy = false; // a drop and its pause, start to finish: clicks in between are ignored
  async function drop() {
    if (busy) return;
    busy = true;
    let M;
    try { M = await loadMatter(); } catch { busy = false; return; } // offline: the circle does nothing
    if (!world) world = makeWorld(M);
    const words = IntroIn.split(textBlocks());
    const shown = words.filter(w => {
      const r = w.getBoundingClientRect(), cs = getComputedStyle(w);
      return onScreen(r) && cs.visibility !== 'hidden' && +cs.opacity > 0;
    });
    // Every letter on screen falls on its own: copied into the pile where it is now, given a body
    const falling = [], range = document.createRange();
    for (const w of shown) {
      const cs = getComputedStyle(w), text = w.firstChild;
      if (!text || text.nodeType !== 3) continue;
      const chars = [...text.textContent]; // whole characters, accents and emoji included
      let at = 0;
      for (const ch of chars) {
        range.setStart(text, at); range.setEnd(text, at += ch.length);
        if (!ch.trim()) continue;
        const r = range.getBoundingClientRect();
        if (!onScreen(r)) continue;
        const el = document.createElement('span');
        el.className = 'text-fall__word';
        el.textContent = ch;
        Object.assign(el.style, {
          font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} / ${r.height}px ${cs.fontFamily}`,
          color: cs.color, width: r.width + 'px', height: r.height + 'px', textAlign: 'center',
          transform: `translate(${r.left}px, ${r.top}px)`,
        });
        world.layer.append(el);
        const body = M.Bodies.rectangle(r.left + r.width / 2, r.top + r.height / 2, Math.max(2, r.width * 0.9), r.height * 0.78, {
          restitution: 0.3, friction: 0.5, frictionAir: 0.012, density: 0.002,
          chamfer: { radius: Math.min(r.width, r.height) * 0.15 },
        });
        // A nudge each, so they tumble rather than drop as one sheet
        M.Body.setVelocity(body, { x: (Math.random() - 0.5) * 1.5, y: Math.random() * -1.5 });
        M.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.08);
        falling.push(body);
        world.pieces.push({ body, el, w: r.width, h: r.height });
      }
    }
    M.Composite.add(world.engine.world, falling);
    // The page is left without its text for a moment…
    // (clearing the filter stops any rise still running on it: intro-in.js skips words without one)
    shown.forEach(w => { w.style.filter = ''; w.style.transform = ''; w.style.opacity = '0'; });
    await new Promise(r => setTimeout(r, PAUSE));
    // …then it comes back in the other typeface, rising in with the warp
    // (remembered for this tab: every other page opens in the same typeface)
    sessionStorage.setItem('font', root.classList.toggle('is-serif') ? 'serif' : 'sans');
    if (window.Masonry) Masonry.relayout();
    const back = words.filter(w => onScreen(w.getBoundingClientRect()));
    words.forEach(w => { if (!back.includes(w)) w.style.opacity = ''; }); // scrolled away meanwhile: just there
    IntroIn.items(back, { stagger: 12 });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) back.forEach(w => { w.style.opacity = ''; });
    busy = false;
  }
  button.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (busy) return;
    button.classList.toggle('is-square'); // circle ↔ square with each drop
    drop();
  });
})();
