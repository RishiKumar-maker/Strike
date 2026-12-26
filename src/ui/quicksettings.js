import { SCHEMA, getSettings, setSetting } from '../core/storage.js';
import { openLayoutEditor } from './layouteditor.js';

/** Settings panel usable from the pause screen, built from the same schema as the menu. */
export function openQuickSettings() {
  if (document.getElementById('quickset')) return;
  const el = (tag, css, parent, text = '') => { const n = document.createElement(tag); n.style.cssText = css; n.textContent = text; parent.append(n); return n; };
  const box = el('div', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);max-height:90%;overflow:auto;z-index:30;background:#1a1f2b;color:#fff;padding:14px 18px;border-radius:10px;font:14px sans-serif;min-width:280px', document.body);
  box.id = 'quickset';
  for (const group of ['game', 'audio', 'controls']) {
    for (const [key, def] of Object.entries(SCHEMA[group])) {
      const row = el('label', 'display:flex;justify-content:space-between;gap:14px;padding:4px 0', box, def.label);
      const kind = typeof def.def, input = el(def.opts ? 'select' : 'input', '', row);
      input.dataset.k = `${group}.${key}`;
      if (def.opts) for (const o of def.opts) input.add(new window.Option(def.fmt ? def.fmt(o) : o, o));
      else if (kind === 'boolean') input.type = 'checkbox';
      else Object.assign(input, { type: 'range', min: def.min, max: def.max, step: def.step });
      if (kind === 'boolean') input.checked = getSettings()[group][key]; else input.value = getSettings()[group][key];
      input.addEventListener('change', () => setSetting(input.dataset.k, kind === 'boolean' ? input.checked : kind === 'number' ? Number(input.value) : input.value));
    }
  }
  el('button', 'padding:8px 12px;margin:10px 8px 0 0', box, 'Edit touch layout').addEventListener('click', openLayoutEditor);
  el('button', 'padding:8px 12px;margin-top:10px', box, 'Close').addEventListener('click', () => box.remove());
}
