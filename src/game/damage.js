/** Damage formula (design bible 6.4). Returns health and armor lost. */
const ZONES = { chest: 1, stomach: 1.25, legs: 0.75 };
export function computeDamage(w, zone, dist, { armor = 0, helmet = false, back = false } = {}) {
  const raw = (back && w.back ? w.back : w.dmg) * (zone === 'head' ? w.head : ZONES[zone]) * w.range ** (dist / 12.7);
  if (armor <= 0 || (zone === 'head' && !helmet)) return { health: raw, armor: 0 };
  return { health: raw * w.pen, armor: Math.min(armor, (raw - raw * w.pen) / 2) };
}
