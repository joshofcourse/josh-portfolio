// Shared helpers for rendering project assets
window.Media = (() => {
  // Videos only play while on screen
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        for (const e of entries) {
          if (e.isIntersecting) e.target.play().catch(() => {});
          else e.target.pause();
        }
      }, { rootMargin: '200px' })
    : null;

  // If a file fails to load (a dropped connection, a busy host), try again a few times with a
  // growing wait. The query string makes the browser fetch afresh instead of reusing the failure.
  const RETRIES = 4;
  function retry(node, src) {
    let tries = 0;
    node.addEventListener('error', () => {
      if (tries >= RETRIES) return;
      const n = ++tries;
      setTimeout(() => {
        node.src = `${src}${src.includes('?') ? '&' : '?'}retry=${n}`;
        if (node.tagName === 'VIDEO') node.load();
      }, 400 * 2 ** (n - 1));
    });
  }

  function el(asset, alt) {
    if (asset.type === 'video') {
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true;
      v.preload = 'metadata';
      if (asset.w && asset.h) { v.width = asset.w; v.height = asset.h; } // reserve the right shape before it loads
      retry(v, asset.src);
      v.src = asset.src;
      v.setAttribute('aria-label', alt);
      if (io) io.observe(v); else v.autoplay = true;
      return v;
    }
    const img = new Image();
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = alt;
    if (asset.w && asset.h) { img.width = asset.w; img.height = asset.h; } // reserve the right ratio before load
    retry(img, asset.src);
    img.src = asset.src;
    return img;
  }

  const href = p => `project.html?p=${encodeURIComponent(p.slug)}`;

  return { el, href };
})();
