import * as THREE from 'three';
import { getSettings } from '../core/storage.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export const TEAM = { t: 0xffb45a, ct: 0x6f9dff };
const PIVOT = { torso: [0, 0, 0], head: [0, 0, 0], armL: [0.24, 1.38, 0], armR: [-0.24, 1.38, 0], legL: [0.11, 0.92, 0], legR: [-0.11, 0.92, 0] };
const BOX = { torso: [0.46, 0.6, 0.26, 0, 1.22], head: [0.26, 0.28, 0.26, 0, 1.66], armL: [0.12, 0.6, 0.12, 0, -0.3], armR: [0.12, 0.6, 0.12, 0, -0.3], legL: [0.17, 0.92, 0.2, 0, -0.46], legR: [0.17, 0.92, 0.2, 0, -0.46] };
// held guns: file, length (m), rotation y that turns the barrel to +Z
const GUNS = { pistol: ['weapon_pistol_world', 0.28, 0], rifle: ['weapon_rifle_world', 0.85, Math.PI / 2] };

const teamColor = (t) => (getSettings().game.colorblind ? { t: 0xffee00, ct: 0x2244ff } : TEAM)[t];

export function animState({ speed = 0, crouched = false, grounded = true, dead = false }) {
  if (dead) return 'death';
  if (!grounded) return 'jump';
  if (crouched) return speed > 0.2 ? 'crouch_walk' : 'crouch_idle';
  return speed > 3.5 ? 'run' : speed > 0.2 ? 'walk' : 'idle';
}
/** Limb for a point of the unrigged soldier (1.8 m, feet at 0, facing +Z). */
export function partOf(x, y) {
  if (y > 0.75 && y < 1.45 && Math.abs(x) > 0.26) return x < 0 ? 'armR' : 'armL';
  if (y < 0.92) return x < 0 ? 'legR' : 'legL';
  return y > 1.52 ? 'head' : 'torso';
}
export function splitSoldier(root) {
  root.updateMatrixWorld(true);
  let mesh = null;
  root.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, k = 1.8 / (max.y - min.y);
  g.translate(0, -min.y, 0).scale(k, k, k);
  const p = g.attributes.position, pick = Object.fromEntries(Object.keys(PIVOT).map((n) => [n, []]));
  for (let i = 0; i < p.count; i += 3) pick[partOf((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3)].push(i, i + 1, i + 2);
  const parts = {};
  for (const [name, ids] of Object.entries(pick)) {
    const out = new THREE.BufferGeometry();
    for (const [key, a] of Object.entries(g.attributes)) {
      const arr = [];
      for (const i of ids) for (let c = 0; c < a.itemSize; c++) arr.push(a.getComponent(i, c));
      out.setAttribute(key, new THREE.Float32BufferAttribute(arr, a.itemSize));
    }
    parts[name] = out.translate(-PIVOT[name][0], -PIVOT[name][1], -PIVOT[name][2]);
  }
  return { parts, map: mesh.material.map };
}

const cache = {};
const load = (file, done) => (cache[file] ||= new GLTFLoader().loadAsync(new URL(`../../assets/models/${file}.glb`, import.meta.url).href)
  .then(done).catch((e) => { console.warn(`[character] ${file}: ${e.message} (placeholder shown)`); return null; }));

function fitGun(g, len, ry) {
  const m = g.scene, v = new THREE.Vector3(), box = new THREE.Box3();
  m.rotation.y = ry; m.updateMatrixWorld(true);
  m.traverse((o) => { if (!o.isMesh) return; for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); if (Number.isFinite(v.x + v.y + v.z)) box.expandByPoint(v); } });
  const size = box.getSize(v), k = len / Math.max(size.x, size.z);
  m.scale.setScalar(k);
  m.position.copy(box.getCenter(v)).multiplyScalar(-k);
  return m;
}

/** A gun built from boxes for weapons that have no model file. dir: +1 muzzle toward +z, -1 toward -z. */
export function boxGun(id, len, mat, dir = 1) {
  const g = new THREE.Group(), sniper = id === 'sniper';
  const add = (w, h, l, y, z, tilt = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l * len), mat); m.position.set(0, y, z * len * dir); m.rotation.x = tilt * dir; g.add(m); };
  add(0.06, 0.09, 0.45, 0, 0);                                        // receiver
  add(0.028, 0.028, sniper ? 0.42 : 0.3, 0.015, sniper ? 0.42 : 0.36); // barrel
  add(0.05, 0.08, 0.24, -0.015, -0.34);                                // stock
  add(0.035, sniper ? 0.07 : 0.16, 0.1, sniper ? -0.07 : -0.11, 0.08, -0.15); // magazine
  add(0.04, 0.1, 0.08, -0.08, -0.14, 0.35);                            // grip
  if (sniper) { add(0.045, 0.045, 0.32, 0.09, 0); add(0.02, 0.05, 0.05, 0.055, 0); } // scope
  return g;
}

