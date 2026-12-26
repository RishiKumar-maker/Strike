import { BTN, look, scopeScale } from './input.js';
import { actionForCode, ACTIONS, getBinds } from './binds.js';
import { getSettings } from '../core/storage.js';

/** Radians per mouse count at sensitivity 1.0 (≈0.092°). Real value = this × game.sens (× game.adsSens while scoped). */
const RAD_PER_COUNT = 0.0016;
const MAX_JUMP = 500;       // ignore absurd single-event mouse jumps (a known browser glitch right after locking)
const WHEEL_STEP = 50;      // accumulated wheel delta per weapon switch

const isTyping = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);

/**
 * Keyboard + mouse source with pointer lock.
 * @param {{canvas:HTMLElement, onLock?:()=>void, onUnlock?:()=>void, onLockError?:(e:any)=>void, onAction?:(id:string, down:boolean)=>void}} o
 *  onUnlock fires when the browser releases the mouse (Esc / tab switch) → the game should pause.
 *  onAction fires for UI actions (buy, scoreboard).
 */
export function createKbm({ canvas, onLock, onUnlock, onLockError, onAction }) {
  const held = new Set();      // physical codes currently down
  let latched = 0;             // BTN bits pressed since the last poll (so a very short tap is never lost)
  let lookX = 0, lookY = 0, wheel = 0, lastWheel = 0;
  let aimed = false, wasAim = false;
  let enabled = false, locked = false, rawRequested = false;
  const out = { moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0, buttons: 0 };
  const src = { name: 'kbm', lastActive: 0, poll, setEnabled, lock, unlock, isLocked: () => locked, rawRequested: () => rawRequested, dispose };
  const touch = () => { src.lastActive = performance.now(); };

  const actionHeld = (a) => getBinds()[a.id].some((c) => c && held.has(c));

  function poll() {
    let mx = 0, my = 0, buttons = latched;
    latched = 0;
    for (const a of ACTIONS) {
      if (a.kind === 'move' && actionHeld(a)) { if (a.axis === 'x') mx += a.dir; else my += a.dir; }
      else if (a.kind === 'btn' && actionHeld(a)) buttons |= BTN[a.bit];
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (getSettings().controls.aimToggle && !look.stepScope) {
      const d = !!(buttons & BTN.SCOPE);
      if (d && !wasAim) aimed = !aimed;
      wasAim = d; buttons = aimed ? buttons | BTN.SCOPE : buttons & ~BTN.SCOPE;
    } else aimed = false;
    const g = getSettings().game;
    const k = RAD_PER_COUNT * g.sens * scopeScale(buttons, g);
    out.moveX = mx; out.moveY = my; out.buttons = buttons;
    out.lookYaw = -lookX * k;
    out.lookPitch = -lookY * k * (g.invertY ? -1 : 1);
    lookX = 0; lookY = 0;
    return out;
  }

  function press(code) {
    const a = actionForCode(code);
    if (!a) return false;
    if (a.kind === 'ui') { if (onAction) onAction(a.id, true); }
    else if (a.kind === 'btn' || a.kind === 'tap') latched |= BTN[a.bit];
    return true;
  }
  function release(code) {
    const a = actionForCode(code);
    if (a && a.kind === 'ui' && onAction && !actionHeld(a)) onAction(a.id, false);
  }
  function clearHeld() {
    for (const code of [...held]) { held.delete(code); release(code); }
    latched = 0; lookX = 0; lookY = 0; wheel = 0;
  }

  function onKeyDown(e) {
    if (!enabled || isTyping(e.target)) return;
    touch();
    const known = !!actionForCode(e.code);
    if (known) e.preventDefault();               // stop Tab focus, Space scrolling, etc.
    if (e.repeat) return;
    held.add(e.code);
    press(e.code);
  }
  function onKeyUp(e) {
    if (!enabled) return;
    if (held.delete(e.code)) release(e.code);
  }
  function onMouseDown(e) {
    if (!enabled || !locked) return;
    touch();
    const code = 'Mouse' + e.button;
    e.preventDefault();
    held.add(code);
    press(code);
  }
  function onMouseUp(e) {
    if (!enabled) return;
    const code = 'Mouse' + e.button;
    if (held.delete(code)) release(code);
  }
  function onMouseMove(e) {
    if (!enabled || !locked) return;
    const dx = e.movementX || 0, dy = e.movementY || 0;
    if (Math.abs(dx) > MAX_JUMP || Math.abs(dy) > MAX_JUMP) return;
    if (dx || dy) touch();
    lookX += dx; lookY += dy;
  }
  function onWheel(e) {
    if (!enabled || !locked) return;
    e.preventDefault();
    if (!getSettings().controls.wheelSwitch) return;
    touch();
    const now = performance.now();
    if (now - lastWheel > 250 || Math.sign(e.deltaY) !== Math.sign(wheel)) wheel = 0; // new gesture or new direction
    lastWheel = now;
    wheel += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1);
    while (wheel >= WHEEL_STEP) { latched |= BTN.NEXT; wheel -= WHEEL_STEP; }
    while (wheel <= -WHEEL_STEP) { latched |= BTN.PREV; wheel += WHEEL_STEP; }
  }
  const onContext = (e) => { if (enabled && locked) e.preventDefault(); };
  function onLockChange() {
    const now = document.pointerLockElement === canvas;
    if (now === locked) return;
    locked = now;
    if (now) { if (onLock) onLock(); }
    else { clearHeld(); if (onUnlock) onUnlock(); }
  }
  const onLockErr = () => { if (onLockError) onLockError(new Error('pointerlockerror')); };
  const onBlur = () => clearHeld();
  const onVis = () => { if (document.hidden) clearHeld(); };

  const L = [
    [document, 'keydown', onKeyDown], [document, 'keyup', onKeyUp], [document, 'mousedown', onMouseDown], [document, 'mouseup', onMouseUp],
    [document, 'mousemove', onMouseMove], [document, 'wheel', onWheel, { passive: false }], [document, 'contextmenu', onContext],
    [document, 'pointerlockchange', onLockChange], [document, 'pointerlockerror', onLockErr],
    [window, 'blur', onBlur], [document, 'visibilitychange', onVis],
  ];
  for (const [t, ev, fn, opt] of L) t.addEventListener(ev, fn, opt);
  function dispose() { for (const [t, ev, fn, opt] of L) t.removeEventListener(ev, fn, opt); }

  function setEnabled(on) { if (enabled && !on) clearHeld(); enabled = !!on; }

  /** Must be called from a user gesture (click / key). Tries raw (unaccelerated) mouse input first. */
  async function lock() {
    if (!canvas.requestPointerLock) return false;
    const attempt = async (opts) => { const p = canvas.requestPointerLock(opts); if (p && p.then) await p; };
    try { rawRequested = true; await attempt({ unadjustedMovement: true }); return true; }
    catch (e) {
      rawRequested = false;
      try { await attempt(); return true; }
      catch (e2) { if (onLockError) onLockError(e2); return false; }
    }
  }
  function unlock() { if (document.exitPointerLock) document.exitPointerLock(); }

  return src;
}
