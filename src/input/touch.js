import { lookAngles, BTN, look, scopeScale } from './input.js';
import { applyLayout } from '../core/touchlayout.js';
import { getSettings, onSettings } from '../core/storage.js';
import { device } from '../core/device.js';

const RAD_PER_PX = 0.0045;  // radians per dragged CSS pixel at touch sensitivity 1.0
const DEAD = 0.12;          // joystick dead zone (fraction of the radius)
const WALK_BELOW = 0.5;     // tilt below 50% = walk (spec 6.6)

/**
 * Button set in DESIGN units for an 844×390 landscape phone (scaled by computeLayout).
 * rx/lx = centre distance from the right/left edge, by/ty = from the bottom/top edge.
 * kind: hold (held bit) · tap (one-shot bit) · toggle (tap on/off) · ui (reported through onAction).
 */
export const BUTTONS = [
  { id: 'fire',    label: 'FIRE',    kind: 'hold',   bit: 'FIRE',    size: 96, rx: 74,  by: 128, look: true },
  { id: 'jump',    label: 'JUMP',    kind: 'hold',   bit: 'JUMP',    size: 66, rx: 170, by: 62 },
  { id: 'crouch',  label: 'CROUCH',  kind: 'hold',   bit: 'CROUCH',  size: 56, rx: 60,  by: 42 },
  { id: 'reload',  label: 'RELOAD',  kind: 'tap',    bit: 'RELOAD',  size: 56, rx: 172, by: 148 },
  { id: 'switch',  label: 'SWITCH',  kind: 'tap',    bit: 'NEXT',    size: 52, rx: 74,  by: 226 },
  { id: 'scope',   label: 'SCOPE',   kind: 'toggle', bit: 'SCOPE',   size: 52, rx: 146, by: 226 },
  { id: 'use',     label: 'USE',     kind: 'hold',   bit: 'USE',     size: 56, rx: 236, by: 110 },
  { id: 'grenade', label: 'NADE',    kind: 'tap',    bit: 'GRENADE', size: 52, rx: 236, by: 186 },
  { id: 'buy',     label: 'BUY',     kind: 'ui', size: 48, rx: 114, ty: 32 },
  { id: 'score',   label: 'TAB',     kind: 'ui', size: 48, rx: 170, ty: 32 },
  { id: 'ping',    label: 'PING',    kind: 'ui', size: 48, rx: 226, ty: 32 },
  { id: 'pause',   label: 'II',      kind: 'ui', size: 48, center: true, ty: 32 },
  { id: 'fire2',   label: 'FIRE',    kind: 'hold',   bit: 'FIRE',    size: 72, lx: 64,  by: 250, look: true, optional: true },
];
const STICK = { lx: 110, by: 110, r: 60 };

/** Pixel rectangles for every button + the fixed-joystick circle. left = mirrored (left-handed) layout. */
export function computeLayout(vw, vh, ins = { l: 0, r: 0, t: 0, b: 0 }, left = false, second = false) {
  const u = Math.max(0.8, Math.min(1.25, vh / 390, vw / 640));
  const mirror = (x) => (left ? vw - x : x);
  const buttons = [];
  for (const b of BUTTONS) {
    if (b.optional && !second) continue;
    const s = b.size * u;
    const cy = b.by !== undefined ? vh - ins.b - b.by * u : ins.t + b.ty * u;
    const cx = b.center ? vw / 2 : mirror(b.rx !== undefined ? vw - ins.r - b.rx * u : ins.l + b.lx * u);
    buttons.push({ id: b.id, x: cx - s / 2, y: cy - s / 2, w: s, h: s });
  }
  return { u, buttons, stick: { cx: mirror(ins.l + STICK.lx * u), cy: vh - ins.b - STICK.by * u, r: STICK.r * u } };
}

