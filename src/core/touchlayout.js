/** Saved touch layout: {scale, buttons: {id: {x, y, k}}}; x, y = button centre as a fraction of the screen. */
const KEY = 'sitestrike.touchLayout';
let cache = null;
export function loadLayout() {
  if (!cache) { try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { cache = {}; } }
  return cache;
}
export function saveLayout(layout) {
  cache = layout;
  try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch { /* storage blocked: lasts until reload */ }
}
export function applyLayout(rects, vw, vh, saved = loadLayout()) {
  if (!saved.buttons && !saved.scale) return rects;
  for (const r of rects) {
    const s = saved.buttons?.[r.id], size = r.w * (saved.scale || 1) * (s?.k || 1);
    const cx = s?.x === undefined ? r.x + r.w / 2 : s.x * vw, cy = s?.y === undefined ? r.y + r.h / 2 : s.y * vh;
    r.x = Math.max(0, Math.min(vw - size, cx - size / 2));
    r.y = Math.max(0, Math.min(vh - size, cy - size / 2));
    r.w = r.h = size;
  }
  return rects;
}
