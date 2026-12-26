import { getBinds, prettyCode } from './binds.js';
import { PAD_MAP, padLabel } from './gamepad.js';

/** Per-device button hints, e.g. hintFor('use', 'gamepad', padId) → '↓'. Use for prompts like "Press [E] to defuse". */
const LABEL = { move: 'Move', look: 'Look', fire: 'Fire', scope: 'Scope', jump: 'Jump', crouch: 'Crouch', reload: 'Reload',
  next: 'Next weapon', prev: 'Previous weapon', last: 'Last weapon', grenade: 'Grenade', use: 'Use', walk: 'Walk',
  buy: 'Buy', scoreboard: 'Scoreboard', ping: 'Ping', pause: 'Pause' };
const TOUCH = { move: 'left stick', look: 'drag right side', fire: 'FIRE', scope: 'SCOPE', jump: 'JUMP', crouch: 'CROUCH', reload: 'RELOAD',
  next: 'SWITCH', grenade: 'NADE', use: 'USE', walk: 'light stick tilt', buy: 'BUY', scoreboard: 'TAB', ping: 'PING', pause: 'II (top)' };
const KBM_FIXED = { look: 'Mouse', next: 'Wheel down', prev: 'Wheel up', pause: 'Esc' };
const PAD_STICK = { move: 'LS', look: 'RS' };

export const HINT_ACTIONS = ['move', 'look', 'fire', 'scope', 'jump', 'crouch', 'reload', 'next', 'grenade', 'last', 'use', 'buy', 'scoreboard', 'pause'];
export const actionLabel = (a) => LABEL[a] || a;

/** mode: 'kbm' | 'touch' | 'gamepad' (see input.getMode()). Keyboard hints follow the player's rebinds. */
export function hintFor(action, mode, padId = '') {
  if (mode === 'touch') return TOUCH[action] || '—';
  if (mode === 'gamepad') {
    if (PAD_STICK[action]) return PAD_STICK[action];
    const m = PAD_MAP.find((x) => x.act === action);
    return m ? padLabel(m.i, padId) : '—';
  }
  const b = getBinds();
  if (action === 'move') return ['forward', 'left', 'back', 'right'].map((id) => prettyCode(b[id].find(Boolean) || '')).join(' ');
  if (KBM_FIXED[action]) return KBM_FIXED[action];
  const keys = (b[action] || []).filter(Boolean).map(prettyCode);
  return keys.length ? keys.join('/') : '—';
}
export const hintLine = (mode, padId) => HINT_ACTIONS.map((a) => `${LABEL[a]}: ${hintFor(a, mode, padId)}`).join(' · ');
