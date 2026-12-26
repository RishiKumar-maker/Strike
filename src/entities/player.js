import * as THREE from 'three';
import { BTN } from '../input/input.js';
import { SIM_HZ, MAX_SUBSTEPS, MOVE as M } from '../config.js';
import { emit } from '../core/events.js';

/** Local player movement at a fixed 60 Hz. `view` = interpolated camera position. */
export function createPlayer(col, map, spawn, onTick) {
  const pos = spawn.position.clone(), prev = pos.clone(), vel = new THREE.Vector3(), view = new THREE.Vector3();
  const state = { grounded: true, crouched: false, noclip: false };
  let acc = 0, wasJump = false, jumpQueued = false, eye = M.eyeStand, stepOff = 0, dip = 0, walked = 0, outside = 0;
  const height = () => (state.crouched ? M.crouch : M.stand);

  function respawn() {
    pos.copy(spawn.position); prev.copy(pos); vel.set(0, 0, 0);
    state.grounded = true; outside = 0; stepOff = 0; dip = 0;
    emit({ type: 'respawn' });
  }
  function land() {
    if (!state.grounded && vel.y < -4) { dip = Math.min(0.18, -vel.y * 0.018); emit({ type: 'land', speed: -vel.y }); }
    state.grounded = true; vel.y = 0;
  }
  function move(dt) {
    const y0 = pos.y, air = !state.grounded;
    pos.addScaledVector(vel, dt);
    const hit = col.push(pos, M.radius, height(), air ? 0 : M.step, air);
    if (hit.floor && vel.y <= 0) land();
    if (hit.ceiling && vel.y > 0) vel.y = 0;
    const g = col.ground(pos, M.step);
    if (state.grounded) {
      if (g !== null && g >= pos.y - M.step) { stepOff = Math.max(-M.step, Math.min(M.step, stepOff + pos.y - g)); pos.y = g; }
      else state.grounded = false;
    } else if (g !== null && vel.y <= 0 && g >= pos.y && g <= y0 + 0.02) { pos.y = g; land(); }
  }
  function tick(cmd, dt) {
    const sy = Math.sin(cmd.yaw), cy = Math.cos(cmd.yaw), down = !!(cmd.buttons & BTN.CROUCH);
    const fx = -sy * cmd.moveY + cy * cmd.moveX, fz = -cy * cmd.moveY - sy * cmd.moveX;
    if (state.noclip) {
      pos.x += fx * 12 * dt; pos.z += fz * 12 * dt;
      pos.y += (Math.sin(cmd.pitch) * cmd.moveY + (cmd.buttons & BTN.JUMP ? 1 : 0) - (down ? 1 : 0)) * 8 * dt;
      vel.set(0, 0, 0); state.grounded = false;
      return;
    }
    if (down) state.crouched = true;
    else if (state.crouched && !col.blocked(pos, M.radius, M.stand, state.grounded ? M.step : 0.05)) state.crouched = false;
    const speed = (state.speed || M.run) * (state.crouched ? M.crouchMul : cmd.buttons & BTN.WALK ? M.walkMul : 1);
    const k = state.grounded ? Math.min(1, dt * 14) : (cmd.moveX || cmd.moveY) ? Math.min(1, dt * 2) : 0;
    vel.x += (fx * speed - vel.x) * k; vel.z += (fz * speed - vel.z) * k;
    if (jumpQueued && state.grounded) { vel.y = M.jump; state.grounded = false; }
    jumpQueued = false;
    if (!state.grounded) vel.y = Math.max(-30, vel.y - M.gravity * dt);
    const n = Math.max(1, Math.ceil(vel.length() * dt / 0.1));
    for (let i = 0; i < n; i++) move(dt / n);

    state.speedNow = Math.hypot(vel.x, vel.z);
    if (state.grounded && !state.crouched && !(cmd.buttons & BTN.WALK)) {                    // walk and crouch are silent
      walked += Math.hypot(vel.x, vel.z) * dt;
      if (walked > 1.9) { walked = 0; emit({ type: 'footstep', surface: 'default' }); }
    }
    const probe = view.copy(pos); probe.y += 0.5;
    outside = map.bounds.containsPoint(probe) ? 0 : outside + dt;
    if (outside > 2 || pos.y < map.bounds.min.y - 5 || map.zones.kill.some((z) => z.containsPoint(probe))) respawn();
  }

  return {
    pos, view, state, respawn,
    update(cmd, dt) {
      const jump = !!(cmd.buttons & BTN.JUMP);
      if (jump && !wasJump) jumpQueued = true;                  // no auto bunny-hop
      wasJump = jump;
      const step = 1 / SIM_HZ;
      acc = Math.min(acc + dt, step * MAX_SUBSTEPS);
      while (acc >= step - 1e-9) { prev.copy(pos); tick(cmd, step); onTick?.(cmd, step); acc -= step; }
      eye += ((state.crouched ? M.eyeCrouch : M.eyeStand) - eye) * Math.min(1, dt * 12);
      stepOff *= Math.exp(-dt * 14); dip *= Math.exp(-dt * 9);
      view.lerpVectors(prev, pos, Math.max(0, acc / step)).y += eye + stepOff - dip;
    },
  };
}
