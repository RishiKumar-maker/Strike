import * as THREE from 'three';
import { createPlayer } from '../entities/player.js';
import { createArsenal, WEAPONS } from '../weapons/weapons.js';
import { createBot } from '../entities/bot.js';
import { rayHit, eyeOf } from '../entities/hitboxes.js';
import { createNav } from '../world/nav.js';
import { computeDamage } from './damage.js';
import { BTN } from '../input/input.js';
import { createTrack } from '../net/interp.js';
import { createGrenades } from '../weapons/grenades.js';
import { createRng } from '../core/rng.js';

export const DM = { kills: 30, time: 600, respawn: 2, protect: 1.5 };

export const RADIO = ['Enemy spotted', 'Need backup', 'Go to A', 'Go to B', 'Hold position'];
const ORDER = ['frag', 'flash', 'smoke'];

/** All game truth for a free-for-all. No DOM, no rendering. Drain `events` after each step. */
export function createSim({ map, collider, difficulty = 'Normal', bots = 7, seed = 1, limits = DM, rules: makeRules = null }) {
  const rng = createRng(seed), nav = createNav(collider, map), entities = [], events = [];
  const dir = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const grenades = createGrenades({ collider, events });
  let clock = 0, time = limits.time, over = false, rules = null;

  function spawn(e, at) {
    const foes = entities.filter((f) => f !== e && !f.dead && f.hp > 0);
    const score = (s) => Math.min(99, ...foes.map((f) => f.move.pos.distanceTo(s.position)));
    const best = [...map.spawns.dm].sort((a, b) => score(b) - score(a));
    const s = at || best[rng.int(0, Math.min(2, best.length - 1))];
    e.spawn.position.copy(s.position); e.spawn.yaw = s.yaw;
    e.move.respawn();
    e.track.clear(); e.net?.pos.copy(s.position);
    const a = e.arsenal.state;
    for (const k in a.ammo) a.ammo[k].mag = WEAPONS[k].mag;
    Object.assign(a, { loading: 0, zoom: 0 });
    if (!makeRules) e.nades = { frag: 1, flash: 1, smoke: 1 };
    e.blind = 0;
    Object.assign(e, { hp: 100, dead: 0, protect: DM.protect, yaw: s.yaw });
  }
  for (let id = 0; id <= bots; id++) {
    const point = { position: new THREE.Vector3(), yaw: 0 };
    const e = { id, name: id ? `Bot ${id}` : 'You', isBot: id > 0, spawn: point, move: createPlayer(collider, map, point), arsenal: createArsenal({ seed: seed + id, infinite: !makeRules }), money: 0, sel: 'frag', held: 0, said: -9, armor: 0, track: createTrack(), net: null, kills: 0, deaths: 0, hp: 0, dead: 0 };
    if (e.isBot) { e.arsenal.state.id = rng.pick(['rifle', 'smg', 'pistol', 'shotgun']); e.brain = createBot(e, { nav, collider, rng, entities, difficulty, objective: (x) => rules?.objective(x), smoked: (a, b) => grenades.smoked(a, b) }); }
    entities.push(e);
    spawn(e);
  }

  rules = makeRules?.({ entities, events, spawn, map, rng, grenades }) ?? null;

  function hurt(by, victim, amount, label, reward = 'pistol', head = false) {
    if (victim.dead || victim.protect > 0 || (by !== victim && by.team && victim.team === by.team)) return;
    by.damage = (by.damage || 0) + Math.min(amount, victim.hp);
    if ((victim.hp -= amount) > 0) return;
    victim.dead = DM.respawn; victim.deaths++;
    if (by !== victim) by.kills++;
    events.push({ type: 'kill', by: by.name, victim: victim.name, weapon: label, head });
    if (rules) { if (by !== victim) rules.onKill(by, victim, reward); }
    else if (by.kills >= limits.kills) over = true;
  }

  function fire(e, shot, cmd) {
    const eye = eyeOf(e), far = shot.id === 'knife' ? 1.6 : 200;
    for (const r of shot.rays) {
      dir.set(0, 0, -1).applyEuler(euler.set(cmd.pitch + r.pitch, cmd.yaw + r.yaw, 0));
      const wall = collider.raycast(eye, dir, far);
      let victim = null, hit = null;
      for (const v of entities) {
        if (v === e || v.dead || (e.team && v.team === e.team)) continue;
        const back = e.net && v.track.at(clock - Math.min(0.4, e.net.ping + 0.1));   // lag compensation
        const h = rayHit(eye, dir, back || v.move.pos, v.yaw, v.move.state.crouched, hit ? hit.distance : wall ? wall.distance : far);
        if (h) { hit = h; victim = v; }
      }
      const to = eye.clone().addScaledVector(dir, hit ? hit.distance : wall ? wall.distance : 60);
      events.push({ type: 'shot', by: e.id, weapon: shot.id, from: eye, to, normal: victim ? dir.clone().negate() : wall?.face.normal.clone(), flesh: !!victim });
      if (!victim || victim.protect > 0) continue;
      const dmg = computeDamage(shot.weapon, hit.zone, hit.distance, { armor: victim.armor, helmet: victim.helmet, back: -dir.x * Math.sin(victim.yaw) - dir.z * Math.cos(victim.yaw) > 0 });
      victim.armor -= dmg.armor;
      events.push({ type: 'hit', from: eye, by: e.id, victim: victim.id });
      hurt(e, victim, dmg.health, shot.weapon.name, shot.id, hit.zone === 'head');
    }
    e.protect = 0;
  }

  return {
    entities, events, nav, me: entities[0], rules, grenades,
    say(e, index) {
      if (clock - e.said < 1 || !RADIO[index]) return;
      e.said = clock;
      const eye = eyeOf(e), d = new THREE.Vector3(0, 0, -1).applyEuler(euler.set(e.cmd?.pitch || 0, e.yaw, 0)), hit = collider.raycast(eye, d, 80);
      events.push({ type: 'radio', team: e.team, name: e.name, index, pos: hit ? hit.point : eye.addScaledVector(d, 20) });
    },
    get time() { return time; },
    get over() { return rules ? rules.over : over; },
    step(dt, humanCmd) {
      if (rules ? rules.over : over) return;
      if (!rules && (time -= dt) <= 0) over = true;
      for (const e of entities) {
        if (e.dead) { if (!rules && (e.dead -= dt) <= 0) spawn(e); continue; }
        let cmd = e.net ? e.net.cmd : e.isBot ? e.brain.think(dt) : humanCmd;
        const s = e.move.state;
        if (rules?.frozen) cmd = { ...cmd, moveX: 0, moveY: 0, buttons: cmd.buttons & ~(BTN.FIRE | BTN.JUMP) };
        e.cmd = cmd;
        e.blind = Math.max(0, (e.blind || 0) - dt);
        const tapped = cmd.buttons & ~e.held;
        e.held = cmd.buttons;
        if (tapped & BTN.SLOT4) e.sel = ORDER[(ORDER.indexOf(e.sel) + 1) % 3];
        if (tapped & BTN.GRENADE && !rules?.frozen) {
          const type = e.nades?.[e.sel] ? e.sel : ORDER.find((k) => e.nades?.[k]);
          if (type) { e.nades[type]--; e.protect = 0; grenades.throw(e, type, eyeOf(e), dir.set(0, 0, -1).applyEuler(euler.set(cmd.pitch, cmd.yaw, 0))); }
        }
        e.yaw = cmd.yaw; e.protect = Math.max(0, e.protect - dt);
        e.arsenal.input(cmd);
        s.speed = e.arsenal.state.zoom ? 3 : WEAPONS[e.arsenal.state.id].speed;
        if (e.net) { e.move.pos.copy(e.net.pos); Object.assign(s, { crouched: !!(e.net.flags & 1), grounded: !(e.net.flags & 2), speedNow: e.net.speed }); }
        else e.move.update(cmd, dt);
        const shot = e.arsenal.tick(cmd, dt, { speed: s.speedNow || 0, air: !s.grounded, crouched: s.crouched });
        if (shot) fire(e, shot, cmd);
      }
      grenades.step(dt, entities, (by, v, amount) => hurt(by, v, amount, 'Frag'));
      rules?.tick(dt);
      clock += dt;
      for (const e of entities) e.track.push(clock, { x: e.move.pos.x, y: e.move.pos.y, z: e.move.pos.z, yaw: e.yaw });
    },
  };
}
