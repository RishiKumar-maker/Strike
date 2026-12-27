import * as THREE from 'three';
import { BTN } from '../input/input.js';
import { RADIO } from '../game/sim.js';

/** Grenade and smoke visuals, flash blindness, grenade selector, ping + radio (Z radio, X ping). */
export function createUtilityUi({ scene, sim }) {
  const me = sim.me, touch = !!navigator.maxTouchPoints, side = touch ? 'left:140px' : 'right:10px';   // phones: the right edge holds game buttons
  const el = (tag, css) => { const n = document.createElement(tag); n.style.cssText = `position:fixed;z-index:13;${css}`; document.body.append(n); return n; };
  const blind = el('div', 'inset:0;z-index:8;background:#fff;opacity:0;pointer-events:none');
  const pick = el('button', `${side};top:10px;padding:8px 12px`);
  const open = el('button', `${side};top:52px;padding:8px 12px`);
  const list = el('div', `${side};top:96px;display:flex;flex-direction:column;gap:5px`);
  const note = el('div', 'left:50%;top:22%;transform:translateX(-50%);pointer-events:none;color:#fd5;text-shadow:0 0 4px #000;font:17px sans-serif;white-space:nowrap');
  pick.id = 'nadepick'; open.id = 'radio'; open.textContent = touch ? 'RADIO' : 'RADIO (Z)'; list.style.display = 'none';
  let cycle = false, noteT = 0, markT = 0;
  const toggle = () => { list.style.display = list.style.display === 'none' ? 'flex' : 'none'; };
  const say = (i) => { sim.say(me, i); list.style.display = 'none'; };
  RADIO.forEach((text, i) => { const b = document.createElement('button'); b.textContent = text; b.style.padding = '8px 12px'; b.addEventListener('click', () => say(i)); list.append(b); });
  pick.addEventListener('click', () => { cycle = true; pick.blur(); });
  open.addEventListener('click', () => { toggle(); open.blur(); });
  window.addEventListener('uiaction', (e) => { if (e.detail.id === 'ping' && e.detail.down) say(0); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyZ') toggle(); if (e.code === 'KeyX') say(0); });

  const ball = new THREE.SphereGeometry(0.09, 8, 6), puff = new THREE.SphereGeometry(1, 10, 8);
  const dark = new THREE.MeshLambertMaterial({ color: 0x2f4030 }), grey = new THREE.MeshBasicMaterial({ color: 0xb8bcc2, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide });
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 8).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd040, depthTest: false }));
  marker.visible = false; scene.add(marker);
  const balls = [], clouds = [], booms = [];
  const pool = (items, count, make) => { while (items.length < count) { const m = make(); scene.add(m); items.push(m); } items.forEach((m, i) => { m.visible = i < count; }); };
  const cloud = () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(puff, grey); m.position.set(Math.cos(i * 2.4) * (i ? 1.7 : 0), (i % 3) * 0.7 + 0.5, Math.sin(i * 2.4) * (i ? 1.7 : 0)); m.scale.setScalar(1.5); g.add(m); } return g; };

  return {
    filter(cmd) { if (cycle) { cmd.buttons |= BTN.SLOT4; cycle = false; } return cmd; },
    event(ev) {
      if (ev.type === 'radio' && (!me.team || ev.team === me.team)) {
        note.textContent = `${ev.name}: ${RADIO[ev.index]}`; noteT = 3;
        marker.position.copy(ev.pos).y += 0.5; markT = 4;
      }
      if (ev.type === 'boom' && ev.kind !== 'smoke') {
        const m = new THREE.Mesh(puff, new THREE.MeshBasicMaterial({ color: ev.kind === 'frag' ? 0xff9030 : 0xffffff, transparent: true }));
        m.position.copy(ev.pos); scene.add(m); booms.push({ m, t: 0 });
      }
    },
    update(dt) {
      const g = sim.grenades, sel = me.sel || 'frag';
      pool(balls, g.flying.length, () => new THREE.Mesh(ball, dark));
      g.flying.forEach((n, i) => balls[i].position.copy(n.pos));
      pool(clouds, g.smokes.length, cloud);
      g.smokes.forEach((s, i) => clouds[i].position.copy(s.pos));
      for (let i = booms.length - 1; i >= 0; i--) {
        const b = booms[i];
        b.t += dt; b.m.scale.setScalar(0.3 + b.t * 8); b.m.material.opacity = Math.max(0, 0.9 - b.t * 3);
        if (b.t > 0.3) { scene.remove(b.m); b.m.material.dispose(); booms.splice(i, 1); }
      }
      blind.style.opacity = me.dead ? 0 : Math.min(1, me.blind || 0);
      noteT -= dt; markT -= dt; note.hidden = noteT <= 0; marker.visible = markT > 0;
      pick.dataset.sel = sel;
      pick.textContent = `${sel[0].toUpperCase()}${sel.slice(1)} ×${me.nades?.[sel] || 0}${touch ? '' : ' · G throw, 4 swap'}`;
      pick.dataset.count = /×(\d+)/.exec(pick.textContent)?.[1] ?? '';
    },
  };
}
