import { audio } from './audio/audio.js';
import { createWakeLock, showError as showFatal, watchContext, registerServiceWorker } from './core/platform.js';
import { createGraphics, createDynamicResolution, pickTier, TIERS } from './core/graphics.js';
import * as THREE from 'three';
import { GAME_TITLE } from './config.js';
import { BUILD } from './build.js';
import { STATE, getState, setState, onState } from './core/appstate.js';
import { device, readGpu } from './core/device.js';
import { initDebug } from './ui/debug.js';
import { initScreen } from './ui/screen.js';
import { initMenu } from './ui/menu.js';
import { createBackdrop } from './ui/backdrop.js';
import { getSettings, onSettings } from './core/storage.js';
import { createInput } from './input/input.js';
import { createKbm } from './input/kbm.js';
import { createTouch } from './input/touch.js';

/** The browser names only the screen that failed; find the file behind it that cannot be fetched. */
async function brokenFile(url, seen = new Set()) {
  if (seen.has(url.href)) return null;
  seen.add(url.href);
  let res;
  try { res = await fetch(url, { cache: 'no-store' }); } catch { return url.href; }
  if (!res.ok) return `${url.href} (${res.status})`;
  if (url.origin !== location.origin) return null;
  const map = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
  for (const [, spec] of (await res.text()).matchAll(/^\s*(?:import|export)\s[^;'"]*?from\s*['"]([^'"]+)['"]/gm)) {
    const next = spec.startsWith('.') ? new URL(spec, url) : map[spec] ? new URL(map[spec])
      : spec.startsWith('three/addons/') ? new URL(map['three/addons/'] + spec.slice(13)) : null;
    const bad = next && await brokenFile(next, seen);
    if (bad) return bad;
  }
  return null;
}
import { createGamepad } from './input/gamepad.js';

const canvas = document.getElementById('game');
const bootMsg = document.getElementById('boot-msg');
const tag = document.getElementById('build-tag');
const dbg = initDebug(); // first, so early errors are captured (only active with ?debug=1)

/** Show a blocking message (also stops the index.html load-timeout from overwriting it). */
function showError(text) {
  window.__booted = true;
  bootMsg.hidden = false;
  bootMsg.className = 'error';
  bootMsg.textContent = text;
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}

function boot() {
  if (!hasWebGL()) { showError('WebGL is not available in this browser or device.'); return; }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  readGpu(renderer.getContext());
  console.info('[SiteStrike]', BUILD, device);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showError('Graphics context lost. Reload the page.');
  });

  const backdrop = createBackdrop();
  const menu = initMenu({ engine: `three.js r${THREE.REVISION}` });

  // Input (P2.1): every controller feeds one PlayerCommand. ?input=1 opens the dev input test room.
  const input = createInput();
  const kbm = createKbm({
    canvas,
    onLock: () => { if (getState() === STATE.PAUSE) setState(STATE.PLAY, 'lock'); },
    onUnlock: () => { if (getState() === STATE.PLAY) setState(STATE.PAUSE, 'unlock'); }, // Esc / tab switch → pause
    onLockError: (e) => console.warn('[kbm] pointer lock failed:', e && e.message),
  });
  const uiAction = (id, down) => { if (id === 'pause' && down && getState() === STATE.PLAY) setState(STATE.PAUSE, 'ui'); window.dispatchEvent(new window.CustomEvent('uiaction', { detail: { id, down } })); };
  const touch = createTouch({ onAction: uiAction });
  const pad = createGamepad({ onAction: uiAction });
  input.addSource(kbm);
  input.addSource(touch);
  input.addSource(pad);
  let lastPointerType = 'mouse', pausedAt = 0;
  document.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType; }, true);
  let view = backdrop, test = null;
  onState((s) => {
    kbm.setEnabled(s === STATE.PLAY); touch.setEnabled(s === STATE.PLAY); pad.setEnabled(s === STATE.PLAY);
    if (s === STATE.PAUSE) { pausedAt = performance.now(); pad.consumeResume(); }   // flush stale presses
    if (test) test.setPaused(s === STATE.PAUSE);
  });
  canvas.addEventListener('click', () => {
    const s = getState();
    if (lastPointerType === 'touch') {                       // touch: no pointer lock, a tap resumes
      if (s === STATE.PAUSE && performance.now() - pausedAt > 500) setState(STATE.PLAY, 'tap'); // ignore the tap that paused
      return;
    }
    if ((s === STATE.PLAY || s === STATE.PAUSE) && !kbm.isLocked()) kbm.lock();
  });
  async function startInputTest() {
    const { createInputTest } = await import('./dev/inputtest.js');
    test = createInputTest({ input, kbm, pad });
    test.resize(window.innerWidth / window.innerHeight);
    view = test;
    setState(STATE.LOADING); setState(STATE.PLAY);
    test.enter();
  }

  async function startMapView(id, dm) {
    try {
      const { createMapView } = await import('./dev/mapview.js');
      setState(STATE.LOADING);
      test = await createMapView(id, dm);
      test.resize(window.innerWidth / window.innerHeight);
      view = test;
      setState(STATE.PLAY);
    } catch (e) {
      console.error(e);
      const bad = await brokenFile(new URL('./dev/mapview.js', import.meta.url)).catch(() => null);
      showFatal('Could not start', `The game could not load this screen (${e.message}).${bad ? ` This file is missing or unreachable: ${bad}.` : ''} Check your connection and try again.`);
    }
  }

  audio.music('music_menu');

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    gfx.resize(w, h);
    backdrop.resize(w / h);
    if (test) test.resize(w / h);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  // Video settings: pixel-ratio cap per quality preset (Auto = by device tier), resolution scale, FPS cap.
  let capMs = 0, baseRatio = 1;
  const gfx = createGraphics(renderer, device), dyn = createDynamicResolution();
  function applyVideo() {
    const v = getSettings().video;
    const tier = pickTier(v.quality, device);
    gfx.set(tier);
    baseRatio = Math.min(device.dpr, TIERS[tier].pr) * v.resScale;
    renderer.setPixelRatio(baseRatio);
    renderer.toneMappingExposure = v.brightness;
    canvas.style.filter = { vivid: 'saturate(1.35) contrast(1.08)', soft: 'saturate(0.85) contrast(0.92)' }[v.style] || '';
    capMs = v.fpsCap ? 1000 / v.fpsCap : 0;
    resize();
  }
  applyVideo();
  onSettings((path) => { if (path === 'all' || path.startsWith('video.')) applyVideo(); });
  initScreen();

  const refreshTag = () => {
    tag.textContent = `${GAME_TITLE} · ${BUILD} · three r${THREE.REVISION} · ${device.primaryInput} · ${getState()}`;
  };
  onState((s) => { const tag = document.getElementById('build-tag'); if (tag) tag.hidden = s !== STATE.MENU && !new URLSearchParams(location.search).has('debug'); });
  onState(refreshTag);
  const wake = createWakeLock();
  onState((s) => wake(s === STATE.PLAY));
  watchContext(canvas);
  registerServiceWorker();
  refreshTag();

  let last = performance.now();
  let raf = 0;
  let firstFrame = true;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const raw = now - last;
    if (capMs && raw < capMs - 2) return; // FPS cap: skip this display frame
    const dt = Math.min(raw / 1000, 0.1);
    last = now;
    menu.update(now);
    pad.scan();                                                       // every state: also detects the resume press
    if (getState() === STATE.PAUSE && pad.consumeResume()) setState(STATE.PLAY, 'pad');
    if (view === test) { if (getState() === STATE.PLAY) test.update(input.sample(dt), dt); }
    else backdrop.update(dt);
    if (view === test) {
      if (getSettings().video.quality === 'auto' && !capMs && getState() === STATE.PLAY && dyn.update(raw)) { renderer.setPixelRatio(baseRatio * dyn.scale); resize(); }
      gfx.render(view.scene, view.camera);
    } else renderer.render(view.scene, view.camera);
    dbg.onFrame(raw, renderer);
    if (firstFrame) { firstFrame = false; window.__booted = true; bootMsg.hidden = true; setState(STATE.MENU); const q = new URLSearchParams(location.search); if (q.has('room')) startMapView('main', null); else if (q.has('dm') || q.has('defuse')) startMapView(q.get('map') || 'main', q.get('dm') ?? q.get('defuse')); else if (q.has('map') || q.has('range')) startMapView(q.has('range') ? 'range' : q.get('map')); else if (q.has('input')) startInputTest(); }
  }
  raf = requestAnimationFrame(frame);

  // Pause rendering while the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
}

boot();
