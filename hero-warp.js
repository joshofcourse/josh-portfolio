// Warp on the opening asset while it flies between pages: the same rippled noise as the text-link
// hover warp, but over the whole asset. It starts flat, peaks halfway through the flight and is
// flat again by the time the asset has settled on the new page.
//
// Loaded in <head> so the pagereveal listener exists before the new page's first frame (the
// transition is drawn by the page being arrived at). HeroWarp.run(viewTransition) also works
// for a same-page transition.
window.HeroWarp = (() => {
  const PEAK = 140;            // displacement in px at the halfway point ("drastic")
  const FREQ = '0.003 0.01';   // same stretched ripple as the link warp, sized for a large image
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disp = null;

  function filter() {
    if (disp) return disp;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    svg.innerHTML = `
      <filter id="hero-warp" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="${FREQ}" numOctaves="2" seed="3" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>
      </filter>`;
    document.body.append(svg);
    return (disp = svg.querySelector('feDisplacementMap'));
  }

  // The hero's flight, as the browser is running it (falls back to the CSS duration)
  const flight = () => document.getAnimations().find(a => a.effect && a.effect.pseudoElement === '::view-transition-group(hero)');

  // The element on this page that the flying asset lands on
  const landing = () => [...document.querySelectorAll('[style*="view-transition-name"]')]
    .find(el => el.style.viewTransitionName === 'hero');
  const isReady = el => el.tagName === 'IMG' ? el.complete && el.naturalWidth > 0 : el.readyState >= 2;

  // Chrome won't draw an SVG warp on the transition's own moving picture, so the warp goes on this
  // page's real asset instead: the browser draws that one live into the flight, filter included.
  // For the warp to be seen for the whole flight, the live copy takes over from the old page's
  // picture right at the start (only if it's already loaded; otherwise the old picture keeps
  // flying unwarped, as before, rather than showing an empty box).
  async function run(vt) {
    if (reduced || !vt) return;
    try { await vt.ready; } catch { return; } // transition skipped
    const el = landing();
    const anim = flight();
    if (!el || !anim) return; // no hero on this navigation
    const root = document.documentElement;
    const map = filter();
    const total = Number(anim.effect.getComputedTiming().endTime) || 800;
    let live = false, done = false, queued = false;
    const t0 = performance.now();
    const end = () => { done = true; el.style.filter = ''; map.setAttribute('scale', '0'); root.classList.remove('hero-live'); };
    vt.finished.finally(end);
    (function tick() {
      if (done) return;
      queued = false;
      // Progress from the flight's own clock, or elapsed time if that clock isn't moving
      const now = Math.max(Number(anim.currentTime) || 0, performance.now() - t0);
      const t = Math.min(1, now / total);
      // Take over as soon as the asset is drawable, if that's early enough to be worth it
      if (!live && t < 0.35 && isReady(el)) {
        live = true;
        root.classList.add('hero-live');
        el.style.filter = 'url(#hero-warp)';
      }
      map.setAttribute('scale', (PEAK * Math.sin(Math.PI * t) ** 2).toFixed(1)); // 0 → peak at 50% → 0
      if (t < 1 && !queued) { queued = true; const next = () => queued && tick(); requestAnimationFrame(next); setTimeout(next, 20); }
    })();
  }

  addEventListener('pagereveal', e => { if (e.viewTransition) run(e.viewTransition); });
  return { run };
})();
