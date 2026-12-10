// Load-in for the header name and intro text: every word rises from below, extremely warped (same
// noise as the link hover warp), fading up and settling flat, one word after another.
//
// Mark what animates with data-intro (they play in page order). The page's <head> hides them
// until this runs (html.intro-pending); coming back through history (the back button) skips the
// animation and just shows the text.
//
// The same load-in can be played later on anything: IntroIn.words(elements, opts) splits them into
// words first; IntroIn.items(elements, opts) moves each element whole, like a word;
// IntroIn.blocks(elements, opts) moves each whole too (images, videos), with a broader ripple sized
// for big pictures. opts: { delay, stagger } in ms.
window.IntroIn = (() => {
  const PEAK = 140;      // warp at the start of each word (px of displacement)
  const DURATION = 2000; // each word's own rise
  const STAGGER = 50;    // ms between one word starting and the next
  const RISE = 80;       // px each word starts below its place
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let runs = 0;          // keeps each run's filter ids apart

  // Wrap every word (inside links too) in its own span; words already wrapped are reused as they are
  function splitWords(targets) {
    const words = [], seen = new Set();
    const walk = node => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 1 && child.classList.contains('intro-word')) { if (!seen.has(child)) { seen.add(child); words.push(child); } continue; }
        if (child.nodeType === 1) { walk(child); continue; }
        if (child.nodeType !== 3 || !child.textContent.trim()) continue;
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const w = document.createElement('span');
          w.className = 'intro-word';
          w.textContent = part;
          frag.append(w); words.push(w); seen.add(w);
        }
        child.replaceWith(frag);
      }
    };
    // A target that is itself a word already wrapped is that word
    targets.forEach(t => t.classList.contains('intro-word') ? (seen.has(t) || (seen.add(t), words.push(t))) : walk(t));
    return words;
  }

  // Rise, fade and un-warp each element in turn. freq: the noise's ripple size; box: filter margin.
  function play(els, { delay = 0, stagger = STAGGER, duration = DURATION, rise = RISE, peak = PEAK,
    freq = '0.02 0.07', box = 'x="-40%" y="-150%" width="180%" height="400%"' } = {}) {
    if (!els.length) return;
    if (reduced) return;
    const run = runs++;
    // One warp filter per element (its own noise seed, so they ripple differently)
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    svg.innerHTML = els.map((_, i) => `
      <filter id="intro-warp-${run}-${i}" ${box} color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${i + 3}" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="${peak}" xChannelSelector="R" yChannelSelector="G"/>
      </filter>`).join('');
    document.body.append(svg);
    const maps = [...svg.querySelectorAll('feDisplacementMap')];

    const easeOutQuint = t => 1 - (1 - t) ** 5;
    const set = (el, i, t) => {
      const e = easeOutQuint(t);
      maps[i].setAttribute('scale', (peak * (1 - e)).toFixed(2));
      el.style.opacity = easeOutQuint(Math.min(1, t / 0.6)).toFixed(3); // fully in by 60% of its rise
      el.style.transform = `translateY(${(rise * (1 - e)).toFixed(2)}px)`;
    };
    els.forEach((el, i) => { el.style.filter = `url(#intro-warp-${run}-${i})`; set(el, i, 0); });

    const t0 = performance.now() + delay;
    (function tick(now) {
      let running = false;
      els.forEach((el, i) => {
        if (!el.style.filter) return; // already landed
        const t = Math.min(1, Math.max(0, (now - t0 - i * stagger) / duration));
        set(el, i, t);
        if (t < 1) running = true;
        else { el.style.filter = ''; el.style.opacity = ''; el.style.transform = ''; } // landed: crisp
      });
      if (running) requestAnimationFrame(tick); else svg.remove();
    })(performance.now());
  }

  const api = {
    words: (targets, opts) => play(splitWords([...targets]), opts),
    // Just the splitting: every word in these elements, each in its own span (text-drop.js)
    split: targets => splitWords([...targets]),
    // Elements moved whole with the word settings (a link that must keep its underline)
    items: (els, opts) => play([...els], opts),
    // Whole pictures: the same rise, with the broad ripple of the page-transition warp
    blocks: (els, opts) => play([...els], { stagger: 120, rise: 120, freq: '0.003 0.01',
      box: 'x="-15%" y="-15%" width="130%" height="130%"', ...opts }),
  };

  // On load: the page's data-intro text
  const root = document.documentElement;
  const reveal = () => root.classList.remove('intro-pending');
  const targets = [...document.querySelectorAll('[data-intro]')];
  const act = window.navigation && navigation.activation;
  if (!targets.length || reduced || (act && act.navigationType === 'traverse')) { reveal(); return api; }
  const words = splitWords(targets);
  // Behind the preloader (preload.js): hold the text back until it hands over, then play
  if (window.Preload && Preload.active) {
    words.forEach(w => { w.style.opacity = '0'; });
    reveal();
    api.intro = () => play(words);
    return api;
  }
  play(words);
  reveal();
  return api;
})();
