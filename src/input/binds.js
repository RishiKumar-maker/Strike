import { store } from '../core/storage.js';

/** Bump when the saved shape changes. */
export const BINDS_VERSION = 1;

/**
 * Every rebindable action. kind: move (axis), btn (held, sets a BTN bit), tap (one-shot BTN bit), ui (UI only).
 * keys = two slots of KeyboardEvent.code values, or 'Mouse0'..'Mouse4' for mouse buttons ('' = unbound).
 * Fixed (not rebindable): Esc (browser releases the mouse), mouse wheel = next/previous weapon.
 */
export const ACTIONS = [
  { id: 'forward',    label: 'Move forward',   kind: 'move', axis: 'y', dir: 1,  keys: ['KeyW', 'ArrowUp'] },
  { id: 'back',       label: 'Move back',      kind: 'move', axis: 'y', dir: -1, keys: ['KeyS', 'ArrowDown'] },
  { id: 'left',       label: 'Move left',      kind: 'move', axis: 'x', dir: -1, keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right',      label: 'Move right',     kind: 'move', axis: 'x', dir: 1,  keys: ['KeyD', 'ArrowRight'] },
  { id: 'fire',       label: 'Fire',           kind: 'btn', bit: 'FIRE',    keys: ['Mouse0', ''] },
  { id: 'scope',      label: 'Scope / aim',    kind: 'btn', bit: 'SCOPE',   keys: ['Mouse2', ''] },
  { id: 'reload',     label: 'Reload',         kind: 'btn', bit: 'RELOAD',  keys: ['KeyR', ''] },
  { id: 'jump',       label: 'Jump',           kind: 'btn', bit: 'JUMP',    keys: ['Space', ''] },
  { id: 'crouch',     label: 'Crouch',         kind: 'btn', bit: 'CROUCH',  keys: ['KeyC', 'ControlLeft'] },
  { id: 'walk',       label: 'Walk (slow)',    kind: 'btn', bit: 'WALK',    keys: ['ShiftLeft', ''] },
  { id: 'use',        label: 'Use / plant / defuse', kind: 'btn', bit: 'USE', keys: ['KeyE', ''] },
  { id: 'grenade',    label: 'Throw grenade',  kind: 'btn', bit: 'GRENADE', keys: ['KeyG', ''] },
  { id: 'slot1',      label: 'Weapon slot 1',  kind: 'tap', bit: 'SLOT1',   keys: ['Digit1', ''] },
  { id: 'slot2',      label: 'Weapon slot 2',  kind: 'tap', bit: 'SLOT2',   keys: ['Digit2', ''] },
  { id: 'slot3',      label: 'Weapon slot 3',  kind: 'tap', bit: 'SLOT3',   keys: ['Digit3', ''] },
  { id: 'slot4',      label: 'Weapon slot 4',  kind: 'tap', bit: 'SLOT4',   keys: ['Digit4', ''] },
  { id: 'slot5',      label: 'Weapon slot 5',  kind: 'tap', bit: 'SLOT5',   keys: ['Digit5', ''] },
  { id: 'last',       label: 'Last weapon',    kind: 'tap', bit: 'LAST',    keys: ['KeyQ', ''] },
  { id: 'buy',        label: 'Buy menu',       kind: 'ui',  keys: ['KeyB', ''] },
  { id: 'scoreboard', label: 'Scoreboard',     kind: 'ui',  keys: ['Tab', ''] },
];
export const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

const RESERVED = new Set(['Escape', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'ContextMenu', 'PrintScreen', 'Pause']);
const isReserved = (c) => RESERVED.has(c) || /^F\d{1,2}$/.test(c);
const validCode = (c) => typeof c === 'string' && /^[A-Za-z0-9]{2,20}$/.test(c) && !isReserved(c);

const defaults = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]]));

function load() {
  const raw = store.get('binds');
  if (!raw) return {};
  try {
    const o = JSON.parse(raw);
    if (!o || !Number.isInteger(o.v) || o.v > BINDS_VERSION || !o.data || typeof o.data !== 'object') return {};
    return o.data;
  } catch (e) { return {}; }
}
function build(data) {
  const out = defaults(), seen = new Set();
  for (const a of ACTIONS) {
    const src = data[a.id];
    if (!Array.isArray(src)) continue;
    const slots = [0, 1].map((i) => (src[i] === '' || validCode(src[i]) ? src[i] : a.keys[i]));
    // a saved file could contain the same key twice: the first action in ACTIONS order keeps it
    out[a.id] = slots.map((c) => { if (c && seen.has(c)) return ''; if (c) seen.add(c); return c; });
  }
  return out;
}

let binds = build(load());
let lookup = new Map(); // code -> action id
const subs = new Set();
function reindex() {
  lookup = new Map();
  for (const a of ACTIONS) for (const c of binds[a.id]) if (c) lookup.set(c, a.id);
}
reindex();
function changed() {
  store.set('binds', JSON.stringify({ v: BINDS_VERSION, data: binds }));
  reindex();
  for (const fn of [...subs]) { try { fn(); } catch (e) { setTimeout(() => { throw e; }); } }
}

export const getBinds = () => binds;
/** Which action does this key/button code trigger? (undefined if none) */
export const actionForCode = (code) => ACTION_BY_ID[lookup.get(code)];
export const onBinds = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const unboundActions = () => ACTIONS.filter((a) => !binds[a.id].some(Boolean));

/**
 * Bind a key/button code to an action slot (0 or 1). A code can drive only one action, so a code that is
 * already used elsewhere is moved. → { ok, stolenFrom: actionId|null, error? }
 */
export function setBind(actionId, slot, code) {
  if (!ACTION_BY_ID[actionId] || (slot !== 0 && slot !== 1)) return { ok: false, stolenFrom: null, error: 'unknown action or slot' };
  if (!validCode(code)) return { ok: false, stolenFrom: null, error: isReserved(code) ? 'That key is reserved' : 'Invalid key' };
  let stolenFrom = null;
  for (const a of ACTIONS) {
    binds[a.id] = binds[a.id].map((c, i) => {
      if (c === code && !(a.id === actionId && i === slot)) { stolenFrom = a.id; return ''; }
      return c;
    });
  }
  binds[actionId][slot] = code;
  changed();
  return { ok: true, stolenFrom: stolenFrom === actionId ? null : stolenFrom };
}
export function clearBind(actionId, slot) {
  if (!ACTION_BY_ID[actionId] || (slot !== 0 && slot !== 1)) return false;
  binds[actionId][slot] = '';
  changed();
  return true;
}
export function resetBinds() { binds = defaults(); changed(); }

/** Human-readable key name for UI / hints. */
export function prettyCode(code) {
  if (!code) return '—';
  const m = /^Mouse(\d)$/.exec(code);
  if (m) return ['LMB', 'MMB', 'RMB', 'Mouse 4', 'Mouse 5'][m[1]] || code;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
  const side = (c) => (/Left$/.test(c) ? 'L-' : /Right$/.test(c) ? 'R-' : '');
  const names = { ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Backquote: '`', Minus: '-', Equal: '=' };
  if (names[code]) return /^(Shift|Control|Alt)/.test(code) ? side(code) + names[code] : names[code];
  return code;
}
