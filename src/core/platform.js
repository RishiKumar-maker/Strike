/** Screen wake lock during play, friendly errors, WebGL context loss, service worker. */
export function createWakeLock(nav = globalThis.navigator, doc = globalThis.document) {
  let lock = null, wanted = false, asking = false;
  async function sync() {
    if (wanted && !lock && !asking && nav?.wakeLock && doc.visibilityState === 'visible') {
      asking = true;
      try { lock = await nav.wakeLock.request('screen'); lock.addEventListener?.('release', () => { lock = null; }); } catch { lock = null; }
      asking = false;
    }
    if (!wanted && lock) { const l = lock; lock = null; l.release?.()?.catch?.(() => {}); }
  }
  doc?.addEventListener?.('visibilitychange', sync);
  return (on) => { wanted = on; return sync(); };
}

export function showError(title, text) {
  document.getElementById('fatal')?.remove();
  const box = document.createElement('div');
  box.id = 'fatal';
  box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#141a26;color:#fff;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;padding:24px;text-align:center;font:16px sans-serif';
  const h = document.createElement('h2'), p = document.createElement('p'), b = document.createElement('button');
  h.textContent = title; p.textContent = text; b.textContent = 'Back to menu'; b.style.padding = '10px 18px';
  b.addEventListener('click', () => location.assign(location.pathname));
  box.append(h, p, b);
  document.body.append(box);
}

export function watchContext(canvas) {
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); showError('Graphics stopped', 'Your device reset the graphics. Go back to the menu to start again; lower the quality in Settings if it keeps happening.'); });
  canvas.addEventListener('webglcontextrestored', () => document.getElementById('fatal')?.remove());
}

export function registerServiceWorker(nav = globalThis.navigator, loc = globalThis.location) {
  if (!nav?.serviceWorker || !(loc.protocol === 'https:' || loc.hostname === 'localhost')) return false;
  nav.serviceWorker.register('./sw.js').catch((e) => console.warn('[sw]', e.message));
  return true;
}
