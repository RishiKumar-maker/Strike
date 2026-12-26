import { getSettings, onSettings } from '../core/storage.js';

// placeholder synth per file name: [pitch Hz, seconds, wave, level]
export const SOUNDS = {
  shot_pistol: [2600, 0.18, 'noise', 0.8], shot_smg: [3200, 0.12, 'noise', 0.7], shot_rifle: [2000, 0.2, 'noise', 0.9], shot_shotgun: [1100, 0.35, 'noise', 1], shot_sniper: [800, 0.6, 'noise', 1], knife_swing: [5000, 0.14, 'noise', 0.3],
  reload: [220, 0.25, 'square', 0.25], switch: [330, 0.1, 'square', 0.2],
  step_concrete: [500, 0.08, 'noise', 0.35], step_wood: [300, 0.09, 'noise', 0.4], step_metal: [900, 0.12, 'triangle', 0.3], step_sand: [1600, 0.1, 'noise', 0.2], step_grass: [2400, 0.1, 'noise', 0.18], step_tile: [1200, 0.07, 'noise', 0.35], land: [200, 0.15, 'noise', 0.5],
  hit_marker: [1800, 0.06, 'sine', 0.4], hurt: [140, 0.2, 'triangle', 0.6], kill: [900, 0.15, 'sine', 0.45],
  bomb_beep: [1400, 0.07, 'sine', 0.5], bomb_planted: [700, 0.5, 'square', 0.25], bomb_defused: [1000, 0.6, 'sine', 0.4], bomb_explode: [250, 2, 'noise', 1],
  grenade_frag: [400, 1, 'noise', 1], grenade_flash: [4000, 0.5, 'noise', 0.8], grenade_smoke: [1500, 1.2, 'noise', 0.4],
  round_start: [520, 0.5, 'triangle', 0.4], round_win: [780, 0.9, 'triangle', 0.4], round_lose: [260, 0.9, 'triangle', 0.4], radio: [1100, 0.12, 'square', 0.2], ui_click: [800, 0.04, 'sine', 0.3],
  amb_outdoor: [300, 4, 'noise', 0.12], music_menu: [220, 8, 'sine', 0.12],
};
const loops = (name) => name.startsWith('amb_') || name.startsWith('music_');

export function synth(ctx, name) {
  const [f, len, wave, level] = SOUNDS[name], rate = ctx.sampleRate, n = Math.floor(len * rate);
  const buffer = ctx.createBuffer(1, n, rate), d = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, env = loops(name) ? 1 : (1 - i / n) ** 2;
    const note = name.startsWith('music_') ? f * [1, 1.25, 1.5, 1.875][Math.floor(t * 2) % 4] : f;
    if (wave === 'noise') low += (Math.random() * 2 - 1 - low) * Math.min(1, f / 6000);
    const phase = (note * t) % 1, v = wave === 'noise' ? low : wave === 'sine' ? Math.sin(phase * Math.PI * 2) : wave === 'square' ? Math.sign(0.5 - phase) : 1 - 4 * Math.abs(phase - 0.5);
    d[i] = v * env * level;
  }
  return buffer;
}

export function createAudio({ maxVoices = 24, fetchFile = (url) => fetch(url), Context } = {}) {
  let ctx = null, bus = null;
  const buffers = new Map(), voices = [], wanted = {}, running = {}, ear = { x: 0, y: 0, z: 0, yaw: 0 };
  const levels = () => { if (!bus) return; const s = getSettings().audio; for (const k of ['master', 'sfx', 'music']) bus[k].gain.value = s[k]; };
  async function load(name) {
    for (const ext of ['mp3', 'ogg']) {              // a real file with the right name replaces the placeholder
      try {
        const res = await fetchFile(new URL(`../../assets/audio/${name}.${ext}`, import.meta.url).href);
        if (res.ok) { buffers.set(name, await ctx.decodeAudioData(await res.arrayBuffer())); return; }
      } catch { /* missing or unreadable: keep the placeholder */ }
    }
  }
  function buffer(name) {
    if (!buffers.has(name)) buffers.set(name, synth(ctx, name));
    return buffers.get(name);
  }
  function play(name, { pos = null, gain = 1, muffled = false, loop = false, to = 'sfx' } = {}) {
    if (!ctx || !SOUNDS[name]) return null;
    let pan = 0;
    if (pos) {
      const dx = pos.x - ear.x, dz = pos.z - ear.z, d = Math.hypot(dx, pos.y - ear.y, dz);
      if (d > 60) return null;
      gain /= 1 + d / 8;
      pan = d > 0.5 ? (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d : 0;
    }
    if (!loop && voices.length >= maxVoices) voices.shift().stop();
    const src = ctx.createBufferSource(), vol = ctx.createGain();
    src.buffer = buffer(name); src.loop = loop; vol.gain.value = gain;
    let node = src;
    const chain = (next) => { node.connect(next); node = next; };
    if (muffled) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; chain(f); }
    chain(vol);
    if (pos && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); chain(p); }
    node.connect(bus[to]);
    if (!loop) { voices.push(src); src.onended = () => { const i = voices.indexOf(src); if (i >= 0) voices.splice(i, 1); }; }
    src.start();
    return src;
  }
  function loopOn(slot) {
    running[slot]?.stop(); running[slot] = null;
    if (wanted[slot]) running[slot] = play(wanted[slot], { loop: true, to: slot === 'music' ? 'music' : 'sfx' });
  }
  return {
    voices, buffers, play,
    listener(pos, yaw) { Object.assign(ear, { x: pos.x, y: pos.y, z: pos.z, yaw }); },
    music(name) { wanted.music = name; loopOn('music'); },
    ambient(name) { wanted.ambient = name; loopOn('ambient'); },
    duck() {
      if (!bus) return;
      const g = bus.music.gain, v = getSettings().audio.music;
      g.setValueAtTime(v * 0.25, ctx.currentTime); g.linearRampToValueAtTime(v, ctx.currentTime + 2);
    },
    /** must run inside a tap or key press (phones) */
    unlock() {
      if (!ctx) {
        const C = Context || globalThis.window?.AudioContext || globalThis.window?.webkitAudioContext;
        if (!C) return;
        ctx = new C();
        bus = { master: ctx.createGain(), sfx: ctx.createGain(), music: ctx.createGain() };
        bus.master.connect(ctx.destination); bus.sfx.connect(bus.master); bus.music.connect(bus.master);
        levels(); onSettings(levels);
        Object.keys(SOUNDS).forEach(load);
        loopOn('music'); loopOn('ambient');
      }
      ctx.resume?.();
    },
  };
}

export const audio = createAudio();
if (globalThis.window?.addEventListener) {
  for (const type of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(type, () => audio.unlock());
  window.addEventListener('click', (e) => { if (e.target.closest?.('button, #menu .row')) audio.play('ui_click'); });
}