const CSS = `
#touch{position:fixed;inset:0;z-index:7;pointer-events:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#touch[hidden]{display:none}
#touch .tz{position:absolute;inset:0;pointer-events:auto;touch-action:none}
#touch .tb{position:absolute;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-radius:50%;
 border:2px solid rgba(255,255,255,.55);background:rgba(20,24,32,.45);color:#fff;font:700 11px/1 system-ui,sans-serif;letter-spacing:.04em;
 text-align:center;pointer-events:auto;touch-action:none;opacity:var(--to,.75)}
#touch .tb.fire{background:rgba(200,60,40,.45)}
#touch .tb.on{background:rgba(232,160,32,.7);border-color:#fff}
#touch .sb{position:absolute;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.08);pointer-events:none;opacity:var(--to,.75)}
#touch .sk{position:absolute;left:50%;top:50%;border-radius:50%;background:rgba(255,255,255,.5);transform:translate(-50%,-50%)}`;

/**
 * Touch source: left joystick (floating or fixed), right-side drag to look, button set, multitouch by pointerId.
 * Dragging from FIRE also looks. Shown only in PLAY on touch devices (or after a real touch is seen).
 * @param {{onAction?:(id:string, down:boolean)=>void}} o  onAction receives the ui buttons (buy, score, ping, pause).
 */
