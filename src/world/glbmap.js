import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const DRACO = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/';
const FILES = { main: '../../assets/models/map.glb' };

/** Turn a loaded glTF root into MapData using the naming convention. */
export function parseMap(root, id = 'main') {
  const scene = new THREE.Group();
  scene.add(root);
  root.updateMatrixWorld(true);
  const colliders = [], visible = [], warnings = [], waypoints = [];
  const spawns = { t: [], ct: [], dm: [] };
  const zones = { siteA: null, siteB: null, buyT: null, buyCT: null, kill: [] };
  const ZONE = { zone_site_a: 'siteA', zone_site_b: 'siteB', zone_buy_t: 'buyT', zone_buy_ct: 'buyCT' };
  let bounds = null;
  const hide = (o) => o.traverse((c) => { c.visible = false; });
  root.traverse((o) => {
    const n = o.name.toLowerCase();
    const s = /^spawn_(t|ct|dm)_\d+/.exec(n);
    if (s) {
      const q = o.getWorldQuaternion(new THREE.Quaternion());
      spawns[s[1]].push({ name: n, position: o.getWorldPosition(new THREE.Vector3()), yaw: new THREE.Euler().setFromQuaternion(q, 'YXZ').y });
    } else if (ZONE[n]) { zones[ZONE[n]] = new THREE.Box3().setFromObject(o); hide(o); }
    else if (n.startsWith('kill_')) { zones.kill.push(new THREE.Box3().setFromObject(o)); hide(o); }
    else if (n === 'bounds') { bounds = new THREE.Box3().setFromObject(o); hide(o); }
    else if (n.startsWith('wp_')) waypoints.push(o.getWorldPosition(new THREE.Vector3()));
    else if (n.startsWith('collision_')) { o.traverse((c) => { if (c.isMesh) colliders.push(c); }); hide(o); }
    else if (o.isMesh) visible.push(o);
  });
  if (!colliders.length) { colliders.push(...visible.filter((m) => m.visible)); warnings.push('No collision_* meshes: using visible meshes (slow)'); }
  if (!bounds) bounds = new THREE.Box3().setFromObject(root).expandByScalar(2);
  if (!spawns.dm.length) spawns.dm = [...spawns.t, ...spawns.ct];
  return { id, name: id, source: 'glb', scene, colliders, spawns, zones, bounds, waypoints, boxes: [], warnings };
}

/** Download + parse a GLB map. Rejects if the file is missing or has no team spawns. */
export async function loadGlbMap(id, onProgress = () => {}) {
  const draco = new DRACOLoader().setDecoderPath(DRACO);
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf = await loader.loadAsync(new URL(FILES[id], import.meta.url).href, (e) => { if (e.total) onProgress(e.loaded / e.total, 'Downloading map'); });
    const data = parseMap(gltf.scene, id);
    if (!data.spawns.t.length || !data.spawns.ct.length) throw new Error('no team spawns');
    return data;
  } finally { draco.dispose(); }
}
