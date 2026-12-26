/**
 * Seeded random numbers (architecture rule A5): all gameplay randomness (spread, recoil, bots, map clutter)
 * must come from here, never Math.random. Same seed → same sequence on every device (mulberry32).
 */
export function hashSeed(text) {
  let h = 2166136261 >>> 0;                      // FNV-1a
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export function createRng(seed = 1) {
  let s = (typeof seed === 'string' ? hashSeed(seed) : seed) >>> 0;
  const next = () => {                           // uniform in [0, 1)
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    /** float in [min, max) */
    range: (min, max) => min + next() * (max - min),
    /** integer in [min, max] (both inclusive) */
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** in-place Fisher–Yates */
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      return arr;
    },
    /** save / restore the internal state (replays, network sync) */
    getState: () => s,
    setState(v) { s = v >>> 0; },
    /** independent stream derived from this one, e.g. rng.fork('recoil') */
    fork: (label = '') => createRng((s ^ hashSeed(String(label))) >>> 0),
  };
  return rng;
}
