import { computeLayout } from '../input/touch.js';
import { getSettings } from '../core/storage.js';
import { loadLayout, saveLayout, applyLayout } from '../core/touchlayout.js';

/** Drag buttons to move them; tap one, then Smaller / Larger. */
export function openLayoutEditor() {
  let saved = JSON.parse(JSON.stringify(loadLayout())), selected = null;
  saved.buttons ||= {};
  const el = (tag, css, parent, text = '') => { const n = document.createElement(tag); n.style.cssText = css; n.textContent = text; parent.append(n); return n; };
  const box = el('div', 'position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.88);touch-action:none;color:#fff;font:13px sans-serif', document.body);
  box.id = 'layoutedit';
  const area = el('div', 'position:absolute;inset:0', box);
  const bar = el('div', 'position:absolute;left:45%;top:50%;transform:translate(-50%,-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;width:40%', box);

  function draw() {
    area.textContent = '';
    const c = getSettings().controls;
    for (const r of applyLayout(computeLayout(window.innerWidth, window.innerHeight, undefined, c.leftHanded, c.secondFire).buttons, window.innerWidth, window.innerHeight, saved)) {
      const b = el('div', `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border-radius:50%;border:2px solid ${r.id === selected ? '#fc3' : '#888'};display:flex;align-items:center;justify-content:center;touch-action:none`, area, r.id.toUpperCase());
      b.addEventListener('pointerdown', (e) => { selected = r.id; b.style.borderColor = '#fc3'; b.setPointerCapture?.(e.pointerId); });
      b.addEventListener('pointermove', (e) => {
        if (!b.hasPointerCapture?.(e.pointerId)) return;
        saved.buttons[r.id] = { ...saved.buttons[r.id], x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight };
        b.style.left = `${e.clientX - r.w / 2}px`; b.style.top = `${e.clientY - r.h / 2}px`;
      });
    }
  }
  const resize = (f) => () => { if (!selected) return; const s = saved.buttons[selected] || {}; saved.buttons[selected] = { ...s, k: Math.max(0.6, Math.min(1.8, (s.k || 1) * f)) }; draw(); };
  const preset = (scale) => () => { saved = { scale, buttons: {} }; draw(); };
  for (const [name, act] of [['Smaller', resize(0.9)], ['Larger', resize(1.1)], ['Small', preset(0.85)], ['Default', preset(1)], ['Large', preset(1.2)],
    ['Done', () => { saveLayout(saved); box.remove(); window.dispatchEvent(new window.Event('touchlayout')); }]]) {
    el('button', 'padding:8px 12px', bar, name).addEventListener('click', act);
  }
  draw();
}
