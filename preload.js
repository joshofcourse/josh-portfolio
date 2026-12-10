// Work page preloader. On arriving at the site (or a reload) a stack of project thumbnails rises
// from the bottom of the screen to the middle, new ones laid on top as it moves (each at its
// own ratio, the earlier ones still showing round it). Once the whole page has loaded (MIN_MS at
// least, MAX_MS at most) the first project's opening image is laid on top and flies with a warp
// into its spot in the grid, while the other images on screen warp down into theirs and the intro
// text comes in. Not shown when coming back from a project or moving between the site's pages.
//
// Loaded after projects.js and before the grid is built, so the cover is there for the first paint.
window.Preload = (() => {
  const MIN_MS = 3000, MAX_MS = 12000; // hand-off: when the page has loaded, no sooner than MIN_MS, no later than MAX_MS
  const TILT = 5;        // each thumbnail lies at a random angle between -TILT and TILT degrees
  const LAYERS = 40;     // the most thumbnails kept in the stack (the oldest go)
  const GAP_MS = 1000;   // the first thumbnail rises alone this long before any more are laid
  const HOLD_MS = 320;   // then one every this long while it waits in the middle for the page
  const FLY_MS = 1100;   // the last thumbnail's flight into the grid
  const RISE_MS = 3000;  // the frame's drift up from below the screen to the middle (ease-in-out quint); the hand-off waits for it to finish
  const FADE_MS = 500;   // fading in at the start of the drift
  const BOX_W = () => Math.min(innerWidth * 0.26, 340), BOX_H = () => innerHeight * 0.46; // each thumbnail fits in this, at its own ratio
  const root = document.documentElement;
  const nav = performance.getEntriesByType('navigation')[0];
  const type = nav ? nav.type : 'navigate';
  let fromSite = false;
  try { fromSite = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch { /* no referrer */ }
  const show = window.PROJECTS && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    type !== 'back_forward' && (type === 'reload' || !fromSite);
  if (!show) return { active: false };

  root.classList.add('is-preloading');
  const css = document.createElement('style');
  css.textContent = `
    .preload { position: fixed; inset: 0; z-index: 2000; background: var(--bg); transition: background-color .5s ease; }
    .preload.is-leaving { background-color: transparent; pointer-events: none; }
    .preload__frame { position: fixed; left: 50%; top: 50%; width: 0; height: 0; visibility: hidden; }
    .preload__layer { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); display: block; object-fit: cover; }
    .preload__flyer { position: fixed; display: block; object-fit: cover; z-index: 1; }
    html.is-preloading .project__asset { opacity: 0; }`;
  document.head.append(css);

  // Each project's first asset, in project order: the one at the top of its grid (videos show their first frame)
  const thumbs = window.PROJECTS.map(p => p.assets.find(a => !a.hidden)).filter(Boolean);
  const ratioOf = new Map(thumbs.map(a => [a.src, a.w && a.h ? a.w / a.h : 0.8]));
  const isVideo = new Set(thumbs.filter(a => a.type === 'video').map(a => a.src));
  const cover = document.createElement('div');
  cover.className = 'preload';
  cover.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('div'); // the stack: a point in the middle of the screen, the layers centred on it
  frame.className = 'preload__frame';
  cover.append(frame);
  document.body.append(cover);

  // Lay one thumbnail on top of the stack, at its own ratio (as big as fits in the box)
  const showThumb = (src, ratio = ratioOf.get(src) || 0.8) => {
    const w = Math.min(BOX_W(), BOX_H() * ratio);
    let img;
    if (isVideo.has(src)) { // held still on its first frame
      img = document.createElement('video');
      img.muted = true; img.playsInline = true; img.preload = 'auto';
    } else img = new Image();
    img.className = 'preload__layer';
    img.src = src;
    img.style.width = w + 'px';
    img.style.height = w / ratio + 'px';
    const tilt = (Math.random() * 2 - 1) * TILT;
    img.style.transform = `translate(-50%, -50%) rotate(${tilt.toFixed(2)}deg)`;
    Object.assign(img.dataset, { w, h: w / ratio, tilt, src });
    frame.append(img);
    while (frame.children.length > LAYERS) frame.firstElementChild.remove();
    return img;
  };
  // Load them all (for a video, just enough to show its first frame); lay the ones that have arrived
  const ready = new Set();
  let rise = null; // the frame's drift up, started by the first thumbnail to arrive
  let risen; const rising = new Promise(r => { risen = r; }); // resolves as the drift starts
  const loads = thumbs.map(({ src }) => new Promise(done => {
    if (isVideo.has(src)) {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onloadeddata = () => { ready.add(src); done(); };
      v.onerror = done;
      v.src = src;
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => { ready.add(src); done(); }); };
    img.onerror = done;
    img.src = src;
  }));
  // Laying the thumbnails, paced by the drift: the first one starts the drift from below the
  // screen; after GAP_MS the rest are laid once the stack is on screen, one each time the drift
  // covers another share of the way still to go (one share per remaining project). So they come as the movement does (few as it eases in,
  // a rush through the middle, slowing as it settles), then one every HOLD_MS while it waits
  // Laid in project order, each project once before any repeats (one not loaded yet is skipped
  // for now and taken as soon as it has)
  let i = 0, laid = 0, enter = -1, lastLaid = 0, firstAt = 0, flashing = true;
  const unlaid = thumbs.map(a => a.src);
  const next = () => {
    let k = unlaid.findIndex(src => ready.has(src));
    let src;
    if (k >= 0) src = unlaid.splice(k, 1)[0];
    else { const all = thumbs.map(a => a.src).filter(x => ready.has(x)); src = all[i++ % all.length]; }
    showThumb(src);
    lastLaid = performance.now();
  };
  const quint = t => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2); // the drift's ease, to read its progress
  (function pace(now) {
    if (!flashing) return;
    requestAnimationFrame(pace);
    if (!ready.size) return;
    if (!rise) {
      next();
      firstAt = now;
      // The opening: up from below the bottom of the screen, fading in from transparent
      frame.style.visibility = 'visible';
      // Ease-in-out quint: eases off the bottom, speeds through, then slows to a stop in the middle
      rise = frame.animate([{ translate: `0 ${innerHeight}px` }, { translate: '0 0' }],
        { duration: RISE_MS, easing: 'cubic-bezier(.83, 0, .17, 1)', fill: 'forwards' });
      frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'cubic-bezier(.25, 1, .5, 1)', fill: 'forwards' });
      risen();
      return;
    }
    const p = quint(Math.min(1, (rise.currentTime || 0) / RISE_MS));
    if (now - firstAt < GAP_MS) return; // the first one alone for a moment
    if (p >= 1) { if (now - lastLaid >= HOLD_MS) next(); return; }
    if (enter < 0) {
      if (frame.lastElementChild.getBoundingClientRect().top >= innerHeight) return; // still below the screen
      enter = p;
    }
    const due = Math.floor((p - enter) / (1 - enter) * (thumbs.length - 1)); // every other project's, once
    while (laid < due) { laid++; next(); }
  })(performance.now());

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const t0 = performance.now();
  // Hand over once the whole page has loaded (its window load event) and the stack has finished its
  // drift to the middle, MIN_MS at the least; MAX_MS at the most, so a slow file can't hold the page
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise(r => addEventListener('load', r, { once: true }));
  const drifted = rising.then(() => rise.finished.catch(() => {}));
  const done = Promise.race([Promise.all([loaded, Promise.all(loads), wait(MIN_MS), drifted]), wait(MAX_MS)]);

  // The warp for the flight: rippled noise that peaks halfway and is flat on landing
  const NS = 'http://www.w3.org/2000/svg';
  function warpFilter() {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    svg.innerHTML = `<filter id="preload-warp" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.004 0.012" numOctaves="2" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    document.body.append(svg);
    return { svg, map: svg.querySelector('feDisplacementMap') };
  }

  // finish(target, others, intro): called by the page once its grid is built
  async function finish(target, others, intro) {
    await done;
    flashing = false;
    // Any project not in the stack yet goes on now, so every project has its thumbnail in it
    unlaid.filter(src => ready.has(src)).forEach(src => showThumb(src));
    // The last thumbnail laid on the stack is the one that flies: the opening image of the target
    let top = frame.lastElementChild;
    if (target && target.dataset.src) {
      const r = target.getBoundingClientRect();
      top = showThumb(target.dataset.src, r.width && r.height ? r.width / r.height : undefined);
      if (top.decode) await top.decode().catch(() => {});
    }
    frame.style.visibility = 'visible';
    await wait(Math.max(0, 120 - (performance.now() - t0) % 120)); // let it sit for a beat
    root.classList.remove('is-preloading');
    others.forEach(el => { el.style.opacity = '0'; });
    if (target) target.style.opacity = '0';
    cover.classList.add('is-leaving');
    // Every thumbnail in the stack flies at once from where it lies to its project's image in the
    // grid (most of them further down the page, so they sweep down off the screen), warping on the
    // way and straightening as they land. The top one is the opening image on screen.
    // (one per project: the top-most of each thumbnail flies, its copies further down the stack fade)
    const layers = [...frame.children], seenSrc = new Set();
    const flying = new Set(layers.slice().reverse().filter(l => !seenSrc.has(l.dataset.src) && seenSrc.add(l.dataset.src)));
    const spotOf = new Map(); // src → that image in the grid
    document.querySelectorAll('.project__asset[data-src]').forEach(el => { if (!spotOf.has(el.dataset.src)) spotOf.set(el.dataset.src, el); });
    const flights = layers.map(layer => {
      const spot = !flying.has(layer) ? null : layer === top && target ? target : spotOf.get(layer.dataset.src);
      // (measured by its centre: a tilted image's box is bigger than the image)
      const box = layer.getBoundingClientRect(), w0 = +layer.dataset.w, h0 = +layer.dataset.h;
      const from = { left: box.left + box.width / 2 - w0 / 2, top: box.top + box.height / 2 - h0 / 2, width: w0, height: h0 };
      return { layer, spot, from, to: spot ? spot.getBoundingClientRect() : null, tilt: +layer.dataset.tilt || 0 };
    });
    // Images on screen that a thumbnail lands on wait for it; the rest warp down into their spots
    const landing = new Set(flights.map(f => f.spot).filter(Boolean));
    landing.forEach(el => { el.style.opacity = '0'; });
    const rest = others.filter(el => !landing.has(el));
    intro && intro();
    if (window.IntroIn) IntroIn.blocks(rest, { rise: -160, stagger: 70, delay: 220, peak: 90 });
    else rest.forEach(el => { el.style.opacity = ''; });
    others.filter(el => landing.has(el)).forEach(el => { el.style.filter = ''; });
    const { svg, map } = warpFilter();
    for (const f of flights) {
      f.layer.className = 'preload__flyer';
      Object.assign(f.layer.style, { left: f.from.left + 'px', top: f.from.top + 'px', transform: `rotate(${f.tilt}deg)`, filter: 'url(#preload-warp)' });
      if (!f.to) f.layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FLY_MS / 2, fill: 'forwards' }); // no spot: just fades
      cover.append(f.layer);
    }
    frame.remove();
    const ease = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2); // ease in-out cubic
    await new Promise(resolve => {
      let s = null; // the clock starts on the first frame drawn (that first frame can be slow)
      requestAnimationFrame(function tick(now) {
        if (s === null) s = now;
        const t = Math.min(1, (now - s) / FLY_MS), e = ease(t);
        const lerp = (a, b) => a + (b - a) * e;
        for (const { layer, from, to, tilt } of flights) {
          if (!to) continue;
          layer.style.left = lerp(from.left, to.left) + 'px';
          layer.style.top = lerp(from.top, to.top) + 'px';
          layer.style.width = lerp(from.width, to.width) + 'px';
          layer.style.height = lerp(from.height, to.height) + 'px';
          layer.style.transform = `rotate(${lerp(tilt, 0).toFixed(3)}deg)`; // straightens as it lands
        }
        map.setAttribute('scale', (140 * Math.sin(Math.PI * t)).toFixed(1));
        if (t < 1) requestAnimationFrame(tick); else resolve();
      });
    });
    svg.remove();
    landing.forEach(el => { el.style.opacity = ''; });
    if (target) target.style.opacity = '';
    cover.remove();
    css.textContent = css.textContent.replace(/html\.is-preloading[^}]*}/g, '');
  }

  return { active: true, finish };
})();
