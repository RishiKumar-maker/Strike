import { NADES } from '../weapons/grenades.js';
import { WEAPONS } from '../weapons/weapons.js';
export const ECON = { start: 800, max: 16000, win: 3250, loss: 1400, step: 500, lossMax: 3400, plantLoss: 800, objective: 300 };
export const GEAR = { armor: 1000, kit: 400 };
export const price = (id) => GEAR[id] ?? NADES[id]?.price ?? WEAPONS[id].price;
export const pay = (e, n) => { e.money = Math.min(ECON.max, e.money + n); };
export const lossBonus = (streak) => Math.min(ECON.lossMax, ECON.loss + ECON.step * (streak - 1));
export function resetGear(e) {
  Object.assign(e, { armor: 0, helmet: false, kit: false, nades: { frag: 0, flash: 0, smoke: 0 } });
  Object.assign(e.arsenal.state, { id: 'pistol', owned: new Set(['knife', 'pistol']) });
}
export function buy(e, id) {
  const a = e.arsenal.state;
  if (e.money < price(id)) return false;
  if (id === 'armor') { if (e.armor >= 100 && e.helmet) return false; e.armor = 100; e.helmet = true; }
  else if (NADES[id]) { if (e.nades[id]) return false; e.nades[id] = 1; e.sel = id; }
  else if (id === 'kit') { if (e.kit || e.team !== 'ct') return false; e.kit = true; }
  else {
    if (a.owned.has(id)) return false;
    for (const p of ['rifle', 'smg', 'shotgun', 'sniper']) a.owned.delete(p);
    a.owned.add(id); a.id = id;
  }
  e.money -= price(id);
  return true;
}
export function quickBuy(e) {
  buy(e, 'armor');
  if (e.arsenal.state.owned.size < 3) ['rifle', 'smg'].some((id) => buy(e, id));
  if (e.team === 'ct') buy(e, 'kit');
}
