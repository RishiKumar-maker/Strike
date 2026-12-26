import { BUILD } from '../build.js';
import { device, isLandscape } from '../core/device.js';
import { getState } from '../core/appstate.js';

/** Overlay is only built with ?debug=1. Otherwise this shared no-op is returned. */
const NOOP = Object.freeze({ enabled: false, onFrame() {} });
const MAX_LOG = 50;
const SHOW_LINES = 8;

function h(tag, id, parent, cls) {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (cls) e.className = cls;
  parent.appendChild(e);
  return e;
}

function fmt(a) {
  if (a instanceof Error) return a.message;
  if (typeof a === 'string') return a;
  try { return JSON.stringify(a); } catch (e) { return String(a); }
}

function legacyCopy(text) {
  try {
    const t = document.createElement('textarea');
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  } catch (e) { return false; }
}

/**
 * Build the debug overlay (FPS, frame ms, draw calls, triangles, device info, on-screen error console).
 * Call once, as early as possible, so early errors are captured.
 * @returns {{enabled:boolean, onFrame:(ms:number, renderer:object)=>void}}
 */
export function initDebug() {
  if (!new URLSearchParams(location.search).has('debug')) return NOOP;

  const log = [];
  const panel = h('div', 'dbg', document.body);
  const box = h('div', 'dbg-log', document.body);
  const bar = h('div', null, box, 'bar');
  const title = h('span', null, bar);
  const btnCopy = h('button', null, bar); btnCopy.textContent = 'Copy';
  const btnClear = h('button', null, bar); btnClear.textContent = 'Clear';
  const btnHide = h('button', null, bar); btnHide.textContent = '–';
  const lines = h('div', null, box, 'lines');
  let collapsed = false;
  let busy = false; // guards against error → push → error loops

  function render() {
    title.textContent = `Console (${log.length})`;
    lines.textContent = '';
    for (const e of log.slice(-SHOW_LINES)) h('div', null, lines, e.lvl).textContent = e.text;
    lines.scrollTop = lines.scrollHeight;
    lines.hidden = collapsed;
  }
  function push(lvl, text) {
    if (busy) return;
    busy = true;
    try {
      log.push({ lvl, text: String(text).slice(0, 400) });
      if (log.length > MAX_LOG) log.shift();
      render();
    } finally { busy = false; }
  }

  window.addEventListener('error', (e) => push('error', `${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno || 0})`));
  window.addEventListener('unhandledrejection', (e) => push('error', 'Promise: ' + fmt(e.reason)));
  for (const lvl of ['error', 'warn']) {
    const orig = console[lvl].bind(console);
    console[lvl] = (...a) => { push(lvl, a.map(fmt).join(' ')); orig(...a); };
  }

  const fsText = () => (document.fullscreenElement || document.webkitFullscreenElement ? 'on'
    : (document.fullscreenEnabled || document.webkitFullscreenEnabled ? 'off' : 'n/a'));
  const infoLines = () => [
    `${BUILD} · ${getState()} · tier ${device.tier}`,
    `${device.primaryInput} · ${device.isMobile ? 'mobile' : 'desktop'} · DPR ${device.dpr} · ${window.innerWidth}×${window.innerHeight} ${isLandscape() ? 'landscape' : 'portrait'}`,
    `cores ${device.cores} · mem ${device.memoryGB ?? '?'} GB · fullscreen ${fsText()} · installed ${device.standalone ? 'yes' : 'no'}`,
    `GPU ${device.gpu || '?'}`,
  ];

  btnClear.addEventListener('click', () => { log.length = 0; render(); });
  btnHide.addEventListener('click', () => { collapsed = !collapsed; btnHide.textContent = collapsed ? '+' : '–'; render(); });
  btnCopy.addEventListener('click', async () => {
    const text = infoLines().join('\n') + '\n\n' + log.map((e) => `[${e.lvl}] ${e.text}`).join('\n');
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = legacyCopy(text); }
    btnCopy.textContent = ok ? 'Copied' : 'Failed';
    setTimeout(() => { btnCopy.textContent = 'Copy'; }, 1200);
  });

  render();

  let acc = 0, frames = 0, worst = 0, sum = 0;
  function onFrame(ms, renderer) {
    if (!(ms >= 0) || ms > 1000) return; // negative/NaN or tab was hidden: ignore
    frames++; sum += ms; acc += ms;
    if (ms > worst) worst = ms;
    if (acc < 500) return; // refresh the text twice a second, not every frame
    const r = renderer && renderer.info;
    panel.textContent =
      `FPS ${((frames * 1000) / acc).toFixed(0)} · ${(sum / frames).toFixed(1)} ms · worst ${worst.toFixed(0)} ms\n` +
      (r ? `calls ${r.render.calls} · tris ${r.render.triangles} · geo ${r.memory.geometries} · tex ${r.memory.textures}\n` : '') +
      infoLines().join('\n');
    acc = 0; frames = 0; sum = 0; worst = 0;
  }
  return { enabled: true, onFrame };
}
