import * as THREE from 'three';
import { createSim, DM } from '../sim.js';
import { createViewModel } from '../../weapons/viewmodel.js';
import { createFx } from '../../weapons/fx.js';
import { createCharacter } from '../../entities/character.js';
import { WEAPONS } from '../../weapons/weapons.js';
import { createDefuseUi } from '../../ui/buy.js';
import { createHud } from '../../ui/hud.js';
import { getSettings } from '../../core/storage.js';
import { createUtilityUi } from '../../ui/utility.js';
import { createSoundscape } from '../../audio/hooks.js';
import { look, BTN } from '../../input/input.js';
import { inSmoke } from '../../weapons/grenades.js';
import { rayHit, eyeOf } from '../../entities/hitboxes.js';

/** Draws the sim: bots, own weapon, HUD, killfeed, scoreboard, end screen. */
export function createDeathmatch({ scene, camera, data, collider, difficulty, rules = null, team = 5, sim: given = null }) {
  const sim = given || createSim({ map: data, collider, difficulty, rules, bots: rules ? team * 2 - 1 : 7, seed: Date.now() % 100000 }), me = sim.me;
  scene.add(camera);
  const vm = createViewModel(camera), fx = createFx(scene, camera);
  const chars = new Map(sim.entities.filter((e) => e !== me).map((e) => { const c = createCharacter({ team: e.id % 2 ? 't' : 'ct', weapon: e.arsenal.state.id }); scene.add(c.group); return [e.id, c]; }));
  const el = (id, css) => { const n = document.createElement('div'); n.id = id; n.style.cssText = `position:fixed;z-index:6;pointer-events:none;color:#fff;text-shadow:0 0 3px #000;font:15px sans-serif;white-space:pre;${css}`; document.body.append(n); return n; };
  const mid = 'left:50%;transform:translate(-50%,-50%);';
  const top = el('dmtop', `${mid}top:${navigator.maxTouchPoints ? 70 : 24}px;pointer-events:auto;z-index:13`), hud = el('dmhud', `${mid}bottom:6px;font-size:18px`);
  const feed = el('dmfeed', 'right:10px;top:140px;text-align:right'), cross = el('dmcross', `${mid}top:50%;font-size:22px`);
  const hurt = el('dmhurt', 'inset:0;background:#c00;opacity:0'), board = el('dmboard', `${mid}top:50%;z-index:14;background:rgba(0,0,0,.8);padding:14px 22px;border-radius:8px`);
  board.hidden = true;
  let pulse = false;
  let held = false, tapped = false, ended = false, acc = 0, taps = 0, mark = 0, pain = 0;
  const lines = [], info = createHud({ sim }), util = createUtilityUi({ scene, sim }), sound = createSoundscape({ sim, collider });
  let watch = 0, firing = false;
  top.addEventListener('pointerdown', () => { tapped = !tapped; });
  const key = (down) => (ev) => { if (ev.code === 'Tab') { held = down; ev.preventDefault(); } };
  window.addEventListener('keydown', key(true));
  window.addEventListener('keyup', key(false));
  window.addEventListener('uiaction', (e) => { if (e.detail.id === 'score') held = e.detail.down; });
  if (new URLSearchParams(location.search).has('dev')) scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(sim.nav.nodes), new THREE.PointsMaterial({ color: 0x00ffff, size: 0.12 })));
  const n = (v, w = 4) => String(Math.round(v || 0)).padStart(w);
  const table = () => `${'Name'.padEnd(8)}   K   D   Dmg${rules ? '     $ Plant Def MVP' : ''}\n` + [...sim.entities].sort((a, b) => b.kills - a.kills)
    .map((e) => `${e.name.padEnd(8)}${n(e.kills)}${n(e.deaths)}${n(e.damage, 6)}${rules ? n(e.money, 6) + n(e.plants, 6) + n(e.defuses) + n(e.mvps) : ''}`).join('\n');

  const ui = rules ? createDefuseUi({ scene, sim }) : null;
  return {
    sim,
    update(cmd, dt) {
      cmd = util.filter({ ...cmd });
      if (ui) cmd = ui.filter({ ...cmd });
      // is an enemy under the crosshair? drives aim assist and auto fire
      let onTarget = false;
      if (!me.dead) {
        const eye = eyeOf(me), dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(cmd.pitch, cmd.yaw, 0, 'YXZ'));
        const reach = me.arsenal.state.id === 'knife' ? 1.6 : 80, far = collider.raycast(eye, dir, reach)?.distance ?? reach;
        onTarget = sim.entities.some((v) => v !== me && !v.dead && !(me.team && v.team === me.team) && rayHit(eye, dir, v.move.pos, v.yaw, v.move.state.crouched, far) && !inSmoke(sim.grenades?.smokes || [], eye, v.move.pos.clone().setY(v.move.pos.y + 1.2)));
      }
      look.onTarget = onTarget;
      pulse = !pulse;
      if (onTarget && pulse && getSettings().controls.autoFire) cmd.buttons |= BTN.FIRE;
      taps |= cmd.buttons;
      acc = Math.min(acc + dt, 5 / 60);
      while (acc >= 1 / 60 - 1e-9) { sim.step(1 / 60, { ...cmd, buttons: cmd.buttons | taps }); taps = 0; acc -= 1 / 60; }
      const a = me.arsenal.state, zoom = [1, 2.5, 5][a.zoom];
      camera.position.copy(me.move.view);
      if (me.dead) { const mates = ui ? sim.entities.filter((e) => e.team === me.team && !e.dead) : []; const press = !!(cmd.buttons & 1); if (press && !firing) watch++; firing = press; if (mates.length) camera.position.copy(mates[watch % mates.length].move.view); else camera.position.y -= 1; }
      camera.rotation.set(cmd.pitch + a.punch.pitch, cmd.yaw + a.punch.yaw, 0);
      if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
      look.zoom = zoom; look.stepScope = a.id === 'sniper';
      camera.updateMatrixWorld(true);
      for (const ev of sim.events.splice(0)) {
        info.event(ev);
        util.event(ev);
        sound.event(ev);
        if (ev.type === 'shot') {
          const own = ev.by === me.id, gun = ev.weapon !== 'knife';
          if (!own) chars.get(ev.by)?.shoot();
          else if (gun) fx.muzzle(vm.muzzle(ev.weapon));
          if (!gun) continue;
          fx.tracer(own ? camera.localToWorld(vm.muzzle(ev.weapon)) : ev.from, ev.to);
          if (ev.normal) fx.impact(ev.to, ev.normal, !ev.flesh);
        } else if (ev.type === 'hit') { if (ev.by === me.id) mark = 0.15; if (ev.victim === me.id) pain = 0.35; }
        else if (ev.type === 'kill') { lines.push({ text: `${ev.by}  [${ev.weapon}${ev.head ? ', head' : ''}]  ${ev.victim}`, t: 4 }); if (lines.length > 4) lines.shift(); }
      }
      vm.pose(a.id, !a.zoom && !me.dead, Math.max(0, 1 - a.since / 0.12), a.loading ? 0.12 : 0, dt, me.dead ? null : me.move, cmd.yaw, cmd.moveX);
      fx.update(dt);
      info.update(cmd.yaw, dt);
      util.update(dt);
      sound.update(cmd.yaw, dt);
      const g = getSettings().game;
      top.style.zoom = hud.style.zoom = feed.style.zoom = g.uiScale;
      cross.style.color = g.crosshairColor; cross.style.fontSize = `${22 * g.crosshairSize}px`;
      chars.forEach((c, id) => {
        const e = sim.entities[id], s = e.move.state;
        if (e.team) c.setTeam(e.team);
        c.group.position.copy(e.move.pos); c.group.rotation.y = e.yaw + Math.PI;
        c.lag = (c.lag || 0) + dt;                            // distant soldiers animate at 15 Hz
        if (c.group.position.distanceTo(camera.position) > 30 && c.lag < 0.066) return;
        const step = c.lag; c.lag = 0;
        c.update({ speed: s.speedNow || 0, crouched: s.crouched, grounded: s.grounded, dead: !!e.dead, reloading: e.arsenal.state.loading > 0 }, step);
      });
      mark = Math.max(0, mark - dt); pain = Math.max(0, pain - dt);
      for (const l of lines) l.t -= dt;
      feed.textContent = !getSettings().game.killFeed ? '' : lines.filter((l) => l.t > 0).map((l) => l.text).join('\n');
      const left = Math.max(0, Math.ceil(sim.time));
      top.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · Kills ${me.kills}/${DM.kills} · Deaths ${me.deaths} · tap for scores`;
      hud.textContent = me.dead ? 'Respawning…' : `HP ${Math.max(0, Math.ceil(me.hp))}${rules ? ` · Armor ${Math.ceil(me.armor)}` : ''} · ${WEAPONS[a.id].name}${a.id === 'knife' ? '' : ` ${a.ammo[a.id].mag}${rules ? `/${a.ammo[a.id].reserve}` : ''}`}${a.loading ? ' · reloading' : ''}`;
      cross.style.opacity = g.crosshairAlpha; cross.textContent = mark && g.hitMarker ? '✕' : a.zoom ? '·' : { plus: '+', dot: '•', circle: '○' }[g.crosshairStyle];
      hurt.style.opacity = pain;
      if (ui) { ui.update(dt); top.textContent = ui.line(); if (me.dead) hud.textContent = 'Dead: watching your team'; }
      board.hidden = !(sim.over || held || tapped);
      if (!board.hidden && !ended) board.textContent = table();
      if (sim.over && !ended) {
        ended = true;
        board.textContent = `Match over\n\n${table()}\n\n`;
        board.style.pointerEvents = 'auto';
        const b = document.createElement('button');
        b.textContent = 'Back to menu';
        b.style.cssText = 'padding:10px 18px';
        b.addEventListener('click', () => location.assign(location.pathname));
        board.append(b);
        document.exitPointerLock?.();
      }
    },
  };
}
