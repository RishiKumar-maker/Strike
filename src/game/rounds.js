import * as THREE from 'three';
import { ECON, pay, lossBonus, resetGear, buy, quickBuy } from './economy.js';
import { WEAPONS } from '../weapons/weapons.js';
import { BTN } from '../input/input.js';

export const RULES = { buy: 10, live: 115, end: 5, bomb: 40, plant: 3.2, defuse: 10, kit: 5 };

/** Defuse rules plugged into the sim: rounds, side swap, economy, bomb, bot objectives. */
export const defuseRules = ({ target = 7, side = 'ct' } = {}) => ({ entities, events, spawn, map, rng, grenades }) => {
  const PRIMARY = ['rifle', 'smg', 'shotgun', 'sniper'];
  const R = { drops: [], round: 1, score: [0, 0], phase: 'buy', t: 0, banner: '', over: false, bomb: null };
  const size = entities.length / 2, streak = [0, 0];
  let sides = [side === 't' || side === 'ct' ? side : rng.pick(['t', 'ct']), ''], site = 'siteA';
  sides[1] = sides[0] === 't' ? 'ct' : 't';
  for (const e of entities) e.squad = e.id < size ? 0 : 1;

  const alive = (team) => entities.filter((e) => e.team === team && !e.dead);
  const siteAt = (p) => ['siteA', 'siteB'].find((k) => map.zones[k]?.containsPoint(new THREE.Vector3(p.x, p.y + 0.5, p.z)));
  const centre = (k) => { const z = map.zones[k]; return z.getCenter(new THREE.Vector3()).setY(z.min.y); };
  const acting = (e) => !!(e.cmd?.buttons & BTN.USE) && (e.move.state.speedNow || 0) < 0.5;

  function start() {
    const half = R.round === target, decider = R.round === 2 * target - 1, fresh = R.round === 1 || half || decider;
    if (half) { sides = [sides[1], sides[0]]; streak.fill(0); }
    const n = { t: 0, ct: 0 };
    for (const e of entities) {
      const lost = fresh || e.dead;
      e.team = sides[e.squad];
      if (lost) resetGear(e);
      if (fresh) e.money = decider ? 4000 : ECON.start;
      spawn(e, map.spawns[e.team][n[e.team]++ % map.spawns[e.team].length]);
      for (const k in e.arsenal.state.ammo) e.arsenal.state.ammo[k].reserve = WEAPONS[k].reserve;
      Object.assign(e, { protect: 0, roundKills: 0 });
      if (e.isBot && !e.net) quickBuy(e);
    }
    R.bomb = { carrier: rng.pick(alive('t')).id, pos: null, planted: false, timer: 0, progress: 0, by: null };
    site = rng.pick(['siteA', 'siteB']);
    R.phase = 'buy'; R.t = RULES.buy; R.banner = ''; R.alarm = null; R.drops.length = 0; grenades?.clear();
    events.push({ type: 'round_start', round: R.round });
  }

  function end(winner, reason) {
    const w = sides.indexOf(winner), l = 1 - w;
    R.phase = 'end'; R.t = RULES.end; R.score[w]++; streak[l]++; streak[w] = 0;
    for (const e of entities) {
      if (e.squad === w) pay(e, ECON.win);
      else pay(e, lossBonus(streak[l]) + (e.team === 't' && R.bomb.planted ? ECON.plantLoss : 0));
    }
    const mvp = entities.filter((e) => e.squad === w).sort((a, b) => b.roundKills - a.roundKills)[0];
    R.over = R.score[w] >= target; mvp.mvps = (mvp.mvps || 0) + 1;
    R.banner = `${winner.toUpperCase()} win: ${reason} · MVP ${mvp.name}`;
    events.push({ type: 'round_end', winner, reason });
  }

  Object.assign(R, {
    target,
    sideOf: (squad) => sides[squad],
    buy: (e, id) => R.phase === 'buy' && !e.dead && (id === 'quick' ? (quickBuy(e), true) : buy(e, id)),
    onKill(killer, victim, weapon) { const gun = PRIMARY.find((id) => victim.arsenal.state.owned.has(id)); if (gun) R.drops.push({ id: gun, pos: victim.move.pos.clone() }); if (victim.team === 'ct') R.alarm = victim.move.pos.clone(); pay(killer, WEAPONS[weapon].kill); killer.roundKills++; },
    objective(e) {
      const b = R.bomb;
      if (e.team === 'ct') return b.planted ? { goal: b.pos, use: e.move.pos.distanceTo(b.pos) < 1.4 } : { goal: R.alarm || centre(e.id % 2 ? 'siteA' : 'siteB'), face: map.spawns.t[0].position };   // rotate to a fallen teammate
      // (CT holders also watch the T side)
      if (b.pos) return { goal: b.pos };
      return { goal: centre(site), use: b.carrier === e.id && !!siteAt(e.move.pos) };
    },
    tick(dt) {
      if (R.over) return;
      if (R.phase !== 'buy') {                      // walk over a dropped gun to take it
        for (let i = R.drops.length - 1; i >= 0; i--) {
          const drop = R.drops[i], e = entities.find((x) => !x.dead && !PRIMARY.some((id) => x.arsenal.state.owned.has(id)) && x.move.pos.distanceTo(drop.pos) < 1);
          if (!e) continue;
          e.arsenal.state.owned.add(drop.id); e.arsenal.state.id = drop.id;
          R.drops.splice(i, 1);
        }
      }
      if (R.phase !== 'live') {
        if ((R.t -= dt) > 0) return;
        if (R.phase === 'buy') { R.phase = 'live'; R.t = RULES.live; } else { R.round++; start(); }
        return;
      }
      const b = R.bomb;
      if (!b.planted) {
        const c = b.carrier === null ? null : entities[b.carrier];
        if (c?.dead) { b.pos = c.move.pos.clone(); b.carrier = null; b.progress = 0; }
        else if (c) {
          b.progress = acting(c) && siteAt(c.move.pos) ? b.progress + dt : 0;
          if (b.progress >= RULES.plant) {
            Object.assign(b, { planted: true, pos: c.move.pos.clone(), timer: RULES.bomb, progress: 0, carrier: null });
            pay(c, ECON.objective); c.plants = (c.plants || 0) + 1;
            events.push({ type: 'bomb_planted', by: c.id });
          }
        } else {
          const taker = alive('t').find((e) => e.move.pos.distanceTo(b.pos) < 1.2);
          if (taker) { b.carrier = taker.id; b.pos = null; }
        }
        if (b.planted) return;
        if (!alive('ct').length) end('t', 'CTs eliminated');
        else if (!alive('t').length) end('ct', 'Ts eliminated');
        else if ((R.t -= dt) <= 0) end('ct', 'time ran out');
        return;
      }
      b.timer -= dt;
      const d = alive('ct').find((e) => acting(e) && e.move.pos.distanceTo(b.pos) < 1.5);
      if (b.by !== (d?.id ?? null)) { b.by = d?.id ?? null; b.progress = 0; }
      if (d) b.progress += dt;
      if (d && b.progress >= (d.kit ? RULES.kit : RULES.defuse)) { pay(d, ECON.objective); d.defuses = (d.defuses || 0) + 1; end('ct', 'bomb defused'); }
      else if (b.timer <= 0) {
        for (const e of entities) if (!e.dead && (e.hp -= Math.max(0, 500 * (1 - e.move.pos.distanceTo(b.pos) / 14))) <= 0) { e.dead = 1; e.deaths++; }
        end('t', 'bomb exploded');
      } else if (!alive('ct').length) end('t', 'CTs eliminated');
    },
  });
  Object.defineProperty(R, 'frozen', { get: () => R.phase === 'buy' });   // Object.assign would copy a getter's value
  start();
  return R;
};
