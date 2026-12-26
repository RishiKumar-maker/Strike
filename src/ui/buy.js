import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { audio } from '../audio/audio.js';
import { BTN } from '../input/input.js';
import { price } from '../game/economy.js';

const ITEMS = [['rifle', 'Rifle'], ['smg', 'SMG'], ['shotgun', 'Shotgun'], ['sniper', 'Sniper'], ['armor', 'Kevlar + Helmet'], ['kit', 'Defuse kit'], ['frag', 'Frag grenade'], ['flash', 'Flashbang'], ['smoke', 'Smoke grenade']];
const SLOTS = BTN.SLOT1 | BTN.SLOT2 | BTN.SLOT3 | BTN.SLOT4 | BTN.SLOT5 | BTN.FIRE;

/** Buy menu (B or the BUY button; keys 1-6, 0 = quick buy), round banner and bomb marker. */
export function createDefuseUi({ scene, sim }) {
  const R = sim.rules, me = sim.me;
  const el = (tag, id, css, parent = document.body) => { const n = document.createElement(tag); n.id = id; n.style.cssText = css; parent.append(n); return n; };
  const open = el('button', 'buybtn', 'position:fixed;left:10px;top:140px;z-index:13;padding:10px 16px');
  const panel = el('div', 'buymenu', 'position:fixed;left:10px;top:190px;bottom:10px;overflow:auto;z-index:14;display:flex;flex-direction:column;gap:6px');
  const banner = el('div', 'banner', 'position:fixed;left:50%;top:34%;transform:translateX(-50%);z-index:6;pointer-events:none;color:#fff;text-shadow:0 0 4px #000;font:20px sans-serif;white-space:nowrap');
  const bomb = new THREE.Group(), stub = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.25), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
  bomb.add(stub); scene.add(bomb);
  new GLTFLoader().loadAsync(new URL('../../assets/models/bomb.glb', import.meta.url).href).then((g) => {
    const size = new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3());
    g.scene.scale.setScalar(0.4 / Math.max(size.x, size.y, size.z));
    bomb.remove(stub); bomb.add(g.scene);
  }).catch((e) => console.warn(`[bomb] ${e.message} (box shown)`));
  const guns = [], gunGeo = new THREE.BoxGeometry(0.12, 0.08, 0.7), gunMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
  let beepIn = 0;
  let shown = false;
  open.textContent = 'BUY (B)';
  const rows = [...ITEMS, ['quick', 'Quick buy']].map(([id, name], i) => {
    const b = el('button', `buy_${id}`, 'padding:8px 14px;text-align:left', panel);
    b.textContent = `${(i + 1) % 10}  ${name}${id === 'quick' ? '' : `  $${price(id)}`}`;
    b.addEventListener('click', () => R.buy(me, id));
    return [id, b];
  });
  open.addEventListener('click', () => { shown = !shown; open.blur(); });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyB') shown = !shown;
    const n = /^Digit([0-9])$/.exec(e.code);
    if (shown && n) rows[(+n[1] + 9) % 10][1].click();
  });
  window.addEventListener('uiaction', (e) => { if (e.detail.id === 'buy' && e.detail.down) shown = !shown; });
  return {
    filter(cmd) { if (shown && R.frozen) cmd.buttons &= ~SLOTS; return cmd; },
    update(dt) {
      const b = R.bomb;
      if (b.planted && R.phase === 'live' && (beepIn -= dt) <= 0) { audio.play('bomb_beep', { pos: b.pos }); beepIn = Math.max(0.15, b.timer / 40); }
      while (guns.length < R.drops.length) { const m = new THREE.Mesh(gunGeo, gunMat); guns.push(m); scene.add(m); }
      guns.forEach((m, i) => { m.visible = i < R.drops.length; if (m.visible) m.position.copy(R.drops[i].pos).y += 0.06; });
      if (!R.frozen) shown = false;
      open.hidden = !R.frozen;
      panel.style.display = shown && R.frozen ? 'flex' : 'none';
      bomb.visible = !!b.pos;
      if (b.pos) bomb.position.copy(b.pos).y += 0.08;
      const acting = b.progress > 0 ? `${b.planted ? 'Defusing' : 'Planting'} ${b.progress.toFixed(1)} s` : '';
      banner.textContent = R.banner || acting || (b.carrier === me.id ? 'You have the bomb: hold USE (E) on a site' : '');
    },
    line() {
      const left = Math.max(0, Math.ceil(R.bomb.planted ? R.bomb.timer : R.t)), mine = me.squad;
      return `Round ${R.round} · ${R.score[mine]}–${R.score[1 - mine]} · ${me.team.toUpperCase()} · ${R.bomb.planted ? 'BOMB ' : R.frozen ? 'Buy ' : ''}${left}s · $${me.money}`;
    },
  };
}
