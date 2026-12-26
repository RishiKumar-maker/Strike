import * as THREE from 'three';
const CELL = 0.75, STEP = 0.45;

/** Grid nav mesh flood-filled from the DM spawns, plus A* with smoothing. */
export function createNav(col, map) {
  const nodes = new Map(), list = [], key = (i, j) => `${i},${j}`;
  const add = (i, j, y) => { const n = new THREE.Vector3(i * CELL, y, j * CELL); Object.assign(n, { i, j, links: [] }); nodes.set(key(i, j), n); list.push(n); return n; };
  const probe = (x, y, z) => {
    const p = new THREE.Vector3(x, y, z), g = col.ground(p, STEP);
    if (g === null) return null;
    p.y = g;
    return col.blocked(p, 0.4, 1.8, STEP) ? null : g;
  };
  for (const s of map.spawns.dm) { const i = Math.round(s.position.x / CELL), j = Math.round(s.position.z / CELL); if (!nodes.has(key(i, j))) add(i, j, s.position.y); }
  for (let q = 0; q < list.length && list.length < 20000; q++) {
    const a = list[q];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const i = a.i + di, j = a.j + dj;
      let b = nodes.get(key(i, j));
      const mid = probe((a.x + i * CELL) / 2, a.y, (a.z + j * CELL) / 2);
      const y = mid === null ? null : probe(i * CELL, mid, j * CELL);
      if (y === null || (b && Math.abs(b.y - y) > 0.3) || !map.bounds.containsPoint(new THREE.Vector3(i * CELL, y + 0.5, j * CELL))) continue;
      a.links.push(b || add(i, j, y));
    }
  }
  const at = (x, z) => nodes.get(key(Math.round(x / CELL), Math.round(z / CELL)));
  function nearest(p) {
    for (let r = 0; r < 9; r++) for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) { const n = at(p.x + x * CELL, p.z + z * CELL); if (n) return n; }
    return null;
  }
  function clear(a, b) {
    const steps = Math.ceil(a.distanceTo(b) / 0.25);
    for (let s = 1; s < steps; s++) { const p = a.clone().lerp(b, s / steps), n = at(p.x, p.z); if (!n || Math.abs(n.y - p.y) > 0.5) return false; }
    return true;
  }
  function path(from, to) {
    const a = nearest(from), b = nearest(to);
    if (!a || !b) return [];
    const came = new Map([[a, null]]), cost = new Map([[a, 0]]), open = [[0, a]];
    while (open.length) {
      let m = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[m][0]) m = k;
      const n = open[m][1];
      open[m] = open[open.length - 1]; open.pop();
      if (n === b) break;
      for (const l of n.links) {
        const c = cost.get(n) + 1;
        if (c < (cost.get(l) ?? Infinity)) { cost.set(l, c); came.set(l, n); open.push([c + Math.abs(l.i - b.i) + Math.abs(l.j - b.j), l]); }
      }
    }
    if (!came.has(b)) return [];
    const full = [];
    for (let n = b; n; n = came.get(n)) full.unshift(n);
    const out = [full[0]];
    for (let k = 1; k < full.length; k++) if (k === full.length - 1 || !clear(out[out.length - 1], full[k + 1])) out.push(full[k]);
    return out;
  }
  return { nodes: list, path, nearest, random: (rng) => rng.pick(list) };
}
