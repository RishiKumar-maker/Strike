import * as THREE from 'three';

export const NADES = { frag: { price: 300, fuse: 1.8 }, flash: { price: 200, fuse: 1.5 }, smoke: { price: 300, fuse: 1.5 } };
const SMOKE = { radius: 3, life: 15 };
const chest = (e) => e.move.pos.clone().setY(e.move.pos.y + 1.2);

/** Sim side of utility: arc + bounce, frag damage, smoke volumes, flash blindness. */
/** Does the sight line a-b pass through any of these smoke clouds? */
export function inSmoke(smokes, a, b) {
  const line = new THREE.Line3(a, b), near = new THREE.Vector3();
  return smokes.some((s) => line.closestPointToPoint(s.pos, true, near).distanceTo(s.pos) < SMOKE.radius);
}
export function createGrenades({ collider, events }) {
  const flying = [], smokes = [], line = new THREE.Line3(), near = new THREE.Vector3();
  const wall = (a, b) => { const d = b.clone().sub(a), len = d.length(); return len > 0.01 && !!collider.raycast(a, d.divideScalar(len), len - 0.05); };
  const smoked = (a, b) => smokes.some((s) => { line.set(a, b).closestPointToPoint(s.pos, true, near); return near.distanceTo(s.pos) < SMOKE.radius; });

  function explode(g, entities, hurt) {
    events.push({ type: 'boom', kind: g.type, pos: g.pos.clone() });
    if (g.type === 'smoke') { smokes.push({ pos: g.pos.clone(), t: SMOKE.life }); return; }
    const from = g.pos.clone(); from.y += 0.15;
    for (const e of entities) {
      if (e.dead) continue;
      const to = chest(e), d = from.distanceTo(to), reach = g.type === 'frag' ? 8 : 18;
      if (d > reach || wall(from, to)) continue;
      if (g.type === 'frag') { hurt(g.by, e, 98 * (1 - d / reach)); continue; }
      if (smoked(from, to)) continue;
      const pitch = e.cmd?.pitch || 0, look = new THREE.Vector3(-Math.sin(e.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(e.yaw) * Math.cos(pitch));
      const facing = look.dot(from.clone().sub(to).normalize()) > 0.3;
      e.blind = Math.max(e.blind || 0, (facing ? 3.5 : 1) * (1 - d / (reach * 1.5)));
    }
  }
  return {
    flying, smokes, smoked,
    throw(by, type, eye, dir) { flying.push({ type, by, pos: eye.clone(), vel: dir.clone().multiplyScalar(15).add(new THREE.Vector3(0, 2.5, 0)), t: NADES[type].fuse }); },
    clear() { flying.length = 0; smokes.length = 0; },
    step(dt, entities, hurt) {
      for (let i = flying.length - 1; i >= 0; i--) {
        const g = flying[i];
        g.vel.y -= 12 * dt;
        const speed = g.vel.length(), dir = g.vel.clone().divideScalar(speed || 1), hit = collider.raycast(g.pos, dir, speed * dt + 0.08);
        if (hit) {                                        // bounce, losing energy
          const n = hit.face.normal.clone();
          if (n.dot(dir) > 0) n.negate();
          g.vel.reflect(n).multiplyScalar(0.45);
        } else g.pos.addScaledVector(g.vel, dt);
        if ((g.t -= dt) <= 0) { flying.splice(i, 1); explode(g, entities, hurt); }
      }
      for (let i = smokes.length - 1; i >= 0; i--) if ((smokes[i].t -= dt) <= 0) smokes.splice(i, 1);
    },
  };
}
