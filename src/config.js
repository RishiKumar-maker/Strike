/** Global constants. Rename the game here (GAME_TITLE). */
export const GAME_TITLE = 'Site Strike';
/** Fixed simulation rate (architecture rule A7). */
export const SIM_HZ = 60;
export const MAX_SUBSTEPS = 5;
/** Prefix for all localStorage keys. */
export const STORAGE_PREFIX = 'sitestrike.';

/** Movement (metres, seconds). run = pistol speed until weapons exist (P4). */
export const MOVE = { radius: 0.4, stand: 1.8, crouch: 1.35, eyeStand: 1.62, eyeCrouch: 1.17, step: 0.4, gravity: 20, jump: 6.6, run: 6, walkMul: 0.52, crouchMul: 0.34 };

/** Optional TURN servers [{urls, username, credential}] for networks that block direct WebRTC. */
export const TURN = [];
