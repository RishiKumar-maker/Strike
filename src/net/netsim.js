import * as THREE from 'three';
import { createPlayer } from '../entities/player.js';
import { createArsenal, WEAPONS } from '../weapons/weapons.js';
import { createNav } from '../world/nav.js';
import { eyeOf } from '../entities/hitboxes.js';
import { BTN } from '../input/input.js';
import { createTrack } from './interp.js';

const q = (n) => Math.round(n * 100) / 100;
const xyz = (p) => ({ x: q(p.x), y: q(p.y), z: q(p.z) });
/** Messages arrive as plain JSON: turn {x,y,z} back into vectors. */
const revive = (v) => (Array.isArray(v) ? v.map(revive) : v && typeof v === 'object'
  ? ('x' in v && 'z' in v ? new THREE.Vector3(v.x, v.y, v.z) : Object.fromEntries(Object.entries(v).map(([k, w]) => [k, revive(w)]))) : v);

/** Host: the normal sim, with friends taking over bot slots. Same interface as the sim. */
export function hostNet(sim, t, mode) {
  const links = new Map(), left = new Map(), out = [];
  let clock = 0, sentAt = 0, pingAt = 0;
  return Object.assign(Object.create(sim), {
    join(peer, name, squad = 0) {
      if (links.has(peer)) return;
      const open = (e) => e && e.id > 0 && !e.net, back = left.get(name);
      const e = back && clock < back.until && open(sim.entities[back.id]) ? sim.entities[back.id]
        : sim.entities.find((x) => open(x) && (x.squad ?? squad) === squad) || sim.entities.find(open);
      if (!e) { t.send(['full'], peer); return; }
      e.net = { pos: e.move.pos.clone(), cmd: { moveX: 0, moveY: 0, yaw: e.yaw, pitch: 0, buttons: 0 }, flags: 0, speed: 0, ping: 0.1, last: clock };
      e.name = name;
      links.set(peer, e);
      t.send(['go', { mode, count: sim.entities.length, you: e.id }], peer);
    },
    leave(peer) {                                   // a bot takes over; the same name gets the slot back for 60 s
      const e = links.get(peer);
      if (!e) return;
      left.set(e.name, { id: e.id, until: clock + 60 });
      e.net = null; e.name = `Bot ${e.id}`;
      links.delete(peer);
    },
    receive(m, peer) {
      const e = links.get(peer);
      if (!e || !Array.isArray(m)) return;
      if (m[0] === 'buy') { if (WEAPONS[m[1]] || ['armor', 'kit', 'quick', 'frag', 'flash', 'smoke'].includes(m[1])) sim.rules?.buy(e, m[1]); return; }
      if (m[0] === 'say') { sim.say(e, m[1]); return; }
      if (m[0] !== 'in') return;
      const [, x, y, z, yaw, pitch, buttons, flags, speed, weapon] = m, n = e.net, dt = clock - n.last;
      if (![x, y, z, yaw, pitch, buttons, speed].every(Number.isFinite) || dt < 0.015) return;    // rate limit
      n.last = clock;
      if (e.dead) return;
      if (Math.hypot(x - n.pos.x, z - n.pos.z) > 8 * Math.min(1, dt) + 0.8 || y - n.pos.y > 8 * dt + 0.8) { t.send(['snap', n.pos.x, n.pos.y, n.pos.z], peer); return; }
      n.pos.set(x, y, z);
      Object.assign(n, { flags: flags & 3, speed: Math.min(8, Math.abs(speed)), cmd: { moveX: 0, moveY: 0, yaw, pitch, buttons: buttons & (255 | BTN.SLOT4) } });
      const a = e.arsenal.state;
      if (WEAPONS[weapon] && a.id !== weapon && (!a.owned || a.owned.has(weapon))) Object.assign(a, { id: weapon, loading: 0, wait: 0.35 });
    },
    step(dt, cmd) {
      clock += dt;
      const before = sim.events.length;
      sim.step(dt, cmd);
      out.push(...sim.events.slice(before));
      if (clock - sentAt < 0.05) return;
      sentAt = clock;
      if (clock - pingAt > 1) { pingAt = clock; for (const [peer, e] of links) t.ping?.(peer).then((ms) => { if (e.net) e.net.ping = ms / 1000; }, () => {}); }
      const ents = sim.entities.map((e) => {
        const a = e.arsenal.state, s = e.move.state;
        return { id: e.id, name: e.name, team: e.team, squad: e.squad, pos: xyz(e.move.pos), yaw: q(e.yaw), flags: (s.crouched ? 1 : 0) | (s.grounded ? 0 : 2), speed: q(s.speedNow || 0), hp: Math.ceil(e.hp), dead: e.dead ? 1 : 0, kills: e.kills, deaths: e.deaths, money: e.money, armor: Math.ceil(e.armor), nades: e.nades, sel: e.sel, blind: q(e.blind || 0), damage: Math.round(e.damage || 0), plants: e.plants, defuses: e.defuses, mvps: e.mvps, weapon: a.id, loading: a.loading > 0 ? 1 : 0, owned: a.owned && [...a.owned] };
      });
      const R = sim.rules;
      t.send(['w', ents, R && { phase: R.phase, t: q(R.t), round: R.round, score: R.score, banner: R.banner, bomb: R.bomb, drops: R.drops }, sim.time, sim.over, { flying: sim.grenades.flying.map((g) => ({ pos: xyz(g.pos) })), smokes: sim.grenades.smokes.map((s) => ({ pos: xyz(s.pos) })) }]);
      if (out.length) t.send(['ev', out.splice(0)]);
    },
  });
}

