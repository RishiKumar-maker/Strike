import { device, isLandscape } from '../core/device.js';
import { STATE, getState, setState } from '../core/appstate.js';

const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const fsSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

/**
 * "Rotate your device" overlay (phones/tablets in portrait) and a fullscreen toggle button.
 * Call once after the DOM exists. The fullscreen button is hidden where the API is missing (e.g. iPhone Safari).
 */
export function initScreen() {
  const rot = document.createElement('div');
  rot.id = 'rotate-overlay';
  rot.hidden = true;
  rot.innerHTML = '<div class="phone"></div><p>Rotate your device to landscape</p>';
  document.body.appendChild(rot);

  function checkOrientation() {
    const block = device.isMobile && !isLandscape();
    rot.hidden = !block;
    if (block && getState() === STATE.PLAY) setState(STATE.PAUSE, 'portrait');
  }
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', checkOrientation);
  checkOrientation();

  if (!fsSupported()) return;
  const btn = document.createElement('button');
  btn.id = 'fs-btn';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Toggle fullscreen');
  document.body.appendChild(btn);
  const sync = () => { btn.textContent = fsElement() ? '✕' : '⛶'; };
  btn.addEventListener('click', async () => {
    try {
      if (fsElement()) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const root = document.documentElement;
        await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
        try { await screen.orientation.lock('landscape'); } catch (e) { /* not supported: fine */ }
      }
    } catch (e) { console.warn('[screen] fullscreen failed:', e.message || e); }
  });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  sync();
}
