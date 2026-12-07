// Hover warp for every text-only link on the page (no image, video or icon inside; never the
// popup menus or notes tool). Only the text right around the mouse is warped, like a liquid lens
// that follows the pointer across the word; the rest of the link stays crisp. The ripple itself
// is still (it doesn't wobble); it only moves because the mouse does.
//
// How: a fixed noise field (feTurbulence) is masked by a soft round spot (feImage) placed under
// the mouse, and that masked noise drives an feDisplacementMap. Moving the spot is just new x/y.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const WARP = 0.3;     // displacement at the centre of the spot, as a share of font size
  const RADIUS = 1.1;   // spot radius, as a share of font size
  const REF = 80;       // ripple size is tuned for 80px text and scaled to the link's size
  const FOLLOW = 0.35;  // how quickly the spot catches up with the mouse (1 = instantly)

  // Soft round spot: white in the middle fading to black, drawn once
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, v = Math.round(255 * (1 - t * t * (3 - 2 * t))); // smoothstep falloff
    grad.addColorStop(t, `rgb(${v},${v},${v})`);
  }
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `
    <filter id="link-warp" x="-10%" y="-40%" width="120%" height="180%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.012 0.04" numOctaves="2" seed="3" result="noise0"/>
      <feColorMatrix in="noise0" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1" result="noise"/>
      <feFlood flood-color="#000" result="black"/>
      <feImage preserveAspectRatio="none" result="spot0"/>
      <feComposite in="spot0" in2="black" operator="over" result="spot"/>
      <!-- noise inside the spot, neutral grey (no movement) outside it: spot*(noise - 0.5) + 0.5 -->
      <feComposite in="noise" in2="spot" operator="arithmetic" k1="1" k2="0" k3="-0.5" k4="0.5" result="field"/>
      <feDisplacementMap in="SourceGraphic" in2="field" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`;
  document.body.append(svg);
  const turb = svg.querySelector('feTurbulence'), spot = svg.querySelector('feImage'), disp = svg.querySelector('feDisplacementMap');
  spot.setAttribute('href', cv.toDataURL());

  const isTextLink = a => a && !a.closest('.cn-ui, .cnav, .cmenu, .cslider, .cback, .cview') && !a.querySelector('img, video, svg, picture, canvas') && a.textContent.trim();
  const linkAt = el => { const a = el && el.closest && el.closest('a[href]'); return isTextLink(a) ? a : null; };

  let el = null, amt = 0, target = 0, raf = 0, size = REF;
  let mx = 0, my = 0, sx = 0, sy = 0; // mouse and spot, in the link's own coordinates

  function tick() {
    amt += (target - amt) * 0.2;
    sx += (mx - sx) * FOLLOW; sy += (my - sy) * FOLLOW;
    const r = RADIUS * size;
    spot.setAttribute('x', (sx - r).toFixed(1)); spot.setAttribute('y', (sy - r).toFixed(1));
    spot.setAttribute('width', (2 * r).toFixed(1)); spot.setAttribute('height', (2 * r).toFixed(1));
    disp.setAttribute('scale', (amt * WARP * size).toFixed(2));
    const settled = Math.abs(mx - sx) < 0.3 && Math.abs(my - sy) < 0.3 && Math.abs(target - amt) < 0.01;
    if (target === 0 && amt < 0.01) {
      el?.classList.remove('is-warping');
      el = null; raf = 0; amt = 0;
      return;
    }
    raf = settled ? 0 : requestAnimationFrame(tick); // nothing to redraw while the mouse rests
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  function track(e) {
    const b = el.getBoundingClientRect();
    mx = e.clientX - b.left; my = e.clientY - b.top;
  }

  document.addEventListener('pointerover', e => {
    const a = linkAt(e.target);
    if (!a || (a === el && target === 1)) return;
    if (el && el !== a) { el.classList.remove('is-warping'); amt = 0; }
    const fresh = el !== a;
    el = a; target = 1;
    size = parseFloat(getComputedStyle(a).fontSize) || REF;
    const k = REF / size;
    turb.setAttribute('baseFrequency', `${(0.012 * k).toFixed(4)} ${(0.04 * k).toFixed(4)}`);
    track(e);
    if (fresh) { sx = mx; sy = my; } // start the spot right under the mouse
    a.classList.add('is-warping');
    kick();
  });
  document.addEventListener('pointermove', e => {
    if (!el || target === 0) return;
    track(e);
    kick();
  });
  document.addEventListener('pointerout', e => {
    const a = linkAt(e.target);
    if (a && a === el && !a.contains(e.relatedTarget)) { target = 0; kick(); }
  });
})();
