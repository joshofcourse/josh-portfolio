// Melt: the bottom 15% of the screen is goo. One fixed overlay sits over that band and warps
// whatever is behind it (images, videos, text) with an SVG displacement filter used as a
// backdrop-filter: content is stretched down and rippled with vertical waves, sways left and
// right, and fans outward from the centre, as if it's being dragged out toward you. Above the band, nothing changes.
//
// The displacement map is redrawn ~30 times a second, so the goo keeps moving. It only ever pulls
// pixels down from higher up in the band (never folds them back), so the warp blends seamlessly
// into the untouched page above.
//
// Browser support: Chrome / Edge. Where SVG backdrop filters aren't supported (Safari) the
// overlay isn't added and the page is simply normal.
//
// Settings: DEFAULTS below, changeable live with Melt.set({...}) (see melt-controls.js).
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!CSS.supports('backdrop-filter', 'url(#x)') || /^((?!chrome|android).)*safari/i.test(navigator.userAgent)) return;

  const DEFAULTS = {
    band: 0.12,      // bottom fraction of the viewport that melts
    goo: 0.08,       // stretch: how far the bottom is pulled down, as a share of the most the band allows
    ramp: 0.61,      // bend: share of the band spent curving into the melt (0 = sharp corner, 1 = all curve)
    waveAmp: 25,     // vertical waves: how far edges ripple side to side at the bottom (px)
    waveLen: 251,    // ...distance between ripples, top to bottom (px)
    waveSpeed: 0,    // ...ripples per second travelling down (0 = still)
    sway: 0,         // lean left/right at the bottom edge (px)
    swaySpeed: 0,    // sways per second
    spread: 0,       // dragged out toward you: how much the bottom fans outward
  };
  const STORE = 'melt-overlay';
  const P = { ...DEFAULTS };
  try { Object.assign(P, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* ignore */ }

  // --- Overlay + filter ---
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `
    <filter id="melt" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feImage preserveAspectRatio="none" result="field"/>
      <feDisplacementMap in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
  const filter = svg.querySelector('filter'), image = svg.querySelector('feImage'), disp = svg.querySelector('feDisplacementMap');

  const overlay = document.createElement('div');
  overlay.className = 'melt';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:50;pointer-events:none;backdrop-filter:url(#melt)';
  document.body.append(svg, overlay);

  // --- Displacement map: R = sideways, G = down; 128 = still ---
  const MW = 256, MH = 160;
  const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
  const cx2d = cv.getContext('2d'), img = cx2d.createImageData(MW, MH);
  const sway = new Float32Array(MW), fr = new Float32Array(MH);

  function draw(time) {
    const W = document.documentElement.clientWidth, H = Math.max(1, Math.round(innerHeight * P.band));
    const cx = W / 2;
    // Bend: the melt's slope eases in (smoothstep) over the first `ramp` of the band, then runs
    // straight. F is that slope integrated, so edges curve into the slant instead of kinking.
    // Its slope never exceeds 1, so pulling by goo·H·F never folds the image.
    const sb = Math.min(1, Math.max(0.001, P.ramp));
    const F = t => t < sb ? sb * ((t / sb) ** 3 - 0.5 * (t / sb) ** 4) : sb * 0.5 + (t - sb);
    const F1 = F(1);
    const A = P.goo * H;
    const maxDx = cx * (1 - 1 / (1 + Math.max(0, P.spread))) + Math.abs(P.sway) + Math.abs(P.waveAmp);
    const S = 2 * Math.max(A, maxDx) + 2;

    for (let i = 0; i < MW; i++) {
      const x = i / (MW - 1) * W;
      sway[i] = P.sway * Math.sin(time * P.swaySpeed * 6.2832 + x * 0.0012);
    }
    for (let j = 0; j < MH; j++) fr[j] = F(j / (MH - 1));

    const d = img.data, phase = time * P.waveSpeed * 6.2832;
    for (let j = 0; j < MH; j++) {
      const f = fr[j], fx = f / F1, y = j / (MH - 1) * H; // fx: same bend, reaching full strength at the bottom
      const dy = -A * f;                                 // stretch: pulled down evenly, no drips
      for (let i = 0; i < MW; i++) {
        const x = i / (MW - 1) * W;
        // Vertical waves: each row shifts sideways, so upright edges ripple as they run down
        const wave = P.waveAmp * fx * Math.sin(6.2832 * y / Math.max(4, P.waveLen) - phase + x * 0.0015);
        const dx = (cx + (x - cx) / (1 + P.spread * fx) - sway[i] * fx - wave) - x; // fan out + sway + ripple
        const o = (j * MW + i) * 4;
        d[o] = 255 * (dx / S + 0.5);
        d[o + 1] = 255 * (dy / S + 0.5);
        d[o + 3] = 255;
      }
    }
    cx2d.putImageData(img, 0, 0);

    overlay.style.height = `${H}px`;
    for (const el of [filter, image]) { el.setAttribute('x', 0); el.setAttribute('y', 0); el.setAttribute('width', W); el.setAttribute('height', H); }
    disp.setAttribute('scale', S.toFixed(1));
    image.setAttribute('href', cv.toDataURL());
  }

  // ~30fps is plenty for slow goo
  let last = 0, drawn = null;
  const t0 = performance.now();
  (function loop(now) {
    // Redraw ~30fps while something animates; otherwise only when the settings or size change
    const moving = P.waveSpeed || (P.sway && P.swaySpeed);
    const key = moving ? '' : JSON.stringify(P) + innerWidth + 'x' + innerHeight;
    if (!document.hidden && now - last > 33 && (moving || key !== drawn)) { last = now; drawn = key; draw((now - t0) / 1000); }
    requestAnimationFrame(loop);
  })(t0);

  window.Melt = {
    DEFAULTS,
    get: () => ({ ...P }),
    set(changes) { Object.assign(P, changes); localStorage.setItem(STORE, JSON.stringify(P)); },
    reset() { Object.assign(P, DEFAULTS); localStorage.removeItem(STORE); },
  };
})();
