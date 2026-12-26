import * as THREE from 'three';
import { createArsenal, WEAPONS } from '../../weapons/weapons.js';
import { computeDamage } from '../damage.js';
import { createCharacter } from '../../entities/character.js';
import { rayHit } from '../../entities/hitboxes.js';
import { MOVE } from '../../config.js';
import { createViewModel } from '../../weapons/viewmodel.js';
import { createFx } from '../../weapons/fx.js';
import { look } from '../../input/input.js';
import { getSettings } from '../../core/storage.js';

const DUMMIES = [[-6, -5], [-3, -10], [0, -10, true], [3, -20], [6, -30]];
// moving soldiers: x, z, what they do
const MOVERS = [[0, -14, 'walk'], [0, -18, 'run'], [0, -24, 'crouch'], [-6, -27, 'jump'], [6, -14, 'shoot']];
const COLORS = { green: '#3f6', white: '#fff', yellow: '#fe3', cyan: '#3ef' };
import { emit } from '../../core/events.js';

const mesh = (w, h, d, x, y, z, color) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); return m; };

export function buildRangeMap() {
  const scene = new THREE.Group();
  const colliders = [mesh(20, 1, 40, 0, -0.5, -15, 0x8a8478), mesh(1, 4, 40, -10.5, 2, -15, 0x6d665c), mesh(1, 4, 40, 10.5, 2, -15, 0x6d665c), mesh(20, 4, 1, 0, 2, -35.5, 0x6d665c), mesh(20, 4, 1, 0, 2, 5.5, 0x6d665c)];
  scene.add(...colliders);
  const spawn = { name: 'range', position: new THREE.Vector3(), yaw: 0 };
  const blockers = DUMMIES.map(([x, z]) => mesh(0.55, 1.8, 0.3, x, 0.9, z, 0));   // movement only
  return { id: 'range', source: 'range', scene, colliders, blockers, spawns: { t: [spawn], ct: [], dm: [] }, zones: { kill: [] }, warnings: [],
    bounds: new THREE.Box3(new THREE.Vector3(-12, -2, -37), new THREE.Vector3(12, 8, 7)) };
}

