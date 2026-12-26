import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TIERS = {
  low: { pr: 1, shadow: 0, aniso: 1, far: 110, env: false, post: false },
  med: { pr: 1.5, shadow: 0, aniso: 4, far: 180, env: true, post: false },
  high: { pr: 2, shadow: 2048, aniso: 8, far: 400, env: true, post: true },     // post: desktop only
};
export const pickTier = (quality, device) => (quality !== 'auto' ? quality : device.memoryGB > 0 && device.memoryGB <= 2 ? 'low' : { low: 'low', mid: 'med', high: 'high' }[device.tier] || 'med');
const HORIZON = 0xbfd2e6, ZENITH = 0x5f8fd0;

/** Auto quality: lower the render scale when frames are slow, raise it when there is room. */
export function createDynamicResolution() {
  let scale = 1, sum = 0, n = 0;
  return {
    get scale() { return scale; },
    update(ms) {
      sum += Math.min(ms, 100);
      if (++n < 90) return false;
      const avg = sum / n, next = avg > 20 ? Math.max(0.6, scale - 0.1) : avg < 17.5 ? Math.min(1, scale + 0.05) : scale;
      sum = n = 0;
      if (next === scale) return false;
      scale = next;
      return true;
    },
  };
}

/** Merge static meshes that share a material, per map zone (keeps frustum culling useful). Originals stay, hidden. */
export function batchStatic(root, cell = 24) {
  root.updateMatrixWorld(true);
  const groups = new Map(), c = new THREE.Vector3(), inverse = root.matrixWorld.clone().invert();
  root.traverseVisible((m) => {
    if (!m.isMesh || m.isSkinnedMesh || m.children.length || Array.isArray(m.material) || !(m.geometry.attributes.position.array instanceof Float32Array)) return;
    m.geometry.computeBoundingBox();
    m.geometry.boundingBox.getCenter(c).applyMatrix4(m.matrixWorld);
    const key = [m.material.uuid, Math.floor(c.x / cell), Math.floor(c.z / cell), Object.keys(m.geometry.attributes).sort(), !!m.geometry.index].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  });
  let saved = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map((m) => m.geometry.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld))));
    if (!merged) continue;
    root.add(new THREE.Mesh(merged, list[0].material));
    for (const m of list) m.visible = false;
    saved += list.length - 1;
  }
  return saved;
}

/** Sky, fog, environment light, shadows, texture filtering, tone mapping and (High on PC) bloom + AA. */
export function createGraphics(renderer, device) {
  let tier = TIERS.med, scene = null, sun = null, composer = null, frames = 0, sky = null, env = null, size = [1, 1];
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  function skyTexture() {
    const n = 64, data = new Uint8Array(n * 4), low = new THREE.Color(HORIZON), high = new THREE.Color(ZENITH), c = new THREE.Color();
    for (let i = 0; i < n; i++) { c.copy(low).lerp(high, Math.max(0, i / (n - 1) - 0.5) * 2).convertLinearToSRGB(); data.set([c.r * 255, c.g * 255, c.b * 255, 255], i * 4); }
    const t = new THREE.DataTexture(data, 1, n);
    Object.assign(t, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
    return t;
  }
  function dress() {
    scene.traverse((o) => {
      if (o.isHemisphereLight) o.intensity = tier.env ? 0.8 : 1.5;
      if (o.isDirectionalLight) sun = o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = !!tier.shadow && !o.material.transparent;
      const map = o.material.map;
      if (map && map.anisotropy !== tier.aniso) { map.anisotropy = tier.aniso; map.needsUpdate = !!map.image; }
    });
  }
  function prepare(next, camera) {
    scene = next; sun = null;
    sky ||= skyTexture();
    scene.background = sky;
    scene.fog = new THREE.Fog(HORIZON, tier.far * 0.45, tier.far);
    camera.far = tier.far + 50;
    camera.updateProjectionMatrix();
    try {
      if (tier.env && !env) { const pm = new THREE.PMREMGenerator(renderer); env = pm.fromEquirectangular(sky).texture; pm.dispose(); }
    } catch (e) { console.warn('[graphics] no environment light:', e.message); }
    scene.environment = tier.env ? env : null;
    scene.environmentIntensity = 0.5;
    dress();
    if (sun && tier.shadow) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(tier.shadow, tier.shadow);
      Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 90 });
      sun.shadow.bias = -0.0006;
      scene.add(sun.target);
    }
    composer = null;
    if (tier.post && !device.isMobile) buildPost(next, camera);
  }
  async function buildPost(forScene, camera) {
    try {
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { SMAAPass }] = await Promise.all(
        ['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass', 'SMAAPass'].map((f) => import(`three/addons/postprocessing/${f}.js`)));
      if (forScene !== scene) return;
      const c = new EffectComposer(renderer);
      for (const pass of [new RenderPass(forScene, camera), new UnrealBloomPass(new THREE.Vector2(...size), 0.2, 0.4, 0.92), new OutputPass(), new SMAAPass(...size)]) c.addPass(pass);
      c.setSize(...size);
      composer = c;
    } catch (e) { console.warn('[graphics] post-processing off:', e.message); }
  }
  return {
    get tier() { return tier; },
    set(name) {
      tier = TIERS[name];
      if (renderer.shadowMap) { renderer.shadowMap.enabled = !!tier.shadow; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
      scene = null; composer = null;
    },
    resize(w, h) { size = [w, h]; composer?.setSize(w, h); },
    render(next, camera) {
      if (next !== scene) prepare(next, camera);
      else if (++frames % 120 === 0) dress();                       // models that finished loading later
      if (sun && tier.shadow) { sun.position.copy(camera.position).add({ x: 15, y: 30, z: 8 }); sun.target.position.copy(camera.position); }
      if (composer) composer.render(); else renderer.render(scene, camera);
    },
  };
}
