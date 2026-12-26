import { audio } from './audio.js';
import { getSettings } from '../core/storage.js';
import { eyeOf } from '../entities/hitboxes.js';

/** Turns match events and movement into sound. Works for the local sim and an online mirror. */
export function createSoundscape({ sim, collider }) {
  const me = sim.me, seen = new Map();
  const at = (name, pos, opts = {}) => {
    let muffled = false;
    if (pos) {                                            // behind a wall?
      const eye = eyeOf(me), d = pos.clone().sub(eye), len = d.length();
      muffled = len > 1 && len < 40 && !!collider.raycast(eye, d.divideScalar(len), len - 0.3);
    }
    audio.play(name, { pos, muffled, ...opts });
  };
  return {
    event(ev) {
      if (ev.type === 'shot') at(ev.weapon === 'knife' ? 'knife_swing' : `shot_${ev.weapon}`, ev.by === me.id ? null : ev.from);
      else if (ev.type === 'hit') { if (ev.by === me.id && getSettings().audio.hitSounds) audio.play('hit_marker'); if (ev.victim === me.id) audio.play('hurt'); }
      else if (ev.type === 'kill' && ev.by === me.name && getSettings().audio.hitSounds) audio.play('kill');
      else if (ev.type === 'boom') { at(`grenade_${ev.kind}`, ev.pos); audio.duck(); }
      else if (ev.type === 'radio' && (!me.team || ev.team === me.team)) audio.play('radio');
      else if (ev.type === 'round_start') audio.play('round_start');
      else if (ev.type === 'bomb_planted') audio.play('bomb_planted');
      else if (ev.type === 'round_end') {
        if (ev.reason === 'bomb exploded') { audio.play('bomb_explode'); audio.duck(); }
        if (ev.reason === 'bomb defused') audio.play('bomb_defused');
        audio.play(ev.winner === me.team ? 'round_win' : 'round_lose');
      }
    },
    update(yaw, dt) {
      audio.listener(eyeOf(me), yaw);
      for (const e of sim.entities) {
        const p = e.move.pos, a = e.arsenal.state, own = e === me;
        const was = seen.get(e.id) || { x: p.x, z: p.z, walked: 0, loading: false, weapon: a.id };
        const moved = Math.hypot(p.x - was.x, p.z - was.z);
        if (!e.dead && moved < 2 && e.move.state.grounded && moved / dt > 3.5) was.walked += moved;   // walking and crouching are silent
        if (was.walked > 1.9) { was.walked = 0; at(`step_${collider.surfaceAt(p)}`, own ? null : p, { gain: (own ? 0.6 : 1) * getSettings().audio.steps }); }
        if (a.loading && !was.loading) at('reload', own ? null : p);
        if (own && a.id !== was.weapon) audio.play('switch');
        Object.assign(was, { x: p.x, z: p.z, loading: !!a.loading, weapon: a.id });
        seen.set(e.id, was);
      }
    },
  };
}
