// The soldier has no bones, so zones are height slices: [zone, half width, y0, y1, half depth].
const BOXES = [['head', 0.15, 1.52, 1.8, 0.15], ['chest', 0.27, 1.18, 1.52, 0.18], ['stomach', 0.23, 0.92, 1.18, 0.17], ['legs', 0.22, 0, 0.92, 0.16]];

/** Ray against a standing or crouched character at feet position pos → {zone, distance} | null. */
export function rayHit(origin, dir, pos, yaw, crouched = false, far = Infinity) {
  const c = Math.cos(yaw), s = Math.sin(yaw), ox = origin.x - pos.x, oz = origin.z - pos.z;
  const o = [ox * c - oz * s, origin.y - pos.y, ox * s + oz * c], d = [dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c];
  let best = null;
  for (const [zone, w, y0, y1, depth] of BOXES) {
    const legs = zone === 'legs';
    const lo = [-w, crouched && !legs ? y0 - 0.45 : y0, -depth], hi = [w, crouched ? (legs ? y1 * 0.5 : y1 - 0.45) : y1, depth];
    let a = 0, b = far;
    for (let i = 0; i < 3 && a <= b; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) b = -1; continue; }
      const t0 = (lo[i] - o[i]) / d[i], t1 = (hi[i] - o[i]) / d[i];
      a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
    }
    if (a <= b && (!best || a < best.distance)) best = { zone, distance: a };
  }
  return best;
}

/** Eye position of a sim entity. */
export const eyeOf = (e) => e.move.pos.clone().setY(e.move.pos.y + (e.move.state.crouched ? 1.17 : 1.62));
