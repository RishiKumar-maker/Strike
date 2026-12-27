import * as THREE from 'three';
import { buildCollider } from '../world/collision.js';
import { createPlayer } from '../entities/player.js';
import { createCharacter } from '../entities/character.js';
import { defuseRules } from '../game/rounds.js';
import { openQuickSettings } from '../ui/quicksettings.js';
import { createOnline } from '../game/modes/online.js';
import { batchStatic } from '../core/graphics.js';
import { audio } from '../audio/audio.js';
import { on } from '../core/events.js';
import { showHints } from '../ui/hints.js';
import { createDeathmatch } from '../game/modes/deathmatch.js';
import { createRange, buildRangeMap } from '../game/modes/range.js';
import { loadMap } from '../world/maploader.js';
import { onSettings, getSettings } from '../core/storage.js';

/** ?map=blockout|main: loading screen, then walk it (?dev=1 adds noclip: button or N) with spawn facing arrows. */
/** The setting is the width of view on a 16:9 screen; three.js wants the vertical angle. */
const vfov = () => Math.atan(Math.tan(getSettings().game.fov * Math.PI / 360) * 9 / 16) * 360 / Math.PI;

export async function createMapView(id, dm = null) {
  const box = document.createElement('div');
  box.id = 'mapview';
  box.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:6;pointer-events:none;background:rgba(0,0,0,.75);color:#fff;padding:8px 14px;border-radius:6px;text-align:center;font:13px sans-serif';
  const text = document.createElement('div'), bar = document.createElement('progress');
  bar.max = 1;
  box.append(text, bar);
  document.body.append(box);
  const data = id === 'range' ? buildRangeMap() : await loadMap(id, { onProgress: (f, l) => { bar.value = f; text.textContent = `Loading: ${l}`; } });
  bar.remove();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fb4d8);
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(20, 40, 10);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555045, 1.5), sun, data.scene);
  for (const [team, color] of [['t', 0xffa000], ['ct', 0x2060ff], ['dm', 0x20c040]]) {
    for (const s of id === 'range' || dm !== null ? [] : data.spawns[team]) {
      const dir = new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
      scene.add(new THREE.ArrowHelper(dir, s.position.clone().setY(s.position.y + 0.2), 1.5, color, 0.5, 0.35));
    }
  }
  const camera = new THREE.PerspectiveCamera(vfov(), 16 / 9, 0.05, 300);
  const fps = document.body.appendChild(document.createElement('div'));
  fps.id = 'fps'; fps.hidden = true; fps.style.cssText = 'position:fixed;left:140px;bottom:6px;z-index:6;color:#fff;font:12px sans-serif;pointer-events:none';
  let frames = 0, since = performance.now();
  onSettings(() => { camera.fov = vfov(); camera.updateProjectionMatrix(); });
  camera.rotation.order = 'YXZ';
  const start = data.spawns.t[0];
  camera.position.copy(start.position).y += 1.62;
  camera.rotation.y = start.yaw;
  const label = `${{ glb: 'map.glb · walk view', range: 'Range' }[data.source] || 'Blockout · walk view'}` + (data.warnings.length ? ` · ${data.warnings[0]}` : '');
  text.textContent = label;
  if (data.source === 'range' && navigator.maxTouchPoints) text.style.display = 'none';   // pause button sits there

  let range = null;
  const player = createPlayer(buildCollider([...data.colliders, ...(data.blockers || [])]), data, start, (c, dt) => range?.tick(c, dt));
  if (id === 'range' && !new URLSearchParams(location.search).has('room')) range = createRange({ scene, camera, data, player });
  let own = null;
  if (new URLSearchParams(location.search).has('dev')) {
    const toggle = (label, code, top, flip) => {
      const btn = document.createElement('button');
      const run = () => { btn.textContent = `${label}: ${flip() ? 'on' : 'off'}`; btn.blur(); };
      btn.textContent = `${label}: off`;
      btn.style.cssText = `position:fixed;left:50%;top:${top}px;transform:translateX(-50%);z-index:13;padding:8px 14px`;
      btn.addEventListener('click', run);
      window.addEventListener('keydown', (e) => { if (e.code === code && !e.repeat) run(); });
      document.body.append(btn);
    };
    toggle('Noclip', 'KeyN', 110, () => (player.state.noclip = !player.state.noclip));
    toggle('Third person', 'KeyV', 150, () => {
      if (!own) { own = createCharacter({ team: 'ct' }); scene.add(own.group); own.on = false; }
      own.on = !own.on; own.group.visible = own.on; camera.userData.third = own.on;
      return own.on;
    });
  }

  const q = new URLSearchParams(location.search);
  const rules = q.has('defuse') ? defuseRules({ target: +q.get('rounds') || 7, side: q.get('side') }) : null;
  const match = q.has('room') ? createOnline({ scene, camera, data, collider: buildCollider(data.colliders) }) : dm === null ? null : createDeathmatch({ scene, camera, data, collider: buildCollider(data.colliders), difficulty: dm, rules, team: +q.get('team') || 5 });
  box.hidden = !!match;
  if (match || range) showHints();
  if (data.source === 'glb') batchStatic(data.scene);          // after the collider is built
  audio.music(null); audio.ambient('amb_outdoor');
  if (!match) on((e) => {                                     // range and map view: only your own player emits
    const name = { shot: e.weapon === 'knife' ? 'knife_swing' : `shot_${e.weapon}`, reload: 'reload', switch: 'switch', hit: 'hit_marker', kill: 'kill', land: 'land', footstep: 'step_concrete' }[e.type];
    if (name) audio.play(name);
  });
  const quit = document.createElement('button');
  quit.textContent = 'Quit to menu';
  quit.style.cssText = 'pointer-events:auto;margin-top:8px;padding:8px 14px';
  quit.addEventListener('click', () => location.assign(location.pathname));
  const options = document.createElement('button');
  options.textContent = 'Settings';
  options.style.cssText = 'pointer-events:auto;margin:8px 8px 0 0;padding:8px 14px';
  options.addEventListener('click', openQuickSettings);
  quit.hidden = options.hidden = true;
  box.append(document.createElement('br'), options, quit);
  return {
    scene, camera, data, player, match,
    update(cmd, dt) {
      if (match) return match.update(cmd, dt);
      range?.input(cmd);
      frames++;
      const now = performance.now();
      if (now - since >= 500) { fps.textContent = `${Math.round(frames * 1000 / (now - since))} FPS`; frames = 0; since = now; }
      fps.hidden = !getSettings().video.showFps;
      player.update(cmd, dt);
      camera.position.copy(player.view);
      camera.rotation.set(cmd.pitch, cmd.yaw, 0);
      range?.frame(dt, cmd);
      if (own?.on) {
        own.update({ speed: player.state.speedNow || 0, crouched: player.state.crouched, grounded: player.state.grounded }, dt);
        own.group.position.copy(player.pos); own.group.rotation.y = cmd.yaw + Math.PI;
        camera.position.x += Math.sin(cmd.yaw) * 2.5; camera.position.z += Math.cos(cmd.yaw) * 2.5; camera.position.y += 0.3;
      }
    },
    resize(aspect) { camera.fov = vfov(); camera.aspect = aspect; camera.updateProjectionMatrix(); },
    setPaused(p) { quit.hidden = options.hidden = !p; if (!p) document.getElementById('quickset')?.remove(); box.hidden = !!match && !p; text.textContent = p ? 'PAUSED: click or tap to resume' : label; },
  };
}