/** Friend: looks like a sim to the match view. Predicts own movement, everything else comes from the host. */
export function mirrorSim({ map, collider, t, host, info }) {
  const events = [], spawn = { position: new THREE.Vector3(), yaw: 0 };
  let clock = 0, sentAt = 0, taps = 0, placed = false, time = 600, over = false;
  const entities = Array.from({ length: info.count }, (_, id) => ({ id, name: '', hp: 100, dead: 0, kills: 0, deaths: 0, yaw: 0, track: createTrack(),
    move: { pos: new THREE.Vector3(), view: new THREE.Vector3(), state: { crouched: false, grounded: true, speedNow: 0 } }, arsenal: { state: { id: 'pistol', loading: 0 } } }));
  const me = entities[info.you];
  me.move = createPlayer(collider, map, spawn);
  me.arsenal = createArsenal({ seed: info.you, infinite: info.mode !== 'defuse' });
  const grenades = { flying: [], smokes: [] };
  const R = info.mode !== 'defuse' ? null : { phase: 'buy', t: 0, round: 1, score: [0, 0], banner: '', drops: [], bomb: { carrier: null, pos: null, planted: false, timer: 0, progress: 0 },
    get frozen() { return this.phase === 'buy'; }, buy: (e, id) => t.send(['buy', id], host) };

  return {
    entities, events, nav: createNav(collider, map), me, rules: R, grenades,
    say: (e, index) => t.send(['say', index], host),
    get time() { return time; },
    get over() { return over; },
    receive(m) {
      const [type, ...a] = revive(m);
      if (type === 'ev') events.push(...a[0].filter((ev) => !(ev.type === 'shot' && ev.by === me.id)));
      else if (type === 'snap') me.move.pos.set(a[0], a[1], a[2]);
      if (type !== 'w') return;
      const [ents, rules] = a;
      Object.assign(grenades, a[4]);
      [, , time, over] = a;
      if (R && rules) Object.assign(R, rules);
      for (const s of ents) {
        const e = entities[s.id], wasDead = e.dead, { pos, yaw, flags, speed, weapon, loading, owned, ...rest } = s;
        Object.assign(e, rest);
        if (e !== me) {
          e.track.push(clock, { x: pos.x, y: pos.y, z: pos.z, yaw });
          Object.assign(e.move.state, { crouched: !!(flags & 1), grounded: !(flags & 2), speedNow: speed });
          e.arsenal.state = { id: weapon, loading };
          continue;
        }
        const st = me.arsenal.state;
        if (owned) {                             // switch to a newly bought or picked-up gun; drop lost ones
          const gained = st.owned && owned.find((id) => !st.owned.has(id));
          st.owned = new Set(owned);
          if (gained) st.id = gained; else if (!st.owned.has(st.id)) st.id = 'pistol';
        }
        if (!placed || (wasDead && !e.dead)) {
          placed = true; spawn.position.copy(pos); me.move.respawn();
          for (const k in st.ammo) st.ammo[k] = { mag: WEAPONS[k].mag, reserve: WEAPONS[k].reserve };
        }
      }
    },
    step(dt, cmd) {
      clock += dt;
      for (const e of entities) {
        const s = e !== me && e.track.at(clock - 0.1);
        if (s) { e.move.pos.set(s.x, s.y, s.z); e.move.view.copy(e.move.pos).y += 1.62; e.yaw = s.yaw; }
      }
      taps |= cmd.buttons;
      const st = me.arsenal.state, s = me.move.state;
      if (placed && !me.dead) {
        const c = R?.frozen ? { ...cmd, moveX: 0, moveY: 0, buttons: cmd.buttons & ~(BTN.FIRE | BTN.JUMP) } : cmd;
        s.speed = st.zoom ? 3 : WEAPONS[st.id].speed;
        me.move.update(c, dt);
        me.arsenal.input(c);
        const shot = me.arsenal.tick(c, dt, { speed: s.speedNow || 0, air: !s.grounded, crouched: s.crouched });
        if (shot) {                                  // own effects at once; the host decides hits
          const eye = eyeOf(me), dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(cmd.pitch + shot.rays[0].pitch, cmd.yaw + shot.rays[0].yaw, 0, 'YXZ')), wall = collider.raycast(eye, dir, 200);
          events.push({ type: 'shot', by: me.id, weapon: shot.id, from: eye, to: wall ? wall.point : eye.clone().addScaledVector(dir, 60), normal: wall?.face.normal.clone() });
        }
      }
      if (clock - sentAt < 1 / 30) return;
      sentAt = clock;
      t.send(['in', q(me.move.pos.x), q(me.move.pos.y), q(me.move.pos.z), cmd.yaw, cmd.pitch, taps, (s.crouched ? 1 : 0) | (s.grounded ? 0 : 2), q(s.speedNow || 0), st.id], host);
      taps = 0;
    },
  };
}
