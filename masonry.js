// Masonry for the Work page grids. Each project's assets are dealt, in order, into whichever
// column is shortest, so every asset keeps its own shape and columns pack tightly.
// Half-width assets (layout admin ½): two in a row share one column slot side by side; a lone
// one sits on the left at half width.
//
// Masonry.build(grid, elements) lays out a grid the first time; Masonry.relayout() redoes every
// grid (after the column count or window width changes). Masonry.order(grid) / setOrder(grid, els)
// read and change the order of a grid's assets. Sizes come from each image's known
// width/height; a video counts as 16:9 until its real shape loads, then its grid is redone.
window.Masonry = (() => {
  const grids = new Map(); // grid -> { items: [{ el, half, ratio }], sig }

  const colsOf = grid => parseInt(getComputedStyle(grid).getPropertyValue('--cols'), 10) || 4;

  function tiles(items) {
    const out = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.half && items[i + 1] && items[i + 1].half) { out.push([it, items[i + 1]]); i++; }
      else out.push([it]);
    }
    return out;
  }

  function layout(grid) {
    const g = grids.get(grid);
    if (!g) return;
    const cols = colsOf(grid);
    const GAP = parseFloat(getComputedStyle(grid).getPropertyValue('--gap')) || 0;
    const colW = (grid.clientWidth - GAP * (cols - 1)) / cols;
    const halfW = (colW - GAP) / 2;
    const heights = new Array(cols).fill(0), assign = [];
    for (const t of tiles(g.items)) {
      const h = t.length === 2 || t[0].half ? Math.max(...t.map(it => it.ratio)) * halfW : t[0].ratio * colW;
      const c = heights.indexOf(Math.min(...heights));
      heights[c] += h + GAP;
      assign.push([c, t]);
    }
    // Nothing moved? Leave the DOM alone (moving a video pauses it)
    const sig = cols + '|' + assign.map(([c, t]) => c + ':' + t.length).join(',');
    if (sig === g.sig) return;
    g.sig = sig;

    const playing = g.items.filter(it => it.el.tagName === 'VIDEO' && !it.el.paused).map(it => it.el);
    const colEls = Array.from({ length: cols }, () => {
      const d = document.createElement('div');
      d.className = 'mason__col';
      return d;
    });
    for (const [c, t] of assign) {
      if (t.length === 1 && !t[0].half) { colEls[c].append(t[0].el); continue; }
      const pair = document.createElement('div');
      pair.className = 'mason__pair';
      pair.append(...t.map(it => it.el));
      colEls[c].append(pair);
    }
    grid.replaceChildren(...colEls);
    for (const v of playing) v.play().catch(() => {});
  }

  let queued = new Set(), raf = 0;
  const later = grid => {
    queued.add(grid);
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; const q = queued; queued = new Set(); q.forEach(layout); });
  };

  function build(grid, entries) {
    const items = entries.map(({ el, asset }) => {
      el.classList.add('project__asset');
      const it = { el, half: !!asset.half, ratio: asset.w && asset.h ? asset.h / asset.w : 9 / 16 };
      if (el.tagName === 'VIDEO') {
        el.addEventListener('loadedmetadata', () => {
          if (el.videoWidth) { it.ratio = el.videoHeight / el.videoWidth; later(grid); }
        }, { once: true });
      }
      return it;
    });
    grids.set(grid, { items, sig: '' });
    layout(grid);
  }

  // A grid's assets in their order, and a new order for them (work-drag.js)
  const order = grid => (grids.get(grid)?.items || []).map(it => it.el);
  function setOrder(grid, els) {
    const g = grids.get(grid);
    if (!g) return;
    const by = new Map(g.items.map(it => [it.el, it]));
    g.items = els.map(el => by.get(el)).filter(Boolean);
    g.sig = ''; // the order changed even if the column pattern didn't
    layout(grid);
  }

  const relayout = () => grids.forEach((_, grid) => layout(grid));
  let resizeTimer = 0;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 120); });

  return { build, relayout, order, setOrder };
})();
