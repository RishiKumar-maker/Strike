import { BTN, scopeScale } from './input.js';
import { getSettings } from '../core/storage.js';

const TRIG_ON = 0.35, TRIG_OFF = 0.2;   // trigger press / release thresholds (hysteresis)
const ACTIVE = 0.3;                      // stick / trigger level that counts as "using the pad" (drift never switches device)
const MOVED = 0.02;                      // how much the sticks/triggers must change per frame to count as activity (a steadily held stick is not)
const LOOK_RATE = 3.4;                   // rad/s at full right-stick deflection with padSens 1.0
const LOOK_EXP = 1.6;                    // response curve: fine aim near the centre, full speed at the edge

/**
 * Standard-mapping layout (spec 6.6). i = button index. kind: hold (held bit) · tap (one-shot bit) · ui (→ onAction).
 * LS move, RS look. A and Start also resume from pause.
 */
export const PAD_MAP = [
  { i: 7,  act: 'fire',       kind: 'hold', bit: 'FIRE',    trigger: true },   // RT
  { i: 6,  act: 'scope',      kind: 'hold', bit: 'SCOPE',   trigger: true },   // LT
  { i: 0,  act: 'jump',       kind: 'hold', bit: 'JUMP' },                     // A
  { i: 1,  act: 'crouch',     kind: 'hold', bit: 'CROUCH' },                   // B
  { i: 2,  act: 'reload',     kind: 'hold', bit: 'RELOAD' },                   // X
  { i: 3,  act: 'next',       kind: 'tap',  bit: 'NEXT' },                     // Y  switch weapon
  { i: 4,  act: 'grenade',    kind: 'tap',  bit: 'GRENADE' },                  // LB
  { i: 5,  act: 'last',       kind: 'tap',  bit: 'LAST' },                     // RB
  { i: 15, act: 'prev',       kind: 'tap',  bit: 'PREV' },                     // D-pad right
  { i: 13, act: 'use',        kind: 'hold', bit: 'USE' },                      // D-pad down
  { i: 10, act: 'walk',       kind: 'hold', bit: 'WALK' },                     // L3
  { i: 12, act: 'buy',        kind: 'ui' },                                    // D-pad up
  { i: 14, act: 'ping',       kind: 'ui' },                                    // D-pad left
  { i: 8,  act: 'scoreboard', kind: 'ui' },                                    // View / Share
  { i: 9,  act: 'pause',      kind: 'ui' },                                    // Menu / Options
];

const STYLES = {
  xbox:     ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→'],
  ps:       ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', '↑', '↓', '←', '→'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', '↑', '↓', '←', '→'],
};
/** 'xbox' | 'ps' | 'nintendo' from the Gamepad.id string (labels only, never behaviour). */
export const padStyle = (id) => (/xbox|045e/i.test(id || '') ? 'xbox'                       // "Xbox Wireless Controller" must not match PlayStation
  : /054c|playstation|dualshock|dualsense|sony/i.test(id || '') ? 'ps'
  : /057e|nintendo|switch pro|joy-?con/i.test(id || '') ? 'nintendo' : 'xbox');
export const padLabel = (i, id) => STYLES[padStyle(id)][i] || 'Btn ' + i;

/** Radial dead zone: inside dz → 0, then rescaled so the edge of the zone is 0 and full tilt is 1. */
function radial(x, y, dz, o) {
  const m = Math.hypot(x, y);
  if (m <= dz) { o.x = 0; o.y = 0; return; }
  const s = Math.min(1, (m - dz) / (1 - dz)) / m;
  o.x = x * s; o.y = y * s;
}

/**
 * Gamepad source (first connected pad). Call scan() once per frame in EVERY state (it also detects the
 * resume press while paused); the input layer calls poll(dt) only while playing.
 * @param {{onAction?:(id:string, down:boolean)=>void}} o  receives ui actions: buy, ping, scoreboard, pause
 */
