import { buildBlockout } from './blockout.js';

/**
 * MapData (returned by loadMap):
 *  id, name, source ('blockout' | 'glb'), warnings[]
 *  scene      THREE.Group with the visible map (add it to your THREE.Scene)
 *  colliders  THREE.Mesh[] with invisible simplified collision geometry (what the BVH is built from, P3.3)
 *  spawns     { t:[Spawn], ct:[Spawn], dm:[Spawn] }, Spawn = { name, position: Vector3, yaw }  (yaw in PlayerCommand convention: 0 faces -Z, + turns left)
 *  zones      { siteA, siteB, buyT, buyCT: Box3, kill: Box3[] }
 *  bounds     Box3 (playable area; leaving it for long = teleport back)
 *  waypoints  [] optional bot waypoints (empty = auto nav grid, P6.2)
 *  boxes      axis-aligned solids [{min,max,surface,kind}] for tools / nav / tests (blockout only)
 */
export const MAPS = { blockout: { id: 'blockout', name: 'Blockout' }, main: { id: 'main', name: 'Main' } };

/** Next paint (so a loading screen can update between stages); falls back to a timer outside browsers. */
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

/** Checks a MapData against the convention. Returns a list of human-readable problems (empty = fine). */
export function validateMap(d) {
  const w = [];
  const need = (c, msg) => { if (!c) w.push(msg); };
  need(d && d.scene, 'no scene');
  need(d.colliders && d.colliders.length > 0, 'no collision meshes');
  for (const [k, n] of [['t', 5], ['ct', 5]]) need(d.spawns && d.spawns[k] && d.spawns[k].length >= 1, `no ${k.toUpperCase()} spawns (need ${n})`);
  need(d.spawns && d.spawns.dm && d.spawns.dm.length >= 1, 'no deathmatch spawns (team spawns will be reused)');
  for (const z of ['siteA', 'siteB', 'buyT', 'buyCT']) need(d.zones && d.zones[z], `missing zone ${z}`);
  need(d.bounds, 'missing bounds');
  if (d.bounds && d.spawns) {
    for (const s of [...(d.spawns.t || []), ...(d.spawns.ct || []), ...(d.spawns.dm || [])]) need(d.bounds.containsPoint(s.position), `${s.name} is outside the bounds`);
  }
  return w;
}

/**
 * Load a map by id. Resolves to MapData. onProgress(fraction 0..1, label) is called as it goes.
 * Unknown ids fall back to the blockout (with a warning in data.warnings).
 */
export async function loadMap(id = 'blockout', { onProgress = () => {}, seed = 1 } = {}) {
  const report = (f, label) => onProgress(Math.max(0, Math.min(1, f)), label);
  report(0, 'Starting');
  let data;
  const blockout = () => buildBlockout({ seed, yieldFn: nextFrame, onProgress: (p, l) => report(p * 0.92, l) });
  if (id === 'blockout') data = await blockout();
  else {
    try {
      if (id !== 'main') throw new Error('unknown id');
      const { loadGlbMap } = await import('./glbmap.js');
      data = await loadGlbMap(id, (p, l) => report(p * 0.92, l));
    } catch (e) {
      console.warn(`[maploader] map "${id}" failed (${e.message}), using the blockout`);
      data = await blockout();
      data.warnings.push(`Map "${id}" not found or failed to load: using the blockout`);
    }
  }
  report(0.95, 'Checking map');
  for (const msg of validateMap(data)) { data.warnings.push(msg); console.warn('[maploader]', data.id, msg); }
  await nextFrame();
  report(1, 'Ready');
  return data;
}

/** Free GPU memory of a loaded map (geometries + materials). */
export function disposeMap(d) {
  d.scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}
