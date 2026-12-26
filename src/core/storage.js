import { STORAGE_PREFIX } from '../config.js';

/** Bump when the saved shape changes, then add MIGRATIONS[oldVersion] = (data) => newData. */
export const SETTINGS_VERSION = 1;
const MIGRATIONS = {};

const pct = (v) => Math.round(v * 100) + '%';
const mult = (v) => v.toFixed(2) + '×';
const onOff = (v) => (v ? 'On' : 'Off');
const QUALITY_NAME = { low: 'Low', med: 'Medium', high: 'High', auto: 'Auto' };

/** Single source of truth: defaults, limits and display for every setting (the UI is built from this). */
export const SCHEMA = {
  game: {
    sens:    { label: 'Sensitivity',     def: 1,    min: 0.1, max: 5,   step: 0.05, fmt: mult },
    adsSens: { label: 'ADS sensitivity', def: 1,    min: 0.1, max: 2,   step: 0.05, fmt: mult },
    fov:     { label: 'Field of view',   def: 90,   min: 60,  max: 110, step: 1,    fmt: (v) => v + '°' },
    motion:  { label: 'Camera motion (bob and tilt)', def: true, fmt: onOff },
    invertY: { label: 'Invert Y axis',   def: false, fmt: onOff },
    crosshairColor: { label: 'Crosshair color', def: 'green', opts: ['green', 'white', 'yellow', 'cyan', 'red'], fmt: (v) => v[0].toUpperCase() + v.slice(1) },
    crosshairSize:  { label: 'Crosshair size',  def: 1, min: 0.5, max: 2, step: 0.1, fmt: mult },
    crosshairStyle: { label: 'Crosshair style', def: 'plus', opts: ['plus', 'dot', 'circle'], fmt: (v) => v[0].toUpperCase() + v.slice(1) },
    uiScale:    { label: 'HUD text size', def: 1, min: 0.8, max: 1.6, step: 0.1, fmt: mult },
    colorblind: { label: 'Colorblind team colors', def: false, fmt: onOff },
    hitMarker: { label: 'Hit marker', def: true, fmt: onOff },
    killFeed: { label: 'Kill feed', def: true, fmt: onOff },
    radarRotate: { label: 'Radar turns with you', def: true, fmt: onOff },
    crosshairAlpha: { label: 'Crosshair opacity', def: 1, min: 0.3, max: 1, step: 0.05, fmt: mult },
  },
  video: {
    quality:  { label: 'Quality',          def: 'auto', opts: ['low', 'med', 'high', 'auto'], fmt: (v) => QUALITY_NAME[v] },
    resScale: { label: 'Resolution scale', def: 1,      min: 0.5, max: 1, step: 0.05, fmt: pct },
    brightness: { label: 'Brightness', def: 1, min: 0.7, max: 1.4, step: 0.05, fmt: mult },
    showFps: { label: 'Show FPS', def: false, fmt: onOff },
    style:    { label: 'Color style', def: 'classic', opts: ['classic', 'vivid', 'soft'], fmt: (v) => v[0].toUpperCase() + v.slice(1) },
    fpsCap:   { label: 'FPS cap',          def: 0,      opts: [0, 30, 60, 90, 120], fmt: (v) => (v ? String(v) : 'Unlimited') },
  },
  audio: {
    master: { label: 'Master volume', def: 0.8, min: 0, max: 1, step: 0.05, fmt: pct },
    sfx:    { label: 'Effects',       def: 1,   min: 0, max: 1, step: 0.05, fmt: pct },
    music:  { label: 'Music',         def: 0.5, min: 0, max: 1, step: 0.05, fmt: pct },
    steps:  { label: 'Footsteps', def: 1, min: 0, max: 1, step: 0.05, fmt: pct },
    hitSounds: { label: 'Hit and kill sounds', def: true, fmt: onOff },
  },
  controls: {
    padDeadzone: { label: 'Gamepad deadzone', def: 0.15, min: 0.05, max: 0.4, step: 0.01, fmt: pct },
    padSens:     { label: 'Gamepad look speed', def: 1,   min: 0.3,  max: 3,   step: 0.05, fmt: mult },
    touchSens:    { label: 'Touch sensitivity', def: 1,    min: 0.2, max: 3, step: 0.05, fmt: mult },
    touchOpacity: { label: 'Touch button opacity', def: 0.75, min: 0.3, max: 1, step: 0.05, fmt: pct },
    joystick:     { label: 'Joystick style', def: 'floating', opts: ['floating', 'fixed'], fmt: (v) => (v === 'fixed' ? 'Fixed' : 'Floating') },
    leftHanded:   { label: 'Left-handed layout', def: false, fmt: onOff },
    secondFire:   { label: 'Second fire button', def: false, fmt: onOff },
    gyro:     { label: 'Gyroscope aim', def: 'off', opts: ['off', 'scope', 'always'], fmt: (v) => ({ off: 'Off', scope: 'Scope only', always: 'Always' })[v] },
    gyroSens: { label: 'Gyroscope sensitivity', def: 1, min: 0.2, max: 3, step: 0.05, fmt: mult },
    aimAssist: { label: 'Aim assist (touch + pad)', def: true, fmt: onOff },
    autoFire: { label: 'Auto fire', def: false, fmt: onOff },
    vertSens: { label: 'Vertical sensitivity', def: 1, min: 0.3, max: 2, step: 0.05, fmt: mult },
    fireSens: { label: 'Sensitivity while firing', def: 1, min: 0.3, max: 2, step: 0.05, fmt: mult },
    sniperSens: { label: 'Sniper scope sensitivity', def: 1, min: 0.1, max: 2, step: 0.05, fmt: mult },
    touchAccel: { label: 'Swipe acceleration', def: 'off', opts: ['off', 'low', 'high'], fmt: (v) => v[0].toUpperCase() + v.slice(1) },
    touchSize: { label: 'Touch button size', def: 1, min: 0.8, max: 1.2, step: 0.05, fmt: mult },
    scopeHold: { label: 'Hold to scope (touch)', def: false, fmt: onOff },
    aimToggle: { label: 'Toggle aim (mouse)', def: false, fmt: onOff },
    crouchToggle: { label: 'Toggle crouch', def: false, fmt: onOff },
    stickSize: { label: 'Joystick size', def: 1, min: 0.8, max: 1.2, step: 0.05, fmt: mult },
    sniperRelease: { label: 'Sniper fires on release (touch)', def: false, fmt: onOff },
    gyroFlipX: { label: 'Flip gyro left/right', def: false, fmt: onOff },
    gyroFlipY: { label: 'Flip gyro up/down', def: false, fmt: onOff },
    wheelSwitch: { label: 'Mouse wheel switches weapon', def: true, fmt: onOff },
    haptics:      { label: 'Vibration (touch + pad)', def: true, fmt: onOff },
  },
};

