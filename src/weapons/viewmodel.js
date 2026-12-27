import * as THREE from 'three';
import { getSettings } from '../core/storage.js';
import { boxGun } from '../entities/character.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// length (m), centre x, y, z in camera space, rotation x, rotation y. Gun GLBs point along +X, the knife along +Y.
const FIT = {
  pistol: [0.55, 0.1, -0.2, -0.45, 0, Math.PI / 2], rifle: [0.85, 0.12, -0.2, -0.5, 0, Math.PI / 2],
  shotgun: [0.8, 0.18, -0.2, -0.6, 0, Math.PI / 2], knife: [0.35, 0.25, -0.22, -0.45, -1.2, 0],
  smg: [0.45, 0.2, -0.2, -0.5], sniper: [0.95, 0.2, -0.2, -0.65],   // no model: box
};

export function createViewModel(camera) {
  const root = new THREE.Group(), holders = {}, loader = new GLTFLoader(), v = new THREE.Vector3();
  camera.add(root);
  for (const [id, [len, x, y, z, rx, ry]] of Object.entries(FIT)) {
    const h = holders[id] = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f33 });
    const box = rx === undefined ? boxGun(id, len, dark, -1) : new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, len), dark);
    if (rx === undefined) {                                  // forearms, so the box guns are not floating
      const sleeve = new THREE.MeshLambertMaterial({ color: 0x55684a });
      for (const [from, to] of [[[0.01, -0.08, len * 0.15], [0.15, -0.36, 0.5]], [[-0.02, -0.06, -len * 0.12], [-0.3, -0.36, 0.35]]]) {
        const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), arm = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, a.distanceTo(b)), sleeve);
        arm.lookAt(b.clone().sub(a)); arm.position.copy(a).add(b).multiplyScalar(0.5).add(new THREE.Vector3(x, y, z)); h.add(arm);
      }
    }
    box.position.set(x, y, z);
    h.add(box); h.visible = false; root.add(h);
    if (rx === undefined) continue;
    loader.loadAsync(new URL(`../../assets/models/weapon_${id}.glb`, import.meta.url).href).then((g) => {
      const m = g.scene;
      m.rotation.set(rx, ry, 0); m.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(m, true), size = b.getSize(new THREE.Vector3()), k = len / Math.max(size.x, size.y, size.z);
      m.scale.setScalar(k);
      m.position.set(x, y, z).addScaledVector(b.getCenter(v), -k);
      m.traverse((c) => { c.frustumCulled = false; });
      h.clear(); h.add(m);
    }).catch((e) => console.warn(`[viewmodel] ${id}: ${e.message} (box shown)`));
  }
  let t = 0, phase = 0, drawn = '', draw = 0, low = 0, sway = 0, lastYaw = null, lastY = null, air = 0, roll = 0, amp = 0;
  const clamp = (n, m) => Math.max(-m, Math.min(m, n));
  return {
    /** kick 0..1, lower = metres (reload), move = the living first-person player or null. Call after the camera is placed. */
    pose(id, visible, kick, lower, dt, move, yaw, strafe) {
      for (const k in holders) holders[k].visible = visible && k === id;
      if (!move) { lastYaw = lastY = null; return; }
      const s = move.state, on = getSettings().game.motion && camera.zoom === 1 ? 1 : 0, ease = (r) => 1 - Math.exp(-dt * r);
      if (id !== drawn) { drawn = id; draw = 0.16; }
      draw *= Math.exp(-dt * 10);
      low += (lower - low) * ease(12);
      amp += ((s.grounded ? Math.min(1, (s.speedNow || 0) / 5) : 0) - amp) * ease(10);
      phase += dt * (s.speedNow || 0) * 1.9; t += dt;
      const turn = lastYaw === null ? 0 : Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)); lastYaw = yaw;
      sway = clamp(sway + turn * 0.08, 0.04) * Math.exp(-dt * 10);
      const vy = lastY === null || !dt ? 0 : (move.pos.y - lastY) / dt; lastY = move.pos.y;
      air += ((s.grounded ? 0 : clamp(-vy * 0.008, 0.03)) - air) * ease(10);
      roll += (-strafe * 0.012 * on - roll) * ease(8);
      // x/y are scaled by the field of view so the gun keeps the same place on screen at any setting
      const k = Math.tan(camera.fov * Math.PI / 360), x = Math.sin(phase) * 0.012 * amp * on + sway;
      const y = -Math.abs(Math.cos(phase)) * 0.012 * amp * on + Math.sin(t * 1.7) * 0.003 + air - low - draw - 0.05;
      root.scale.set(k, k, 1);
      root.position.set(x * k, y * k, 0.06 + kick * 0.08);
      root.rotation.set(id === 'knife' ? -kick * 0.6 : kick * 0.05, sway * 1.5, low * 1.5);
      camera.position.y += Math.abs(Math.sin(phase)) * 0.025 * amp * on;
      camera.rotation.z = roll;
      camera.updateMatrixWorld(true);
    },
    muzzle(id) { const [len, x, y, z] = FIT[id]; root.updateMatrix(); return new THREE.Vector3(x, y + 0.05, z - len / 2).applyMatrix4(root.matrix); },
  };
}
