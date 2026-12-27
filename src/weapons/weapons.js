import { BTN } from '../input/input.js';
import { createRng } from '../core/rng.js';
import { emit } from '../core/events.js';

// spread (degrees): base, moving, in air, per shot. kick (radians): up, side.
const W = (name, slot, price, dmg, rpm, mode, mag, reserve, reload, pen, head, range, speed, kill, spread, kick) =>
  ({ name, slot, price, dmg, rpm, mode, mag, reserve, reload, pen, head, range, speed, kill, spread, pellets: mode === 'pump' ? 9 : 1,
    recoil: Array.from({ length: mag || 1 }, (_, i) => [kick[0] * (i < 9 ? 1 : 0.25), kick[1] * Math.sin(i * 0.55)]) });
export const WEAPONS = {
  knife:   W('Knife', 3, 0, 40, 90, 'melee', 0, 0, 0, 0.85, 1, 1, 6.3, 1500, [0, 0, 0, 0], [0, 0]),
  pistol:  W('Pistol', 2, 0, 30, 400, 'semi', 12, 36, 2.2, 0.50, 4, 0.85, 6.0, 300, [0.4, 2, 6, 0.5], [0.022, 0.004]),
  smg:     W('SMG', 1, 1250, 26, 750, 'auto', 30, 120, 2.1, 0.60, 4, 0.87, 5.9, 600, [0.8, 1.5, 6, 0.12], [0.009, 0.007]),
  rifle:   W('Rifle', 1, 2700, 33, 600, 'auto', 30, 90, 2.5, 0.78, 4, 0.98, 5.4, 300, [0.25, 4, 8, 0.15], [0.016, 0.008]),
  shotgun: W('Shotgun', 1, 1100, 18, 70, 'pump', 8, 32, 0.5, 0.50, 1.5, 0.70, 5.6, 900, [3.2, 1, 4, 0], [0.06, 0.01]),
  sniper:  W('Sniper', 1, 4750, 115, 41, 'bolt', 10, 30, 3.6, 0.98, 4, 0.99, 5.1, 100, [5, 8, 12, 0], [0.07, 0.01]),
};
WEAPONS.knife.back = 100;
const ORDER = ['rifle', 'smg', 'shotgun', 'sniper', 'pistol', 'knife'];

/** Inventory + firing state. input() once per frame, tick() once per sim step (returns a shot or null). */
export function createArsenal({ seed = 1, infinite = false } = {}) {
  const rng = createRng(seed);
  const s = { id: 'pistol', wait: 0, loading: 0, zoom: 0, shots: 0, since: 9, spread: 0, punch: { pitch: 0, yaw: 0 },
    ammo: Object.fromEntries(Object.entries(WEAPONS).map(([k, w]) => [k, { mag: w.mag, reserve: w.reserve }])) };
  let held = 0, pressed = 0, last = 'knife';
  function select(id) {
    if (id === s.id || (s.owned && !s.owned.has(id))) return;
    last = s.id;
    Object.assign(s, { id, wait: 0.35, loading: 0, zoom: 0, shots: 0 });
    emit({ type: 'switch', weapon: id });
  }
  const startReload = (w, a) => { if (!s.loading && a.mag < w.mag && a.reserve > 0) { s.loading = w.reload; s.zoom = 0; emit({ type: 'reload', weapon: s.id }); } };
  return {
    state: s,
    input(cmd) { pressed |= cmd.buttons & ~held; held = cmd.buttons; },
    tick(cmd, dt, { speed = 0, air = false, crouched = false } = {}) {
      const p = pressed; pressed = 0;
      const step = (d) => { let i = ORDER.indexOf(s.id); do i = (i + d + ORDER.length) % ORDER.length; while (s.owned && !s.owned.has(ORDER[i])); select(ORDER[i]); };
      if (p & BTN.SLOT1 && s.owned) select(ORDER.slice(0, 4).find((id) => s.owned.has(id)) || s.id);
      else if (p & BTN.SLOT1) select(ORDER[ORDER.indexOf(s.id) < 3 ? ORDER.indexOf(s.id) + 1 : 0]);      // cycles the primaries
      else if (p & BTN.SLOT2) select('pistol');
      else if (p & BTN.SLOT3) select('knife');
      else if (p & BTN.NEXT) step(1);
      else if (p & BTN.PREV) step(-1);
      else if (p & BTN.LAST) select(last);
      const w = WEAPONS[s.id], a = s.ammo[s.id];
      if (p & BTN.SCOPE && s.id === 'sniper') s.zoom = (s.zoom + 1) % 3;
      s.wait = s.wait > 1e-9 ? s.wait - dt : 0;      // keeps the sub-tick remainder while firing
      s.since += dt;
      if (s.since > 60 / w.rpm + 0.05) { const k = Math.exp(-dt * 8); s.punch.pitch *= k; s.punch.yaw *= k; }
      if (s.since > 0.4) s.shots = 0;
      s.spread = ((s.zoom ? 0.05 : w.spread[0]) + w.spread[1] * Math.min(1, speed / w.speed) + (air ? w.spread[2] : 0) + w.spread[3] * s.shots) * (crouched ? 0.6 : 1);
      if (p & BTN.RELOAD) startReload(w, a);
      if (s.loading) {
        s.loading -= dt;
        if (w.mode === 'pump' && p & BTN.FIRE && a.mag) s.loading = 0;      // interrupt shell loading
        else if (s.loading <= 1e-9) {
          const n = w.mode === 'pump' ? 1 : Math.min(w.mag - a.mag, a.reserve);
          a.mag += n; if (!infinite) a.reserve -= n;
          s.loading = w.mode === 'pump' && a.mag < w.mag && a.reserve > 0 ? w.reload : 0;
          return null;
        } else return null;
      }
      const trigger = w.mode === 'auto' || w.mode === 'melee' ? cmd.buttons & BTN.FIRE : p & BTN.FIRE;
      if (!trigger || s.wait > 1e-9) return null;
      if (w.mag && !a.mag) { startReload(w, a); return null; }
      if (w.mag) a.mag--;
      s.wait += 60 / w.rpm;
      const rays = Array.from({ length: w.pellets }, () => {
        const r = Math.sqrt(rng.next()) * s.spread * Math.PI / 180, t = rng.next() * Math.PI * 2;
        return { pitch: s.punch.pitch + r * Math.sin(t), yaw: s.punch.yaw + r * Math.cos(t) };
      });
      const kick = w.recoil[Math.min(s.shots, w.recoil.length - 1)];
      s.punch.pitch += kick[0]; s.punch.yaw += kick[1]; s.shots++; s.since = 0;
      emit({ type: 'shot', weapon: s.id });
      return { id: s.id, weapon: w, rays };
    },
  };
}
