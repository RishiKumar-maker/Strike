/** Top-level app state machine: BOOT → MENU → LOADING → PLAY → PAUSE. */
export const STATE = Object.freeze({
  BOOT: 'BOOT', MENU: 'MENU', LOADING: 'LOADING', PLAY: 'PLAY', PAUSE: 'PAUSE',
});

/** Legal transitions. LOADING→MENU = cancelled/failed load. */
const ALLOWED = {
  BOOT: ['MENU'],
  MENU: ['LOADING'],
  LOADING: ['PLAY', 'MENU'],
  PLAY: ['PAUSE', 'MENU'],
  PAUSE: ['PLAY', 'MENU'],
};

let current = STATE.BOOT;
const listeners = new Set();

export function getState() { return current; }

export function canTransition(next) {
  return (ALLOWED[current] || []).includes(next);
}

/** Change state. Returns true on success, false (with a console warning) if illegal. */
export function setState(next, info) {
  if (!canTransition(next)) {
    console.warn(`[appstate] illegal transition ${current} -> ${next}`);
    return false;
  }
  const prev = current;
  current = next;
  for (const fn of [...listeners]) {
    try { fn(next, prev, info); }
    catch (e) { setTimeout(() => { throw e; }); } // surface to window 'error' without breaking other listeners
  }
  return true;
}

/** Subscribe to changes: fn(next, prev, info). Returns an unsubscribe function. */
export function onState(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
