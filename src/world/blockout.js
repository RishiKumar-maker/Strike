import * as THREE from 'three';
import { createRng } from '../core/rng.js';

/** Bump when the layout changes (saved replays / nav caches can check it). */
export const BLOCKOUT_VERSION = 1;

const H = 4.5, HO = 6;                           // wall heights: inner / outer
const DOOR_TOP = 2.6, VENT_TOP = 1.4, SILL = 1.0, WIN_TOP = 2.4;
const COL = { sand: [0.60, 0.53, 0.42], concrete: [0.66, 0.66, 0.63], dark: [0.47, 0.49, 0.52], wood: [0.58, 0.40, 0.24],
  metal: [0.42, 0.48, 0.55], tBuy: [0.93, 0.64, 0.12], ctBuy: [0.30, 0.46, 0.80], site: [0.80, 0.28, 0.22], accent: [0.88, 0.60, 0.14] };

/**
 * Procedural CS-style two-site map, built to the map naming convention. No DOM, no randomness except the seeded rng.
 * Layout (x east, z south, y up, metres; 100 × 80): T spawn south, CT spawn north, mid corridor, long lane west to site A,
 * tunnels lane east to site B, plazas between. Test features: stairs + platform (A), ramp + platform (B), a crouch-only vent
 * (mid west wall), a window with sill (mid east wall), door frames, jump-height crates, lane cover.
 * @returns {Promise<object>} MapData, see maploader.js
 */