/** A soldier with procedural animation. update(flags, dt) takes {speed, crouched, grounded, dead, reloading}. */
export function createCharacter({ team = 't', weapon = 'rifle' } = {}) {
  const group = new THREE.Group(), body = new THREE.Group(), pivots = {};
  group.add(body);
  const tinted = new THREE.MeshLambertMaterial({ color: teamColor(team) }), plain = new THREE.MeshLambertMaterial({ color: 0xc8b090 }), dark = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const matOf = (n) => (n === 'torso' || n.startsWith('arm') ? tinted : plain);
  for (const [name, [w, h, d, x, y]] of Object.entries(BOX)) {
    const piv = pivots[name] = new THREE.Group();
    piv.position.fromArray(PIVOT[name]);
    piv.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, 0), matOf(name)));
    body.add(piv);
  }
  const gun = new THREE.Group(), len = GUNS[weapon]?.[1] || { smg: 0.55, sniper: 0.95 }[weapon] || 0.6;
  gun.add(weapon === 'smg' || weapon === 'sniper' ? boxGun(weapon, len, dark) : new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, len), dark));
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd070 }));
  flash.position.z = len / 2 + 0.05; flash.visible = false;
  body.add(gun); gun.add(flash);

  load('player', (g) => splitSoldier(g.scene)).then((s) => {
    if (!s) return;
    for (const m of [tinted, plain]) { m.map = s.map; m.needsUpdate = true; }
    plain.color.set(0xffffff);
    for (const [name, piv] of Object.entries(pivots)) piv.children[0].geometry = s.parts[name];
  });
  if (GUNS[weapon]) {
    const [file, l, ry] = GUNS[weapon];
    load(file, (g) => fitGun(g, l, ry)).then((m) => { if (!m) return; const copy = clone(m); copy.traverse((o) => { o.frustumCulled = false; }); gun.remove(gun.children[0]); gun.add(copy); });
  }

  let phase = 0, dying = 0, shot = 0, hurt = 0, breath = Math.random() * 6;
  return {
    group, gun, state: 'idle', opacity: 1,
    weapon,
    shoot() { shot = 0.1; },
    hit() { hurt = 0.18; },
    setTeam(t) { tinted.color.set(teamColor(t)); },
    update(f, dt) {
      this.state = animState(f);
      const dead = this.state === 'death';
      dying = dead ? dying + dt : 0;
      this.opacity = dying > 1.2 ? Math.max(0, 1 - (dying - 1.2) / 0.5) : 1;
      for (const m of [tinted, plain, dark]) { m.transparent = this.opacity < 1; m.opacity = this.opacity; }
      group.visible = this.opacity > 0;
      const fall = Math.min(1, dying / 0.5);
      body.rotation.x = -fall * Math.PI / 2; body.position.y = fall * 0.15;
      shot = Math.max(0, shot - dt);
      flash.visible = !dead && shot > 0.04;
      if (dead) return this.state;
      const crouch = this.state.startsWith('crouch'), jump = this.state === 'jump', drop = crouch ? 0.45 : 0;
      phase += (f.speed || 0) * dt * 2.4;
      const swing = Math.sin(phase) * (this.state === 'run' ? 0.8 : (f.speed || 0) > 0.2 ? 0.45 : 0);
      // alive: breathing and looking around when still, a jolt backwards when hit
      const still = (f.speed || 0) < 0.2, up = still ? Math.sin((breath += dt) * 2.2) * 0.012 : 0;
      hurt = Math.max(0, hurt - dt);
      body.rotation.x = -(hurt / 0.18) * 0.18;
      pivots.head.rotation.y = still ? Math.sin(breath * 0.7) * 0.3 : 0;
      for (const [name, piv] of Object.entries(pivots)) piv.position.y = PIVOT[name][1] - drop + (name.startsWith('leg') ? 0 : up);
      for (const [name, sign, air] of [['legL', 1, -0.6], ['legR', -1, 0.3]]) { pivots[name].rotation.x = jump ? air : swing * sign; pivots[name].scale.y = crouch ? 0.5 : 1; }
      const arm = f.reloading ? -0.7 : -1.25;
      pivots.armR.rotation.set(arm, 0, 0.55); pivots.armL.rotation.set(arm, 0, -0.55);
      gun.position.set(-0.1, 1.2 - drop - (f.reloading ? 0.15 : 0), 0.42 - shot * 0.4);
      gun.rotation.x = f.reloading ? 0.5 : 0;
      return this.state;
    },
  };
}