export function createGamepad({ onAction } = {}) {
  const out = { moveX: 0, moveY: 0, lookYaw: 0, lookPitch: 0, buttons: 0 };
  const src = { name: 'gamepad', lastActive: 0, scan, poll, setEnabled, consumeResume, info, rumble, dispose };
  const prev = new Array(17).fill(false), trig = { 6: false, 7: false }, uiDown = new Set();
  const mv = { x: 0, y: 0 }, lk = { x: 0, y: 0 }, raw = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
  const pr = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };   // previous frame's raw values
  let cur = null, lastGp = null, enabled = false, resume = false, held = 0, latched = 0, warned = false;

  function pick() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of list) if (g && g.connected) return g;
    return null;
  }
  function reset() {
    held = 0; latched = 0; mv.x = mv.y = lk.x = lk.y = 0; prev.fill(false); trig[6] = trig[7] = false;
    for (const id of uiDown) if (onAction) onAction(id, false);
    uiDown.clear();
  }

  function scan() {
    const gp = pick();
    if (!gp) { if (cur) { cur = null; lastGp = null; reset(); } return; }
    if (!cur || cur.index !== gp.index || cur.id !== gp.id) {
      cur = { index: gp.index, id: gp.id };
      if (gp.mapping !== 'standard' && !warned) { warned = true; console.warn('[gamepad] non-standard mapping, button layout may differ:', gp.id); }
    }
    lastGp = gp;
    const dz = getSettings().controls.padDeadzone;
    const axis = (n) => gp.axes[n] || 0;
    const val = (i) => { const b = gp.buttons[i]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; };
    raw.lx = axis(0); raw.ly = axis(1); raw.rx = axis(2); raw.ry = axis(3); raw.lt = val(6); raw.rt = val(7);
    radial(raw.lx, raw.ly, dz, mv);
    radial(raw.rx, raw.ry, dz, lk);
    const moved = Math.abs(raw.lx - pr.lx) + Math.abs(raw.ly - pr.ly) + Math.abs(raw.rx - pr.rx) + Math.abs(raw.ry - pr.ry)
      + Math.abs(raw.lt - pr.lt) + Math.abs(raw.rt - pr.rt) > MOVED;
    let active = moved && (Math.hypot(raw.lx, raw.ly) > ACTIVE || Math.hypot(raw.rx, raw.ry) > ACTIVE || raw.lt > ACTIVE || raw.rt > ACTIVE);
    pr.lx = raw.lx; pr.ly = raw.ly; pr.rx = raw.rx; pr.ry = raw.ry; pr.lt = raw.lt; pr.rt = raw.rt;
    let nowHeld = 0;
    for (const m of PAD_MAP) {
      let down;
      if (m.trigger) { const v = val(m.i); down = trig[m.i] ? v > TRIG_OFF : v > TRIG_ON; trig[m.i] = down; }
      else down = val(m.i) > 0.5;
      const was = prev[m.i];
      prev[m.i] = down;
      if (down !== was && down) active = true;
      if (!enabled) { if (down && !was && (m.i === 0 || m.i === 9)) resume = true; continue; }
      if (down && !was) {
        if (m.kind === 'ui') { uiDown.add(m.act); if (onAction) onAction(m.act, true); }
        else latched |= BTN[m.bit];
      } else if (!down && was && m.kind === 'ui' && uiDown.delete(m.act) && onAction) onAction(m.act, false);
      if (down && m.kind === 'hold') nowHeld |= BTN[m.bit];
    }
    held = enabled ? nowHeld : 0;
    if (active) src.lastActive = performance.now();
  }

  function poll(dt) {
    if (!cur || !enabled) { out.moveX = out.moveY = out.lookYaw = out.lookPitch = out.buttons = 0; return out; }
    const g = getSettings().game, c = getSettings().controls;
    const rate = LOOK_RATE * c.padSens * scopeScale(held, g) * dt;
    const lm = Math.hypot(lk.x, lk.y), f = lm > 0 ? Math.pow(lm, LOOK_EXP - 1) : 0;
    out.moveX = mv.x; out.moveY = -mv.y;
    out.lookYaw = -lk.x * f * rate;
    out.lookPitch = -lk.y * f * rate * (g.invertY ? -1 : 1);
    out.buttons = held | latched;
    latched = 0;
    return out;
  }

  function setEnabled(on) { on = !!on; if (enabled && !on) { held = 0; latched = 0; for (const id of uiDown) if (onAction) onAction(id, false); uiDown.clear(); } enabled = on; }
  /** True once after A or Start was pressed while NOT playing (used to resume from pause). */
  function consumeResume() { const r = resume; resume = false; return r; }
  function info() {
    return { connected: !!cur, id: cur ? cur.id : '', style: cur ? padStyle(cur.id) : 'xbox',
      ls: [raw.lx, raw.ly], rs: [raw.rx, raw.ry], lt: raw.lt, rt: raw.rt };
  }
  /** Short rumble (respects the Vibration setting; silently ignored where unsupported). */
  function rumble(ms = 80, strong = 0.4, weak = 0.2) {
    const a = lastGp && lastGp.vibrationActuator;
    if (!getSettings().controls.haptics || !a || !a.playEffect) return;
    a.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: weak, strongMagnitude: strong });
  }
  const onBlur = () => { held = 0; latched = 0; };
  window.addEventListener('blur', onBlur);
  function dispose() { window.removeEventListener('blur', onBlur); }
  return src;
}