export async function buildBlockout({ seed = 1, onProgress = () => {}, yieldFn = async () => {} } = {}) {
  const rng = createRng(seed);
  const vis = { p: [], n: [], c: [] }, col = { p: [] };
  const boxes = [];
  const stage = async (f, label) => { onProgress(f, label); await yieldFn(); };

  // ---------- geometry helpers ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** Add a triangle, flipping its winding so the normal points away from `inside` (a point inside the solid). */
  function tri(a, b, c, inside, color, visible, collide) {
    let n = cross(sub(b, a), sub(c, a));
    if (dot(n, sub(a, inside)) < 0) { [b, c] = [c, b]; n = n.map((v) => -v); }
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = n.map((v) => v / l);
    for (const v of [a, b, c]) {
      if (visible) { vis.p.push(...v); vis.n.push(...n); vis.c.push(...color); }
      if (collide) col.p.push(...v);
    }
  }
  const jitter = (c) => { const k = 1 + rng.range(-0.04, 0.04); return c.map((v) => Math.min(1, v * k)); };

  /** Axis-aligned solid box. kind 'box'. */
  function box(x0, y0, z0, x1, y1, z1, color, surface = 'concrete', o = {}) {
    if (x1 - x0 <= 0 || y1 - y0 <= 0 || z1 - z0 <= 0) return;
    const c = jitter(color), mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]) {
      tri(P[f[0]], P[f[1]], P[f[2]], mid, c, true, o.collide !== false);
      tri(P[f[0]], P[f[2]], P[f[3]], mid, c, true, o.collide !== false);
    }
    boxes.push({ min: [x0, y0, z0], max: [x1, y1, z1], surface, kind: 'box' });
  }
  /** Flat coloured marking on the floor (visual only). */
  function decal(x0, z0, x1, z1, color) {
    const y = 0.015, below = [(x0 + x1) / 2, y - 1, (z0 + z1) / 2];
    tri([x0, y, z0], [x1, y, z0], [x1, y, z1], below, color, true, false);
    tri([x0, y, z0], [x1, y, z1], [x0, y, z1], below, color, true, false);
  }
  /** Ramp (triangular prism) rising from its low edge to `h` at the far edge. dir '+x' '-x' '+z' '-z' = direction of rising. */
  function ramp(x0, z0, x1, z1, h, dir, color = COL.dark) {
    const alongX = dir[1] === 'x', rise = dir[0] === '+' ? 1 : -1;
    const [a0, a1, s0, s1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    const lo = rise > 0 ? a0 : a1, hi = rise > 0 ? a1 : a0;
    const pt = (a, y, s) => (alongX ? [a, y, s] : [s, y, a]);
    const L0 = pt(lo, 0, s0), B0 = pt(hi, 0, s0), T0 = pt(hi, h, s0), L1 = pt(lo, 0, s1), B1 = pt(hi, 0, s1), T1 = pt(hi, h, s1);
    const mid = [(x0 + x1) / 2, h / 3, (z0 + z1) / 2], c = jitter(color);
    for (const t of [[L0, B0, T0], [L1, B1, T1], [L0, B0, B1], [L0, B1, L1], [B0, T0, T1], [B0, T1, B1], [L0, T0, T1], [L0, T1, L1]]) tri(t[0], t[1], t[2], mid, c, true, true);
    boxes.push({ min: [Math.min(x0, x1), 0, Math.min(z0, z1)], max: [Math.max(x0, x1), h, Math.max(z0, z1)], surface: 'concrete', kind: 'ramp', dir, rise: h });
  }
  /** Staircase: `steps` slabs of `rise` × `run` going up in direction dir from the low edge. */
  function stairs(xLow, z0, zWide, dir, steps, rise, run) {
    for (let k = 1; k <= steps; k++) {
      const a = xLow, d0 = (k - 1) * run, d1 = k * run;
      if (dir === '-x') box(a - d1, 0, z0, a - d0, k * rise, z0 + zWide, COL.concrete, 'concrete');
      else if (dir === '+x') box(a + d0, 0, z0, a + d1, k * rise, z0 + zWide, COL.concrete, 'concrete');
    }
    boxes.filter((b) => b.kind === 'box').slice(-steps).forEach((b, i) => { b.kind = 'step'; b.step = i + 1; });
  }
  const crate = (x, z, w, d, h, color = COL.wood) => box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, color, 'wood');

  /**
   * Straight wall along one axis with optional gaps. gap.type: 'open' (full gap), 'door' (lintel at 2.6 m),
   * 'window' (sill 1.0 m, head 2.4 m), 'vent' (opening under 1.4 m: crouch only).
   */
  function wall(axis, c, a0, a1, h, gaps = [], t = 0.6, color = COL.concrete) {
    const put = (s0, s1, y0, y1, col2 = color) => (axis === 'x'
      ? box(s0, y0, c - t / 2, s1, y1, c + t / 2, col2, 'concrete') : box(c - t / 2, y0, s0, c + t / 2, y1, s1, col2, 'concrete'));
    let cur = a0 - t / 2;
    for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      put(cur, g.a, 0, h);
      if (g.type === 'door') put(g.a, g.b, DOOR_TOP, h);
      else if (g.type === 'vent') put(g.a, g.b, VENT_TOP, h, COL.dark);
      else if (g.type === 'window') { put(g.a, g.b, 0, SILL); put(g.a, g.b, WIN_TOP, h); }
      cur = g.b;
    }
    put(cur, a1 + t / 2, 0, h);
  }
  const gap = (a, b, type = 'open') => ({ a, b, type });

  // ---------- 1. ground + outer walls ----------
  await stage(0.05, 'Ground and outer walls');
  box(-50, -1, -40, 50, 0, 40, COL.sand, 'sand');
  wall('x', -40, -50, 50, HO, [], 1, COL.dark); wall('x', 40, -50, 50, HO, [], 1, COL.dark);
  wall('z', -50, -40, 40, HO, [], 1, COL.dark); wall('z', 50, -40, 40, HO, [], 1, COL.dark);

  // ---------- 2. lanes, rooms, doors ----------
  await stage(0.2, 'Walls and doors');
  wall('x', 26, -10, -4, H); wall('x', 26, 4, 10, H);                                          // T street / mid entrance
  wall('z', -10, -22, 22, H, [gap(-2, 4, 'door'), gap(7, 9, 'vent'), gap(12, 18, 'door')]);    // mid west (crouch vent)
  wall('z', 10, -22, 22, H, [gap(-2, 4, 'door'), gap(-10, -6, 'window'), gap(12, 18, 'door')]); // mid east (window)
  wall('z', -26, -16, 26, H, [gap(3, 7, 'door'), gap(19, 23, 'door')]);                        // long lane inner wall
  wall('z', 26, -16, 26, H, [gap(3, 7, 'door'), gap(15, 19, 'door')]);                         // tunnels lane inner wall
  wall('x', -16, -46, -26, H, [gap(-40, -34)]);                                                // A site south (long exit)
  wall('x', -16, 26, 46, H, [gap(34, 40)]);                                                    // B site south (tunnels exit)
  wall('z', -26, -38, -16, H, [gap(-36, -28), gap(-23, -19)]);                                 // A site east (CT + short entrances)
  wall('z', 26, -38, -16, H, [gap(-36, -28), gap(-24, -19)]);                                  // B site west
  wall('x', -26, -12, -4, H); wall('x', -26, 4, 12, H);                                        // CT room front
  wall('z', -12, -38, -26, H, [gap(-36, -30)]); wall('z', 12, -38, -26, H, [gap(-36, -30)]);   // CT room sides
  wall('x', 8, -46, -40, 1.4); wall('z', -36, 4, 12, 1.4); wall('z', 36, 2, 10, 1.4);          // low cover walls
  wall('x', 33, -24, -17, 1.4); wall('x', 33, 17, 24, 1.4);

  // ---------- 3. features ----------
  await stage(0.4, 'Stairs, ramps and cover');
  box(-46, 0, -38, -41, 1.2, -32, COL.concrete);                                                // A platform (1.2 m)
  stairs(-38.6, -37, 4, '-x', 6, 0.2, 0.4);                                                     // A stairs: 6 × 0.2 m rise
  ramp(36, -37, 41, -32, 1.2, '+x');                                                            // B ramp (13.5°) …
  box(41, 0, -38, 46, 1.2, -31, COL.concrete);                                                  // … onto B platform
  crate(-33, -30, 2, 2, 1.4); crate(-30, -24, 1.6, 1.6, 0.9); crate(-36, -26, 2, 2, 2.0);      // site A cover
  crate(30, -30, 2, 2, 1.4); crate(33, -24, 1.6, 1.6, 0.9); crate(36, -27, 2, 2, 2.0); crate(29, -22, 1.2, 3, 1.4); // site B
  crate(0, 0, 3, 3, 1.4, COL.metal); crate(-6, 14, 2, 2, 0.9); crate(6, -12, 2, 2, 0.9); crate(0, -14, 2.4, 1.2, 1.4);  // mid
  crate(-8, -8, 1.2, 1.2, 0.9); crate(8, 6, 1.2, 1.2, 0.9);                                    // window / vent hop crates
  crate(-40, -8, 2, 2, 1.4); crate(-32, 14, 2, 2, 0.9); crate(-42, 18, 2.4, 2.4, 2.0);          // long lane
  crate(40, -6, 2, 2, 1.4); crate(32, 12, 2, 2, 0.9); crate(42, 20, 2.4, 2.4, 2.0);            // tunnels lane
  crate(-18, 10, 2, 2, 0.9); crate(18, 10, 2, 2, 1.4); crate(-18, -14, 3, 3, 1.4); crate(18, -14, 3, 3, 1.4);  // plazas
  crate(-20, 33, 2, 2, 1.4); crate(20, 33, 2, 2, 1.4); crate(-30, 31, 1.6, 1.6, 0.9); crate(30, 31, 1.6, 1.6, 0.9); // T street

  // ---------- 4. seeded clutter (kept clear of walls so every lane stays open) ----------
  await stage(0.55, 'Props');
  const areas = [[-44, -28, -12, 24], [28, 44, -12, 24], [-24, -12, -20, 22], [12, 24, -20, 22], [-8, 8, -18, 20]];
  const free = (x0, z0, x1, z1, m) => !boxes.some((b) => b.kind !== 'step' && b.max[1] > 0.3 && b.min[0] - m < x1 && b.max[0] + m > x0 && b.min[2] - m < z1 && b.max[2] + m > z0);
  for (const [ax0, ax1, az0, az1] of areas) {
    for (let k = 0, placed = 0; k < 30 && placed < 3; k++) {
      const w = rng.pick([1.2, 1.6, 2.0]), d = rng.pick([1.2, 1.6, 2.0]), h = rng.pick([0.9, 1.4, 2.0]);
      const x = rng.range(ax0 + 2, ax1 - 2), z = rng.range(az0 + 2, az1 - 2);
      if (free(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 2.2)) { crate(x, z, w, d, h); placed++; }
    }
  }

  // ---------- 5. markings, zones, spawns ----------
  await stage(0.7, 'Spawns and zones');
  decal(-8, 29, 8, 37, COL.tBuy); decal(-8, -37, 8, -29, COL.ctBuy); decal(-38, -34, -28, -22, COL.site); decal(28, -34, 37, -22, COL.site);
  const B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const zones = { siteA: B3(-38, 0, -34, -28, 3, -22), siteB: B3(28, 0, -34, 37, 3, -22), buyT: B3(-14, 0, 26, 14, 3, 39), buyCT: B3(-14, 0, -39, 14, 3, -26), kill: [] };
  const bounds = B3(-49.5, -1, -39.5, 49.5, 12, 39.5);
  const spawn = (name, x, z, yaw) => ({ name, position: new THREE.Vector3(x, 0, z), yaw });
  const spawns = { t: [], ct: [], dm: [] };
  for (let i = 0; i < 5; i++) { spawns.t.push(spawn(`spawn_t_0${i + 1}`, -4 + i * 2, 33, 0)); spawns.ct.push(spawn(`spawn_ct_0${i + 1}`, -4 + i * 2, -33, Math.PI)); }

  // deathmatch spawns: farthest-point sampling over cells reachable from the T spawn that also have 1.5 m of open space around them
  const CELL = 0.5, GX = 200, GZ = 160;
  const occupy = (infl) => {
    const g = new Uint8Array(GX * GZ);
    for (const b of boxes) {
      if (b.kind === 'ramp' || b.kind === 'step' || b.max[1] <= 0.35 || b.min[1] >= 1.8) continue;
      const i0 = Math.max(0, Math.floor((b.min[0] - infl + 50) / CELL)), i1 = Math.min(GX - 1, Math.floor((b.max[0] + infl + 50) / CELL));
      const j0 = Math.max(0, Math.floor((b.min[2] - infl + 40) / CELL)), j1 = Math.min(GZ - 1, Math.floor((b.max[2] + infl + 40) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * GX + i] = 1;
    }
    return g;
  };
  const blocked = occupy(0.5), roomy = occupy(1.5);
  const seen = new Uint8Array(GX * GZ), queue = [Math.floor((33 + 40) / CELL) * GX + Math.floor(50 / CELL)];
  seen[queue[0]] = 1;
  for (let q = 0; q < queue.length; q++) {
    const cur = queue[q], ci = cur % GX, cj = (cur / GX) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = ci + di, nj = cj + dj, n = nj * GX + ni;
      if (ni >= 0 && nj >= 0 && ni < GX && nj < GZ && !blocked[n] && !seen[n]) { seen[n] = 1; queue.push(n); }
    }
  }
  const cand = [];
  for (let j = 4; j < GZ - 4; j += 4) for (let i = 4; i < GX - 4; i += 4) if (seen[j * GX + i] && !roomy[j * GX + i]) cand.push([-50 + (i + 0.5) * CELL, -40 + (j + 0.5) * CELL]);
  const pts = [rng.pick(cand)];
  while (pts.length < 16) {
    let best = null, bd = -1;
    for (const c of cand) { const d = Math.min(...pts.map((p) => Math.hypot(c[0] - p[0], c[1] - p[1]))); if (d > bd) { bd = d; best = c; } }
    pts.push(best);
  }
  pts.forEach(([x, z], k) => spawns.dm.push(spawn(`spawn_dm_${String(k + 1).padStart(2, '0')}`, x, z, Math.atan2(x, z)))); // face the map centre

  // ---------- 6. meshes ----------
  await stage(0.9, 'Building meshes');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vis.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(vis.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(vis.c, 3));
  g.computeBoundingSphere(); g.computeBoundingBox();
  const visual = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  visual.name = 'map_visual';
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(col.p, 3));
  cg.computeBoundingSphere(); cg.computeBoundingBox();
  const collision = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ visible: false }));
  collision.name = 'collision_static'; collision.visible = false;
  const scene = new THREE.Group();
  scene.name = 'map_blockout';
  scene.add(visual, collision);
  for (const s of [...spawns.t, ...spawns.ct, ...spawns.dm]) {        // empties named like a GLB map would have them
    const o = new THREE.Object3D(); o.name = s.name; o.position.copy(s.position); o.rotation.y = s.yaw; scene.add(o);
  }
  await stage(1, 'Done');
  return { id: 'blockout', name: 'Blockout', source: 'blockout', version: BLOCKOUT_VERSION, seed, scene, colliders: [collision],
    spawns, zones, bounds, waypoints: [], boxes, warnings: [] };
}
