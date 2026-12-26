import { SCHEMA, getSettings, setSetting, resetSettings, storageOK } from '../core/storage.js';

import { ACTIONS, getBinds, setBind, resetBinds, prettyCode } from '../input/binds.js';

const keyLabel = (a) => `${a.label}: ${getBinds()[a.id].filter(Boolean).map(prettyCode).join(' / ') || '—'}`;
const relabel = (b) => [...b.parentElement.querySelectorAll('button')].slice(0, ACTIONS.length).forEach((n, i) => { n.textContent = keyLabel(ACTIONS[i]); });
/** The next key or mouse button becomes the main binding of the action; Esc cancels. */
function capture(a, b, toast) {
  b.textContent = `${a.label}: press a key (Esc cancels)`;
  const done = (e) => {
    e.preventDefault(); e.stopImmediatePropagation();
    window.removeEventListener('keydown', done, true); window.removeEventListener('mousedown', done, true);
    const mouse = e.type === 'mousedown', code = mouse ? 'Mouse' + e.button : e.code;
    if (mouse && e.button === 0) window.addEventListener('click', (c) => { c.preventDefault(); c.stopImmediatePropagation(); }, { capture: true, once: true });
    if (code !== 'Escape') {
      const r = setBind(a.id, 0, code);
      if (!r.ok) toast(r.error); else if (r.stolenFrom) toast(`Removed from ${ACTIONS.find((x) => x.id === r.stolenFrom).label}`);
    }
    relabel(b);
  };
  window.addEventListener('keydown', done, true); window.addEventListener('mousedown', done, true);
}

const CATEGORIES = [['game', 'Game'], ['video', 'Video'], ['audio', 'Audio'], ['controls', 'Controls']];
const NOTES = {
  game: 'Sensitivity is a multiplier.',
  video: 'Changes apply immediately.',
  audio: 'Current sounds are placeholders.',
  controls: 'Aim assist and auto fire work in matches, not the range.',
};

/** Build one menu item per setting, straight from the schema. */
function itemFor(group, key) {
  const def = SCHEMA[group][key], path = `${group}.${key}`;
  const get = () => getSettings()[group][key], set = (v) => setSetting(path, v);
  if (def.opts || typeof def.def === 'boolean') {
    return { t: 'choice', label: def.label, opts: def.opts || [false, true], get, set, fmt: def.fmt };
  }
  return { t: 'slider', label: def.label, min: def.min, max: def.max, step: def.step, get, set, fmt: def.fmt };
}

/** Screens for the menu: 'settings' (categories) and 'set_<group>' (rows). */
export function settingsScreens() {
  const screens = {
    settings: () => ({ title: 'Settings', back: 'main', items: [
      ...CATEGORIES.map(([id, name]) => ({ t: 'btn', label: name, go: 'set_' + id })),
      { t: 'btn', label: 'Reset to defaults', run: resetButton },
      ...(storageOK() ? [] : [{ t: 'txt', text: 'Storage is blocked in this browser: settings are kept only until you close the page.' }]),
    ] }),
  };
  for (const [id, name] of CATEGORIES) {
    screens['set_' + id] = () => ({ title: name, back: 'settings', items: [
      ...Object.keys(SCHEMA[id]).map((key) => itemFor(id, key)),
      ...(id === 'controls' && window.matchMedia?.('(pointer: fine)').matches ? [{ t: 'btn', label: 'Keyboard and mouse keys', go: 'set_keys' }] : []),
      { t: 'txt', text: NOTES[id] },
    ] });
  }
  screens.set_keys = () => ({ title: 'Keys', back: 'set_controls', items: [
    ...ACTIONS.map((a) => ({ t: 'btn', label: keyLabel(a), run: (b, toast) => capture(a, b, toast) })),
    { t: 'btn', label: 'Reset keys', run: (b) => { resetBinds(); relabel(b); } },
  ] });
  return screens;
}

let armedTimer = 0;
/** Two taps to reset: the first arms the button, the second confirms. */
function resetButton(b, toast) {
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.textContent = 'Tap again to confirm';
    clearTimeout(armedTimer);
    armedTimer = setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset to defaults'; }, 3000);
    return;
  }
  clearTimeout(armedTimer);
  delete b.dataset.armed;
  b.textContent = 'Reset to defaults';
  resetSettings();
  toast('Settings reset to defaults');
}
