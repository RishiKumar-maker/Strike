/**
 * Input abstraction (architecture rule A3): every controller (keyboard+mouse, touch, gamepad, bots)
 * is a "source"; input.sample(dt) merges them into one PlayerCommand:
 *   { seq, dt, moveX, moveY, yaw, pitch, buttons }
 * moveX: -1 left .. +1 right. moveY: -1 back .. +1 forward. yaw/pitch are ABSOLUTE radians
 * (yaw 0 faces -Z, positive turns left; pitch positive looks up). buttons is a bitmask of BTN.
 */
/** Look speed while aiming. Weapons set `look.zoom` when a scope magnifies. */
import { getSettings } from '../core/storage.js';

/** Where the back of the phone points, from a deviceorientation event (degrees). yaw: positive = left. */
export function lookAngles({ alpha, beta, gamma }) {
  const a = alpha * Math.PI / 180, b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
  const x = -(Math.sin(g) * Math.cos(a) + Math.cos(g) * Math.sin(b) * Math.sin(a));
  const y = -(Math.sin(g) * Math.sin(a) - Math.cos(g) * Math.sin(b) * Math.cos(a));
  const z = Math.max(-1, Math.min(1, -Math.cos(g) * Math.cos(b)));
  return { yaw: Math.atan2(y, x), pitch: Math.asin(z), flat: Math.abs(z) > 0.97 };
}

export const look = { zoom: 1, stepScope: false, onTarget: false };
export const scopeScale = (buttons, g) => {
  const c = getSettings().controls;
  return (look.zoom > 1 ? (look.stepScope ? c.sniperSens : g.adsSens) / look.zoom : buttons & BTN.SCOPE ? g.adsSens : 1) * (buttons & BTN.FIRE ? c.fireSens : 1);
};

export const BTN = Object.freeze({
  FIRE: 1 << 0, SCOPE: 1 << 1, RELOAD: 1 << 2, JUMP: 1 << 3, CROUCH: 1 << 4, WALK: 1 << 5, USE: 1 << 6, GRENADE: 1 << 7,
  SLOT1: 1 << 8, SLOT2: 1 << 9, SLOT3: 1 << 10, SLOT4: 1 << 11, SLOT5: 1 << 12,
  LAST: 1 << 13, NEXT: 1 << 14, PREV: 1 << 15,
});
const BTN_KEYS = Object.keys(BTN);
/** Names of the buttons set in a mask, e.g. ['FIRE','JUMP']. */
export const buttonNames = (mask) => BTN_KEYS.filter((n) => mask & BTN[n]);

const PITCH_MAX = Math.PI / 2 - 0.001;
const TAU = Math.PI * 2;
const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a <= -Math.PI ? a + TAU : a; };

/**
 * A source must provide: name, lastActive (performance.now() of its latest use, 0 = never) and
 * poll(dt) → { moveX, moveY, lookYaw, lookPitch, buttons } (look values are radian DELTAS since the last poll).
 */
export function createInput() {
  const sources = [];
  const modeListeners = new Set();
  let seq = 0, yaw = 0, pitch = 0, mode = 'kbm', ducked = false, wasDuck = false;

  function sample(dt) {
    let mx = 0, my = 0, dyaw = 0, dpitch = 0, buttons = 0, newest = null;
    for (const s of sources) {
      const o = s.poll(dt);
      mx += o.moveX; my += o.moveY; dyaw += o.lookYaw; dpitch += o.lookPitch; buttons |= o.buttons;
      if (s.lastActive > 0 && (!newest || s.lastActive > newest.lastActive)) newest = s;
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const c = getSettings().controls;
    if (c.crouchToggle) {
      const d = !!(buttons & BTN.CROUCH);
      if (d && !wasDuck) ducked = !ducked;
      wasDuck = d; buttons = ducked ? buttons | BTN.CROUCH : buttons & ~BTN.CROUCH;
    } else ducked = false;
    const slow = c.aimAssist && look.onTarget && mode !== 'kbm' ? 0.6 : 1;
    dyaw *= slow; dpitch *= slow * c.vertSens;
    yaw = wrap(yaw + dyaw);
    pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, pitch + dpitch));
    if (newest && newest.name !== mode) {
      mode = newest.name;
      for (const fn of [...modeListeners]) fn(mode);
    }
    return { seq: ++seq, dt, moveX: mx, moveY: my, yaw, pitch, buttons };
  }

  return {
    addSource(src) { sources.push(src); },
    sample,
    /** Set the absolute view (e.g. spawn facing). */
    setView(y, p) { yaw = wrap(y); pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, p)); },
    getView() { return { yaw, pitch }; },
    /** Device used most recently: 'kbm' | 'touch' | 'gamepad' (rule A8). */
    getMode() { return mode; },
    onMode(fn) { modeListeners.add(fn); return () => modeListeners.delete(fn); },
  };
}
