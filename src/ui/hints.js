/** Controls card, shown once on the first match or range visit. */
export function showHints() {
  try { if (localStorage.getItem('sitestrike.hints')) return; localStorage.setItem('sitestrike.hints', '1'); } catch { return; }
  const box = document.createElement('div');
  box.id = 'hints';
  box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:25;background:rgba(10,14,22,.92);color:#fff;padding:16px 22px;border-radius:10px;font:15px/1.7 sans-serif;white-space:pre;text-align:center';
  box.textContent = navigator.maxTouchPoints
    ? 'Left thumb: move · drag right side: look\nFIRE, RELOAD, SWITCH, SCOPE, NADE\nHold USE to plant or defuse\nTAB scores · II pause\n'
    : 'Click to capture the mouse · WASD move\nLeft click fire · R reload · 1 2 3 weapons\nG grenade · 4 swap · E plant or defuse\nB buy · Tab scores · Z radio · Esc pause\n';
  const ok = document.createElement('button');
  ok.textContent = 'Got it';
  ok.style.padding = '8px 18px';
  ok.addEventListener('click', () => box.remove());
  box.append(ok);
  document.body.append(box);
}
