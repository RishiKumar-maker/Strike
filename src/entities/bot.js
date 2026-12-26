import * as THREE from 'three';
import { BTN } from '../input/input.js';
import { WEAPONS } from '../weapons/weapons.js';
import { eyeOf } from './hitboxes.js';

// reaction (s), aim error (degrees), turn speed (rad/s)
export const DIFFICULTY = { Easy: { react: 0.8, error: 7, turn: 3 }, Normal: { react: 0.45, error: 4, turn: 5 }, Hard: { react: 0.28, error: 2.2, turn: 8 }, Expert: { react: 0.15, error: 1, turn: 12 } };
const gap = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createBot(me, { nav, collider, rng, entities, difficulty, objective, smoked }) {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.Normal, rad = d.error * Math.PI / 180;
  const cmd = { moveX: 0, moveY: 0, yaw: 0, pitch: 0, buttons: 0 }, last = new THREE.Vector3();
  let target = null, goal = null, path = [], seen = 0, scan = rng.range(0, 0.15), errY = 0, errP = 0, errT = 0, side = 1, still = 0, tick = 0, repath = 0, routed = null, holding = false;
  const turn = (cur, want, dt) => cur + Math.max(-d.turn * dt, Math.min(d.turn * dt, gap(cur, want)));
  function visible(v) {
    const from = eyeOf(me), dir = v.move.pos.clone().setY(v.move.pos.y + 1.2).sub(from), dist = dir.length();
    dir.divideScalar(dist);
    if (dist > 8 && -dir.x * Math.sin(cmd.yaw) - dir.z * Math.cos(cmd.yaw) < 0.4) return false;
    return !smoked?.(from, v.move.pos.clone().setY(v.move.pos.y + 1.2)) && !collider.raycast(from, dir, dist);
  }
  return {
    think(dt) {
      tick++;
      if (me.blind > 0.3) { cmd.buttons = 0; cmd.moveY = 0; cmd.moveX = side * 0.4; cmd.yaw += dt * 2.5 * side; target = null; return cmd; }   // flashed
      if ((scan -= dt) <= 0) {                    // perception ~7 Hz, three nearest only (raycast budget)
        scan = 0.15;
        const found = entities.filter((e) => e !== me && !e.dead && !(me.team && e.team === me.team)).sort((a, b) => a.move.pos.distanceTo(me.move.pos) - b.move.pos.distanceTo(me.move.pos)).slice(0, 3).find(visible) || null;
        if (found !== target) { seen = 0; if (!found && target) { goal = target.move.pos.clone(); path = []; } target = found; }
      }
      cmd.buttons = 0; cmd.moveX = 0; cmd.moveY = 0;
      if (target && !target.dead) {               // fight
        seen += holding ? dt * 1.7 : dt;            // waiting on an angle reacts faster
        if ((errT -= dt) <= 0) { errT = 0.4; const aim = holding ? rad * 0.75 : rad; errY = rng.range(-aim, aim); errP = rng.range(-aim, aim) * 0.6; side = rng.chance(0.5) ? 1 : -1; }
        const to = target.move.pos.clone().sub(me.move.pos), flat = Math.hypot(to.x, to.z), weapon = WEAPONS[me.arsenal.state.id];
        const yaw = Math.atan2(-to.x, -to.z) + errY;
        cmd.yaw = turn(cmd.yaw, yaw, dt);
        cmd.pitch = turn(cmd.pitch, Math.atan2(target.move.pos.y + 1.2 - eyeOf(me).y, flat) + errP, dt);
        if (seen > d.react && Math.abs(gap(cmd.yaw, yaw)) < 0.08 && (weapon.mode === 'auto' || tick % 8 < 2)) cmd.buttons = BTN.FIRE;
        cmd.moveX = side * 0.6;
        if (weapon.mode === 'pump' && flat > 6) cmd.moveY = 1;
        if (flat > 9 && flat < 20 && rng.chance(dt * 0.08)) cmd.buttons |= BTN.GRENADE;
      } else {                                    // hunt or roam
        const job = objective?.(me);
        if (job?.use) { cmd.buttons = BTN.USE; return cmd; }
        if (job && routed && routed.distanceTo(job.goal) > 3) { path = []; routed = null; repath = 0; }   // the objective moved
        repath -= dt;
        if (!path.length && repath <= 0) {
          repath = 0.6;
          if (!job) { path = nav.path(me.move.pos, goal || nav.random(rng)); goal = null; }
          else if (me.move.pos.distanceTo(job.goal) > 1.2) { path = nav.path(me.move.pos, job.goal); routed = job.goal.clone(); }
        }
        holding = !!(job?.face && !path.length);
        if (holding) cmd.yaw = turn(cmd.yaw, Math.atan2(me.move.pos.x - job.face.x, me.move.pos.z - job.face.z) + Math.sin(tick / 50) * 0.8, dt);
        const p = path[0];
        if (p) {
          const dx = p.x - me.move.pos.x, dz = p.z - me.move.pos.z;
          if (Math.hypot(dx, dz) < 0.5) path.shift();
          else { cmd.yaw = turn(cmd.yaw, Math.atan2(-dx, -dz), dt); cmd.moveY = 1; cmd.pitch *= 0.9; }
        }
      }
      if ((still += dt) > 1) {                    // stuck: hop and pick a new route
        if (cmd.moveY && last.distanceTo(me.move.pos) < 0.4) { path = []; cmd.buttons |= BTN.JUMP; }
        last.copy(me.move.pos); still = 0;
      }
      return cmd;
    },
  };
}
