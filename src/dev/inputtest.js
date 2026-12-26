import * as THREE from 'three';
import { BTN, buttonNames } from '../input/input.js';
import { hintLine } from '../input/hints.js';
import { getSettings, onSettings } from '../core/storage.js';

/** Dev-only input test room, opened with ?input=1. Shows the live PlayerCommand. P2.3 extends it for touch + gamepad. */
const CSS = `
#it-cross{position:fixed;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;pointer-events:none;z-index:6}
#it-cross::before,#it-cross::after{content:"";position:absolute;background:#fff;box-shadow:0 0 2px #000}
#it-cross::before{left:8px;top:0;width:2px;height:18px}#it-cross::after{left:0;top:8px;width:18px;height:2px}
#it-panel,#it-hints{position:fixed;z-index:6;pointer-events:none;background:rgba(0,0,0,.6);border-radius:4px;font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;padding:5px 8px}
#it-panel{right:calc(60px + var(--sar));top:calc(8px + var(--sat));white-space:pre}
#it-hints{left:calc(8px + var(--sal));bottom:calc(26px + var(--sab));max-width:48vw;opacity:.85}
#it-msg{position:fixed;left:50%;top:62%;transform:translateX(-50%);z-index:7;pointer-events:none;padding:12px 20px;text-align:center;
 background:rgba(0,0,0,.78);border:1px solid var(--accent);border-radius:6px;font-size:18px}
[hidden]{display:none!important}`;
const WALLS = [ // x, z, rotation.y, colour (N red, S blue, E green, W yellow)
  [0, -8, 0, 0xb04040], [0, 8, Math.PI, 0x4060c0], [8, 0, -Math.PI / 2, 0x40a050], [-8, 0, Math.PI / 2, 0xc0a030],
];
const deg = (r) => (r * 180 / Math.PI).toFixed(1);
const sgn = (v) => (v >= 0 ? '+' : '') + v.toFixed(2);

export function createInputTest({ input, kbm, pad }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const mk = (id) => { const e = document.createElement('div'); e.id = id; e.hidden = true; document.body.appendChild(e); return e; };
  const cross = mk('it-cross'), panel = mk('it-panel'), hints = mk('it-hints'), msg = mk('it-msg');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10131a);
  scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x303040, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 6, 2);
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ color: 0x2b303b, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor, new THREE.GridHelper(16, 16, 0x888888, 0x444444));
  for (const [x, z, ry, color] of WALLS) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
    w.position.set(x, 2, z); w.rotation.y = ry;
    scene.add(w);
  }
  const box = new THREE.BoxGeometry(1, 1, 1), grey = new THREE.MeshStandardMaterial({ color: 0x7a8396 });
  for (const [x, z, s] of [[-3, -3, 1.2], [4, -4, 1.6], [-5, 4, 1], [3, 3, 0.8], [0, -6, 2]]) {
    const m = new THREE.Mesh(box, grey); m.scale.set(s, s, s); m.position.set(x, s / 2, z); scene.add(m);
  }

  const camera = new THREE.PerspectiveCamera(getSettings().game.fov, 16 / 9, 0.05, 60);
  camera.rotation.order = 'YXZ';
  onSettings((path) => { if (path === 'game.fov' || path === 'all') { camera.fov = getSettings().game.fov; camera.updateProjectionMatrix(); } });

  let px = 0, pz = 5, eye = 1.6, y = 0, vy = 0, paused = false, last = null, acc = 0, hintText = '', wasFire = false;

  function refresh() {
    const locked = kbm.isLocked(), mode = input.getMode(), pi = pad.info(), touchMode = mode === 'touch';
    msg.hidden = !paused && (locked || mode !== 'kbm');
    msg.textContent = paused ? (touchMode ? 'PAUSED — tap to resume' : mode === 'gamepad' ? 'PAUSED — press A or Menu to resume' : 'PAUSED — click to resume')
      : 'Click to capture the mouse';
    hints.hidden = touchMode;
    const h = hintLine(mode, pi.id);                      // per-device hints, follow rebinds + the connected pad's style
    if (h !== hintText) { hintText = h; hints.textContent = h + (mode === 'kbm' ? ' · Esc: pause' : ''); }
    if (!last) { panel.textContent = 'INPUT TEST\nno command yet'; return; }
    panel.textContent =
      `INPUT TEST   device: ${input.getMode()}\n` +
      `${touchMode ? 'touch: joystick left, drag right to look' : 'mouse lock: ' + (locked ? 'yes' + (kbm.rawRequested() ? ' (raw)' : ' (normal)') : 'no')}   state: ${paused ? 'PAUSED' : 'running'}\n` +
      `seq ${last.seq}   dt ${(last.dt * 1000).toFixed(1)} ms\n` +
      `move  x ${sgn(last.moveX)}  y ${sgn(last.moveY)}\n` +
      `view  yaw ${deg(last.yaw)}°  pitch ${deg(last.pitch)}°\n` +
      `btn   ${buttonNames(last.buttons).join(' ') || '-'}\n` +
      `pos   ${px.toFixed(1)}, ${pz.toFixed(1)}   eye ${eye.toFixed(2)} m\n` +
      (pi.connected ? `pad   ${pi.style} · LS ${sgn(pi.ls[0])} ${sgn(pi.ls[1])} · RS ${sgn(pi.rs[0])} ${sgn(pi.rs[1])} · LT ${pi.lt.toFixed(2)} RT ${pi.rt.toFixed(2)}` : 'pad   none (press a button on the controller)');
  }

  function update(cmd, dt) {
    last = cmd;
    const fire = !!(cmd.buttons & BTN.FIRE);
    if (fire && !wasFire && input.getMode() === 'gamepad') pad.rumble(70, 0.5, 0.25);   // feel check for vibration
    wasFire = fire;
    const slow = cmd.buttons & (BTN.WALK | BTN.CROUCH);
    const speed = slow ? 2.5 : 5;
    const sy = Math.sin(cmd.yaw), cy = Math.cos(cmd.yaw);
    px = Math.max(-7.4, Math.min(7.4, px + (-sy * cmd.moveY + cy * cmd.moveX) * speed * dt));
    pz = Math.max(-7.4, Math.min(7.4, pz + (-cy * cmd.moveY - sy * cmd.moveX) * speed * dt));
    if (cmd.buttons & BTN.JUMP && y === 0) vy = 4.5;           // visual jump only (real movement is P3)
    vy -= 12 * dt; y = Math.max(0, y + vy * dt); if (y === 0) vy = 0;
    eye += ((cmd.buttons & BTN.CROUCH ? 1.1 : 1.6) - eye) * Math.min(1, dt * 12);
    camera.position.set(px, eye + y, pz);
    camera.rotation.set(cmd.pitch, cmd.yaw, 0);
    acc += dt;
    if (acc > 0.1) { acc = 0; refresh(); }
  }

  return {
    scene, camera,
    update,
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },
    setPaused(p) { paused = p; refresh(); },
    enter() { for (const e of [cross, panel, hints, msg]) e.hidden = false; refresh(); },
    leave() { for (const e of [cross, panel, hints, msg]) e.hidden = true; },
  };
}