export function createTouch({ onAction } = {}) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const mk = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const root = mk('div', null, document.body);
  root.id = 'touch'; root.hidden = true;
  const zone = mk('div', 'tz', root);
  const base = mk('div', 'sb', root), knob = mk('div', 'sk', base);
  const probe = mk('div', null, document.body);
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';

  const out = { moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0, buttons: 0 };
  const src = { name: 'touch', lastActive: device.primaryInput === 'touch' ? performance.now() : 0, poll, setEnabled, dispose, releaseAll };
  const ptr = new Map();                         // pointerId -> { role, def?, x, y }
  const els = {};                                // button id -> element
  const stick = { id: null, cx: 0, cy: 0, vx: 0, vy: 0, mag: 0 };
  let held = 0, latched = 0, lookX = 0, lookY = 0, scoped = false;
  let enabled = false, shown = device.primaryInput === 'touch', layoutNow = null;
  const ctl = () => getSettings().controls;
  let tiltX = 0, tiltY = 0, tilted = null, asked = false;
  function onTilt(e) {
    if (!enabled || !shown || ctl().gyro === 'off' || e.alpha === null) { tilted = null; return; }
    const now = lookAngles(e);
    if (tilted && !now.flat && !tilted.flat) {
      const dy = Math.atan2(Math.sin(now.yaw - tilted.yaw), Math.cos(now.yaw - tilted.yaw)), dp = now.pitch - tilted.pitch;
      if (Math.abs(dy) < 0.5 && Math.abs(dp) < 0.5) { tiltX += dy; tiltY += dp; }
    }
    tilted = now;
  }
  function askTilt() {                                   // iPhone needs permission, asked from a tap
    if (asked || !enabled || ctl().gyro === 'off') return;
    asked = true;
    window.DeviceOrientationEvent?.requestPermission?.().catch(() => { asked = false; });
  }

  for (const b of BUTTONS) {
    const e = mk('button', 'tb' + (b.bit === 'FIRE' ? ' fire' : ''), root);
    e.type = 'button'; e.textContent = b.label; e.dataset.id = b.id; els[b.id] = e;
    e.addEventListener('pointerdown', (ev) => { if (!enabled) return; ev.preventDefault(); ev.stopPropagation(); press(b, ev); });
  }

  function haptic(ms) { if (ctl().haptics && navigator.vibrate) navigator.vibrate(ms); }
  function active() { src.lastActive = performance.now(); }

  function layout() {
    const cs = window.getComputedStyle(probe), px = (v) => parseFloat(v) || 0;
    const ins = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
    const c = ctl();
    layoutNow = computeLayout(window.innerWidth, window.innerHeight, ins, c.leftHanded, c.secondFire);
    layoutNow.stick.r *= c.stickSize;
    applyLayout(layoutNow.buttons, window.innerWidth, window.innerHeight);
    const byId = Object.fromEntries(layoutNow.buttons.map((r) => [r.id, r]));
    for (const b of BUTTONS) {
      const r = byId[b.id], e = els[b.id];
      e.style.display = r ? '' : 'none';
      if (!r) continue;
      const z = c.touchSize, w = r.w * z, h = r.h * z;
      e.style.left = Math.max(0, Math.min(window.innerWidth - w, r.x - (w - r.w) / 2)) + 'px'; e.style.top = Math.max(0, Math.min(window.innerHeight - h, r.y - (h - r.h) / 2)) + 'px';
      e.style.width = w + 'px'; e.style.height = h + 'px';
      e.style.fontSize = Math.round(11 * layoutNow.u) + 'px';
    }
    root.style.setProperty('--to', String(c.touchOpacity));
    if (stick.id === null) placeStick(layoutNow.stick.cx, layoutNow.stick.cy, 0.35);
  }
  function placeStick(cx, cy, alpha) {
    const r = layoutNow.stick.r;
    base.style.cssText = `left:${cx - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px;opacity:${alpha}`;
    knob.style.width = knob.style.height = r * 0.9 + 'px';
    knob.style.transform = 'translate(-50%,-50%)';
  }

  // ---- joystick ----
  function startStick(e) {
    if (ctl().joystick === 'fixed') {
      const s = layoutNow.stick;
      if (Math.hypot(e.clientX - s.cx, e.clientY - s.cy) > s.r * 1.5) return;   // fixed: must start on the stick
      stick.cx = s.cx; stick.cy = s.cy;
    } else { stick.cx = e.clientX; stick.cy = e.clientY; }                     // floating: appears under the thumb
    stick.id = e.pointerId;
    ptr.set(e.pointerId, { role: 'stick' });
    placeStick(stick.cx, stick.cy, 1);
    moveStick(e);
  }
  function moveStick(e) {
    const dx = e.clientX - stick.cx, dy = e.clientY - stick.cy, d = Math.hypot(dx, dy), r = layoutNow.stick.r;
    stick.mag = Math.min(1, d / r);
    stick.vx = d > 0 ? dx / d : 0;
    stick.vy = d > 0 ? -dy / d : 0;                                           // screen up = forward
    knob.style.transform = `translate(calc(-50% + ${stick.vx * stick.mag * r}px),calc(-50% + ${-stick.vy * stick.mag * r}px))`;
  }

  // ---- buttons ----
  function press(b, e) {
    active(); haptic(8);
    if (b.kind === 'toggle' && ctl().scopeHold && !look.stepScope) b = { ...b, kind: 'hold' };
    ptr.set(e.pointerId, { role: 'btn', def: b, x: e.clientX, y: e.clientY });
    if (b.kind === 'ui') { els[b.id].classList.add('on'); if (onAction) onAction(b.id, true); return; }
    if (b.kind === 'toggle' && look.stepScope) { scoped = false; latched |= BTN[b.bit]; return; }   // sniper: each tap = next zoom
    if (b.kind === 'toggle') { scoped = !scoped; els[b.id].classList.toggle('on', scoped); return; }
    if (b.bit === 'FIRE' && ctl().sniperRelease && look.stepScope) { els[b.id].classList.add('on'); return; }
    latched |= BTN[b.bit];
    if (b.kind === 'hold') { held |= BTN[b.bit]; els[b.id].classList.add('on'); }
    else { els[b.id].classList.add('on'); setTimeout(() => els[b.id].classList.remove('on'), 120); }
  }
  function releaseBtn(b) {
    if (b.kind === 'hold') {
      const other = [...ptr.values()].some((p) => p.role === 'btn' && p.def !== b && p.def.bit === b.bit);   // FIRE and FIRE2
      if (!other) held &= ~BTN[b.bit];
      els[b.id].classList.remove('on');
    } else if (b.kind === 'ui') { els[b.id].classList.remove('on'); if (onAction) onAction(b.id, false); }
  }

  // ---- pointer routing ----
  zone.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    e.preventDefault(); active();
    const moveSide = ctl().leftHanded ? e.clientX >= window.innerWidth / 2 : e.clientX < window.innerWidth / 2;
    if (moveSide) { if (stick.id === null) startStick(e); }
    else if (![...ptr.values()].some((p) => p.role === 'look')) ptr.set(e.pointerId, { role: 'look', x: e.clientX, y: e.clientY });
  });
  function onMove(e) {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    active();
    if (p.role === 'stick') { moveStick(e); return; }
    if (p.role === 'look' || (p.role === 'btn' && p.def.look)) {                  // drag-from-FIRE also looks
      const dx = e.clientX - p.x, dy = e.clientY - p.y, a = 1 + ({ low: 0.4, high: 0.9 }[ctl().touchAccel] || 0) * Math.min(1, Math.hypot(dx, dy) / 30);
      lookX += dx * a; lookY += dy * a; p.x = e.clientX; p.y = e.clientY;
    }
  }
  function onUp(e) {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    ptr.delete(e.pointerId);
    if (p.role === 'stick') { stick.id = null; stick.mag = 0; stick.vx = stick.vy = 0; placeStick(layoutNow.stick.cx, layoutNow.stick.cy, 0.35); }
    else if (p.role === 'btn') {
      releaseBtn(p.def);
      if (e.type === 'pointerup' && p.def.bit === 'FIRE' && ctl().sniperRelease && look.stepScope) latched |= BTN.FIRE;
    }
  }
  function onAnyDown(e) {                                                         // real-touch / real-mouse detection (A8)
    if (e.pointerType === 'touch') { src.lastActive = performance.now(); if (!shown) { shown = true; refresh(); } }
    else if (e.pointerType === 'mouse' && device.primaryInput !== 'touch' && shown) { shown = false; releaseAll(); refresh(); }
  }
  const stop = (e) => e.preventDefault();
  const onVis = () => { if (document.hidden) releaseAll(); };
  const relayout = () => { if (layoutNow) layout(); };
  window.addEventListener('touchlayout', relayout);
  const unSettings = onSettings((path) => { if (path === 'all' || path.startsWith('controls.')) relayout(); });
  const L = [
    [window, 'deviceorientation', onTilt], [document, 'pointerup', askTilt],
    [document, 'pointermove', onMove], [document, 'pointerup', onUp], [document, 'pointercancel', onUp],
    [document, 'pointerdown', onAnyDown, true], [document, 'visibilitychange', onVis],
    [document, 'gesturestart', stop, { passive: false }], [document, 'gesturechange', stop, { passive: false }],
    [root, 'touchmove', stop, { passive: false }], [root, 'contextmenu', stop], [root, 'dblclick', stop],
    [window, 'resize', relayout], [window, 'orientationchange', relayout], [window, 'blur', () => releaseAll()],
  ];
  for (const [t, ev, fn, opt] of L) t.addEventListener(ev, fn, opt);
  function dispose() { unSettings(); for (const [t, ev, fn, opt] of L) t.removeEventListener(ev, fn, opt); root.remove(); style.remove(); probe.remove(); }

  function releaseAll() {
    for (const p of ptr.values()) if (p.role === 'btn' && p.def.kind === 'ui') els[p.def.id].classList.remove('on');
    ptr.clear();
    stick.id = null; stick.mag = 0; stick.vx = stick.vy = 0;
    held = 0; latched = 0; lookX = 0; lookY = 0; scoped = false;
    for (const e of Object.values(els)) e.classList.remove('on');
    if (layoutNow) placeStick(layoutNow.stick.cx, layoutNow.stick.cy, 0.35);
  }
  function refresh() { root.hidden = !(enabled && shown); if (!root.hidden) layout(); }
  function setEnabled(on) { if (enabled && !on) releaseAll(); enabled = !!on; refresh(); }

  function poll() {
    const g = getSettings().game, c = ctl();
    let mx = 0, my = 0, walk = 0;
    if (stick.id !== null && stick.mag >= DEAD) { mx = stick.vx; my = stick.vy; if (stick.mag < WALK_BELOW) walk = BTN.WALK; }
    const buttons = held | latched | walk | (scoped ? BTN.SCOPE : 0);
    latched = 0;
    const k = RAD_PER_PX * c.touchSens * scopeScale(buttons, g);
    out.moveX = mx; out.moveY = my; out.buttons = buttons;
    const t = c.gyro === 'always' || (c.gyro === 'scope' && buttons & BTN.SCOPE) ? c.gyroSens * scopeScale(buttons & ~BTN.FIRE, g) : 0;
    out.lookYaw = -lookX * k + tiltX * t * (c.gyroFlipX ? -1 : 1); out.lookPitch = -lookY * k * (g.invertY ? -1 : 1) + tiltY * t * (c.gyroFlipY ? -1 : 1);
    tiltX = tiltY = 0;
    lookX = 0; lookY = 0;
    return out;
  }
  return src;
}