// ---- safe storage (Safari private mode / blocked storage → memory only) ----
const mem = new Map();
let persistent = true;
function rawGet(k) {
  try { return localStorage.getItem(STORAGE_PREFIX + k); }
  catch (e) { persistent = false; return mem.has(k) ? mem.get(k) : null; }
}
function rawSet(k, v) {
  try { localStorage.setItem(STORAGE_PREFIX + k, v); mem.delete(k); }
  catch (e) { persistent = false; mem.set(k, v); }
}
/** Generic safe string store for later features (layout editor, profile...). */
export const store = { get: rawGet, set: rawSet };
/** False when the browser blocked storage: settings then last only until the page closes. */
export const storageOK = () => persistent;

// ---- validation ----
function clean(def, v) {
  if (def.opts) return def.opts.includes(v) ? v : def.def;
  if (typeof def.def === 'boolean') return typeof v === 'boolean' ? v : def.def;
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isFinite(n)) return def.def;
  const c = Math.min(def.max, Math.max(def.min, n));
  return Number((Math.round((c - def.min) / def.step) * def.step + def.min).toFixed(4));
}
function build(data) {
  const out = {};
  for (const g of Object.keys(SCHEMA)) {
    out[g] = {};
    for (const k of Object.keys(SCHEMA[g])) {
      const src = data && typeof data === 'object' && data[g] && typeof data[g] === 'object' ? data[g][k] : undefined;
      out[g][k] = clean(SCHEMA[g][k], src);
    }
  }
  return out;
}
function load() {
  const raw = rawGet('settings');
  if (!raw) return {};
  try {
    const o = JSON.parse(raw);
    if (!o || !Number.isInteger(o.v) || o.v > SETTINGS_VERSION) return {}; // corrupt, or saved by a newer build
    let data = o.data;
    for (let v = o.v; v < SETTINGS_VERSION; v++) data = MIGRATIONS[v](data);
    return data || {};
  } catch (e) { return {}; }
}

// ---- live settings ----
const settings = build(load());
const subs = new Set();
let timer = 0;

function flush() {
  clearTimeout(timer); timer = 0;
  rawSet('settings', JSON.stringify({ v: SETTINGS_VERSION, data: settings }));
}
function scheduleSave() { clearTimeout(timer); timer = setTimeout(flush, 250); }
function notify(path, value) {
  for (const fn of [...subs]) {
    try { fn(path, value); } catch (e) { setTimeout(() => { throw e; }); }
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (timer) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) flush(); });
}

/** Live settings object, e.g. getSettings().video.quality. Treat as read-only; change via setSetting. */
export const getSettings = () => settings;

/** setSetting('game.sens', 1.5). Value is validated/clamped. Returns false for an unknown path. */
export function setSetting(path, value) {
  const [g, k] = String(path).split('.');
  const def = SCHEMA[g] && SCHEMA[g][k];
  if (!def) { console.warn('[storage] unknown setting', path); return false; }
  const v = clean(def, value);
  if (settings[g][k] === v) return true;
  settings[g][k] = v;
  scheduleSave();
  notify(path, v);
  return true;
}

export function resetSettings() {
  const d = build({});
  for (const g of Object.keys(d)) Object.assign(settings[g], d[g]);
  flush();
  notify('all');
}

/** Subscribe: fn(path, value) ('all' after a reset). Returns an unsubscribe function. */
export function onSettings(fn) { subs.add(fn); return () => subs.delete(fn); }