/** Dummies, hitscan, box view model and a small HUD. */
export function createRange({ scene, camera, data, player }) {
  const arsenal = createArsenal({ infinite: true }), s = arsenal.state;
  const dummies = [...DUMMIES.map(([x, z, armored]) => [x, z, armored, 'stand']), ...MOVERS.map(([x, z, act]) => [x, z, false, act])].map(([x, z, armored, act]) => {
    const char = createCharacter({ team: armored ? 'ct' : 't', weapon: act === 'shoot' || act === 'run' ? 'rifle' : 'pistol' });
    scene.add(char.group);
    const d = { char, act, armored: !!armored, home: x, pos: new THREE.Vector3(x, 0, z), yaw: Math.PI, way: 1, t: 0, hp: 100, armor: armored ? 100 : 0, dead: 0, flags: { speed: 0, crouched: act === 'crouch', grounded: true } };
    place(d);
    char.update(d.flags, 0);
    return d;
  });
  function place(d) { d.char.group.position.copy(d.pos); d.char.group.rotation.y = d.yaw + Math.PI; }
  function drive(d, dt) {
    d.t += dt;
    const speed = { walk: 2.5, run: 5, crouch: 1.8 }[d.act];
    if (speed) {
      if (Math.abs(d.pos.x + d.way * speed * dt - d.home) > 4) d.way = -d.way;
      d.pos.x += d.way * speed * dt; d.yaw = -d.way * Math.PI / 2; d.flags.speed = speed;
    } else if (d.act === 'jump') {
      d.pos.y = Math.max(0, Math.sin(d.t * 3.5)) * 0.7; d.flags.grounded = d.pos.y < 0.02;
    } else if (d.act === 'shoot') {
      const c = d.t % 4;
      d.flags.reloading = c > 2.5;
      if (c < 2.5 && Math.floor(d.t * 3) !== Math.floor((d.t - dt) * 3)) d.char.shoot();
    }
    place(d);
  }
  scene.add(camera);
  const vm = createViewModel(camera), fx = createFx(scene, camera);
  const stats = { total: 0, burst: 0, start: 0, last: -9, shots: 0, hits: 0, heads: 0 };
  let frames = 0, clock = 0;

  const el = (id, css) => { document.getElementById(id)?.remove(); const e = document.createElement('div'); e.id = id; e.style.cssText = `position:fixed;left:50%;transform:translate(-50%,-50%);z-index:6;pointer-events:none;color:#fff;text-shadow:0 0 3px #000;font:14px sans-serif;white-space:nowrap;${css}`; document.body.append(e); return e; };
  const cross = el('cross', 'top:50%;border:1.5px solid #3f6;border-radius:50%;box-sizing:border-box');
  const marker = el('hitmarker', 'top:50%;font-size:26px');
  const info = el('dmginfo', 'top:60%');
  const dps = el('dps', 'top:76px');
  const ammo = el('ammo', 'bottom:14px;font-size:18px');
  const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  let flash = 0;

  function fire(cmd, shot) {
    const eye = player.pos.clone(); eye.y += player.state.crouched ? MOVE.eyeCrouch : MOVE.eyeStand;
    const total = new Map(), gunShot = shot.id !== 'knife';
    camera.updateMatrixWorld(true);
    const from = camera.localToWorld(vm.muzzle(shot.id));
    if (gunShot) fx.muzzle(vm.muzzle(shot.id));
    let landed = false;
    stats.shots++;
    for (const r of shot.rays) {
      dir.set(0, 0, -1).applyEuler(euler.set(cmd.pitch + r.pitch, cmd.yaw + r.yaw, 0));
      ray.set(eye, dir);
      ray.far = shot.id === 'knife' ? 1.6 : 200;
      const wall = ray.intersectObjects(data.colliders, false)[0];
      let d = null, hit = null;
      for (const x of dummies) {
        if (x.dead) continue;
        const h = rayHit(eye, dir, x.pos, x.yaw, x.flags.crouched, hit ? hit.distance : wall ? wall.distance : ray.far);
        if (h && h.distance <= ray.far) { hit = h; d = x; }
      }
      const end = hit || wall ? eye.clone().addScaledVector(dir, (hit || wall).distance) : eye.clone().addScaledVector(dir, 60);
      if (gunShot) fx.tracer(from, end);
      if (gunShot && d) fx.impact(end, dir.clone().negate(), false);
      else if (gunShot && wall) fx.impact(end, wall.face.normal.clone().transformDirection(wall.object.matrixWorld));
      if (!d || d.hp <= 0) continue;
      const dmg = computeDamage(shot.weapon, hit.zone, hit.distance, { armor: d.armor, helmet: d.armored, back: -dir.x * Math.sin(d.yaw) - dir.z * Math.cos(d.yaw) > 0 });
      d.hp -= dmg.health; d.armor -= dmg.armor;
      if (clock - stats.last > 1.5) { stats.burst = 0; stats.start = clock; }
      stats.last = clock; stats.burst += dmg.health; stats.total += dmg.health;
      if (hit.zone === 'head') stats.heads++;
      landed = true;
      const t = total.get(d) || { sum: 0, zone: hit.zone, dist: hit.distance };
      t.sum += dmg.health; total.set(d, t);
    }
    if (landed) stats.hits++;
    for (const [d, t] of total) {
      const kill = d.hp <= 0;
      info.textContent = `${t.zone} −${Math.round(t.sum)} · ${t.dist.toFixed(1)} m · ${kill ? 'KILL' : `${Math.ceil(d.hp)} hp`}${d.armored ? ' · armored' : ''}`;
      marker.style.color = kill ? '#f44' : '#fff';
      flash = 0.15;
      emit({ type: 'hit', weapon: shot.id, zone: t.zone, damage: t.sum });
      if (kill) { d.dead = 2.5; d.flags.dead = true; emit({ type: 'kill', weapon: shot.id }); }
    }
  }

  return {
    arsenal, fx, dummies,
    input: (cmd) => arsenal.input(cmd),
    tick(cmd, dt) {
      clock += dt;
      const shot = arsenal.tick(cmd, dt, { speed: player.state.speedNow || 0, air: player.state.grounded === false, crouched: player.state.crouched });
      if (shot) fire(cmd, shot);
      for (const d of dummies) {
        if (!d.dead) drive(d, dt);
        else if ((d.dead -= dt) <= 0) { Object.assign(d, { dead: 0, hp: 100, armor: d.armored ? 100 : 0 }); d.flags.dead = false; }
      }
    },
    frame(dt, cmd) {
      const zoom = [1, 2.5, 5][s.zoom];
      player.state.speed = s.zoom ? 3 : WEAPONS[s.id].speed;
      camera.rotation.set(cmd.pitch + s.punch.pitch, cmd.yaw + s.punch.yaw, 0);
      if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
      look.zoom = zoom;
      look.stepScope = s.id === 'sniper';
      vm.pose(s.id, !s.zoom && !camera.userData.third, Math.max(0, 1 - s.since / 0.12), s.loading ? 0.12 : 0, dt, camera.userData.third ? null : player, cmd.yaw, cmd.moveX);
      fx.update(dt);
      frames++;
      for (const d of dummies) {
        d.wait = (d.wait || 0) + dt;
        if (d.pos.distanceTo(camera.position) > 25 && frames % 4) continue;   // distant: every 4th frame
        d.char.update(d.flags, d.wait); d.wait = 0;
      }
      const g = getSettings().game;
      cross.style.borderColor = COLORS[g.crosshairColor] || g.crosshairColor; cross.style.opacity = g.crosshairAlpha;
      dps.textContent = stats.shots ? `DPS ${Math.round(stats.burst / Math.max(1, stats.last - stats.start))} · total ${Math.round(stats.total)} · accuracy ${Math.round(100 * stats.hits / stats.shots)}% · headshots ${stats.heads}` : '';
      const size = Math.min(160, 8 + s.spread * zoom * 14) * g.crosshairSize;
      cross.style.width = cross.style.height = `${size}px`;
      flash = Math.max(0, flash - dt);
      marker.textContent = flash ? '✕' : '';
      const a = s.ammo[s.id];
      ammo.textContent = s.id === 'knife' ? 'Knife' : `${WEAPONS[s.id].name} ${a.mag} / ∞${s.loading ? ' · reloading' : ''}`;
    },
  };
}
