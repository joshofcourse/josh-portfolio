// Load-in for the header name and intro text: every word rises from below, extremely warped (same
// noise as the link hover warp), fading up and settling flat, one word after another.
//
// Mark what animates with data-intro (they play in page order). The page's <head> hides them
// until this runs (html.intro-pending); coming back through history (the back button) skips the
// animation and just shows the text.
(() => {
  const PEAK = 140;      // warp at the start of each word (px of displacement)
  const DURATION = 2000; // each word's own rise
  const STAGGER = 50;    // ms between one word starting and the next
  const RISE = 80;       // px each word starts below its place

  const root = document.documentElement;
  const reveal = () => root.classList.remove('intro-pending');
  const targets = [...document.querySelectorAll('[data-intro]')];
  const act = window.navigation && navigation.activation;
  if (!targets.length || matchMedia('(prefers-reduced-motion: reduce)').matches || (act && act.navigationType === 'traverse')) return reveal();

  // Wrap every word (inside links too) in its own span
  const words = [];
  const walk = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) { walk(child); continue; }
      if (child.nodeType !== 3 || !child.textContent.trim()) continue;
      const frag = document.createDocumentFragment();
      for (const part of child.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const w = document.createElement('span');
        w.className = 'intro-word';
        w.textContent = part;
        frag.append(w); words.push(w);
      }
      child.replaceWith(frag);
    }
  };
  targets.forEach(walk);

  // One warp filter per word (its own noise seed, so the words ripple differently)
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = words.map((_, i) => `
    <filter id="intro-warp-${i}" x="-40%" y="-150%" width="180%" height="400%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.02 0.07" numOctaves="2" seed="${i + 3}" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="${PEAK}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`).join('');
  document.body.append(svg);
  const maps = [...svg.querySelectorAll('feDisplacementMap')];

  const easeOutQuint = t => 1 - (1 - t) ** 5;
  const set = (w, i, t) => {
    const e = easeOutQuint(t);
    maps[i].setAttribute('scale', (PEAK * (1 - e)).toFixed(2));
    w.style.opacity = easeOutQuint(Math.min(1, t / 0.6)).toFixed(3); // fully in by 60% of its rise
    w.style.transform = `translateY(${(RISE * (1 - e)).toFixed(2)}px)`;
  };
  words.forEach((w, i) => { w.style.filter = `url(#intro-warp-${i})`; set(w, i, 0); });
  reveal();

  const t0 = performance.now();
  (function tick(now) {
    let running = false;
    words.forEach((w, i) => {
      if (!w.style.filter) return; // already landed
      const t = Math.min(1, Math.max(0, (now - t0 - i * STAGGER) / DURATION));
      set(w, i, t);
      if (t < 1) running = true;
      else { w.style.filter = ''; w.style.opacity = ''; w.style.transform = ''; } // landed: crisp text
    });
    if (running) requestAnimationFrame(tick); else svg.remove();
  })(t0);
})();
