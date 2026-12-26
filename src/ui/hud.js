import { getSettings } from '../core/storage.js';

/** Radar, damage direction and low-health vignette. */
export function createHud({ sim }) {
  const me = sim.me, recent = new Map(), K = 3;
  const el = (tag, id, css) => { const n = document.createElement(tag); n.id = id; n.style.cssText = `position:fixed;pointer-events:none;z-index:6;${css}`; document.body.append(n); return n; };
  const dir = el('div', 'dmgdir', 'left:50%;top:50%;opacity:0');
  dir.innerHTML = '<div style="position:absolute;transform:translate(-50%,-110px);color:#f33;font:36px sans-serif">▲</div>';
  const low = el('div', 'lowhp', 'inset:0;z-index:5;box-shadow:inset 0 0 120px 40px #900');
  const flash = el('div', 'flash', 'inset:0;z-index:8;background:#fff;opacity:0');
  let blind = 0;
  const radar = el('canvas', 'radar', 'left:10px;top:10px;width:120px;height:120px;border-radius:50%;background:rgba(0,0,0,.55)');
  radar.width = radar.height = 120;
  const xs = sim.nav.nodes.map((n) => n.x), zs = sim.nav.nodes.map((n) => n.z), minX = Math.min(...xs), minZ = Math.min(...zs);
  const base = document.createElement('canvas');
  base.width = (Math.max(...xs) - minX + 1) * K; base.height = (Math.max(...zs) - minZ + 1) * K;
  let ctx = null, attacker = null, hitT = 0;
  try {
    ctx = radar.getContext('2d');
    const b = base.getContext('2d');
    b.fillStyle = '#8a8f99';
    for (const n of sim.nav.nodes) b.fillRect((n.x - minX) * K, (n.z - minZ) * K, 3, 3);
  } catch { ctx = null; }
  const dot = (p, color) => { ctx.fillStyle = color; ctx.fillRect((p.x - me.move.pos.x) * K - 3, (p.z - me.move.pos.z) * K - 3, 6, 6); };

  return {
    event(ev) {
      if (ev.type === 'round_end' && ev.reason === 'bomb exploded') blind = 1;
      if (ev.type === 'shot' && ev.by !== me.id) recent.set(ev.by, 1.5);
      if (ev.type === 'hit' && ev.victim === me.id) { attacker = ev.from; hitT = 1; }
    },
    update(yaw, dt) {
      hitT = Math.max(0, hitT - dt);
      blind = Math.max(0, blind - dt * 0.7);
      flash.style.opacity = blind;
      dir.style.opacity = hitT;
      if (attacker) {
        const dx = attacker.x - me.move.pos.x, dz = attacker.z - me.move.pos.z;
        dir.style.transform = `rotate(${Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -(dx * Math.sin(yaw) + dz * Math.cos(yaw)))}rad)`;
      }
      low.style.opacity = !me.dead && me.hp < 35 ? 1 - me.hp / 50 : 0;
      for (const [id, t] of recent) recent.set(id, t - dt);
      if (!ctx) return;
      ctx.clearRect(0, 0, 120, 120);
      ctx.save(); ctx.translate(60, 60); const spin = getSettings().game.radarRotate;
      ctx.rotate(spin ? yaw : 0);
      ctx.drawImage(base, (minX - me.move.pos.x) * K, (minZ - me.move.pos.z) * K);
      for (const e of sim.entities) {
        if (e === me || e.dead) continue;
        if (me.team && e.team === me.team) dot(e.move.pos, '#4f8'); else if (recent.get(e.id) > 0) dot(e.move.pos, '#f44');
      }
      if (sim.rules?.bomb.pos) dot(sim.rules.bomb.pos, '#fd0');
      ctx.restore();
      ctx.save(); ctx.translate(60, 60); ctx.rotate(spin ? 0 : -yaw);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4, 4); ctx.lineTo(-4, 4); ctx.fill(); ctx.restore();
      radar.style.zoom = getSettings().game.uiScale;
    },
  };
}
