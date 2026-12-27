# PROJECT_STATE
BUILD: 1.0.0-rc10 | LAST_DONE: P15 (release candidate) | NEXT: device BUG: reports, then sign-off
**USER RULE (24 Dec 2026): finish a whole phase in one turn; don't stop at a step boundary. If a phase really can't fit, say exactly what is left. Every completed phase is delivered with a zip of the whole project.**
READ FIRST: docs/HANDOFF_FOR_NEXT_CHAT.md. Tests: `cd tests && npm install && node run_all.mjs` (34 runs / 756 checks at 1.0.0-rc10; tests/browser_smoke.py loads real pages).
## Phase checklist   (✅ done · 🟡 in progress · ⬜ todo)
P0–P15 ✅ built (1.0.0-rc10); none signed off on a real device. Gaps: see docs/HANDOFF_FOR_NEXT_CHAT.md.
P14.2 (device fixes) and the release tag wait for the user's BUG: reports and sign-off.
## Files   (path — purpose — exports)
index.html — import map (three@0.170.0, three/addons/, three-mesh-bvh@0.7.8), viewport-fit=cover, boot/error inline script (blocks the screen with a message only BEFORE first frame; later errors go to console / debug overlay)
css/main.css (+ css/menu.css) — safe-area vars, 100dvh, canvas, #boot-msg (z30), #build-tag, .boot-error, #fs-btn (z12), #rotate-overlay (z20), #dbg + #dbg-log (z15)
src/build.js — BUILD string shown bottom-left — BUILD
src/config.js — GAME_TITLE, SIM_HZ=60, MAX_SUBSTEPS=5, STORAGE_PREFIX — same names
src/core/appstate.js — state machine BOOT→MENU→LOADING→PLAY→PAUSE — STATE, getState, setState, canTransition, onState
src/core/device.js — device/capability detection — device, readGpu(gl), isLandscape()
src/ui/debug.js — ?debug=1 overlay: FPS/ms/worst, draw calls, tris, geo/tex, device info, on-screen console (errors, warnings, rejections) with Copy/Clear/hide — initDebug() → {enabled, onFrame(ms, renderer)}
src/ui/screen.js — portrait 'rotate your device' overlay (mobile only; pauses PLAY) + fullscreen button (hidden if API missing) — initScreen()
src/core/storage.js — versioned settings (SCHEMA, getSettings, setSetting('group.key', v), resetSettings, onSettings(fn(path,v)), storageOK, store.get/set, SETTINGS_VERSION)
src/ui/settings.js — Settings screens built from SCHEMA (Game/Video/Audio/Controls + two-tap reset) — settingsScreens()
src/ui/menu.js — menu shell: screens main / sp / mp / host / join / about + settings screens; item types btn/choice/slider/input/txt, keyboard + gamepad + mouse + touch nav, toast — initMenu({engine}) → {update(now), toast}; spSetup, hostSetup
src/ui/backdrop.js — placeholder 3D menu backdrop (orbiting camera around crates/walls) — createBackdrop() → {scene, camera, update(dt), resize(aspect)}
css/menu.css — menu panel, rows, buttons, toast, short-height (phone landscape) rules
src/input/input.js — PlayerCommand merge: BTN bitmask, buttonNames, createInput() → {addSource, sample(dt), setView, getView, getMode, onMode}
src/input/binds.js — rebindable actions (ACTIONS), storage key `sitestrike.binds` {v:1}: getBinds, actionForCode, setBind(id, slot, code) → {ok, stolenFrom, error}, clearBind, resetBinds, onBinds, unboundActions, prettyCode
src/input/kbm.js — keyboard + mouse source with pointer lock (raw mouse first, normal fallback): createKbm({canvas,onLock,onUnlock,onLockError,onAction}) → {poll, setEnabled, lock, unlock, isLocked, rawRequested, dispose}
src/core/rng.js — seeded RNG (rule A5): createRng(seed|string) → {next, range, int, chance, pick, shuffle, getState, setState, fork(label)}, hashSeed
src/world/blockout.js — buildBlockout({seed, onProgress, yieldFn}) → MapData: procedural 100×80 m two-site map to the naming convention (see Decisions)
src/world/maploader.js — loadMap(id='blockout', {onProgress(f,label), seed}) → MapData (unknown id → blockout + warning), validateMap(d), disposeMap(d), MAPS. MapData = {id,name,source,scene:Group,colliders:Mesh[],spawns:{t,ct,dm:[{name,position,yaw}]},zones:{siteA,siteB,buyT,buyCT:Box3,kill:[]},bounds:Box3,waypoints:[],boxes,warnings}
src/world/glbmap.js — GLB map + naming convention (Draco, meshopt; no KTX2) — parseMap(root,id), loadGlbMap(id,onProgress)
src/dev/mapview.js — ?map=blockout|main: loading bar, walk view (?dev=1: noclip button / N), spawn arrows — createMapView(id)
src/world/collision.js — one static BVH; capsule push-out + ground rays — buildCollider(meshes) → {push, ground, blocked}
src/entities/player.js — 60 Hz movement + camera feel — createPlayer(col, map, spawn) → {update(cmd,dt), pos, view, state, respawn}
src/core/events.js — game events (A6): on, emit; so far footstep, land, respawn
src/weapons/weapons.js — table, inventory, firing, spread, recoil — WEAPONS, createArsenal() → {input(cmd), tick(cmd,dt,move), state}
src/weapons/viewmodel.js — GLB guns (procedural kick/reload/draw; SMG, sniper = boxes) — createViewModel(camera)
src/weapons/fx.js — pooled flash, tracers, decals ≤64, sparks — createFx(scene, camera)
src/entities/character.js — soldier split into 6 limbs, procedural animation, held gun — createCharacter({team,weapon}) → {group, update(flags,dt), shoot}
src/entities/hitboxes.js — height-slice zones — rayHit(origin, dir, pos, yaw, crouched, far)
src/game/sim.js — all match truth, no DOM — createSim({map,collider,difficulty,bots}) → {step(dt,cmd), events, entities, over, time}
src/world/nav.js — flood-fill grid + A* — createNav(col,map) → {path, nodes, random}
src/entities/bot.js — DIFFICULTY, createBot(entity, ctx).think(dt) → cmd
src/game/modes/deathmatch.js — ?dm=<difficulty>&map= : HUD, killfeed, scoreboard, end screen
src/game/rounds.js — defuseRules(opts) plugged into createSim({rules}): rounds, side swap, bomb, objectives
src/game/economy.js — money, buy, quickBuy, gear
src/ui/buy.js — buy menu, banner, bomb marker
src/net/ — net.js (Trystero 0.21.8), interp.js, netsim.js (hostNet wraps the sim; mirrorSim feeds the friend's match view)
src/game/modes/online.js — ?room=CODE[&host=1]: lobby, online Deathmatch/Defuse
src/core/touchlayout.js — saved button layout: load/save/applyLayout
src/ui/layouteditor.js, quicksettings.js — opened from the pause screen in a match or ?range
src/ui/hud.js — radar, damage direction, low-HP vignette — createHud({sim})
src/audio/audio.js — SOUNDS, synth placeholders, buses, positional, unlock; hooks.js — createSoundscape({sim, collider})
src/core/graphics.js — TIERS, dynamic resolution, batchStatic, sky/fog/env/shadows, High post (PC)
sw.js — offline cache; bump VERSION with src/build.js each deploy, add new src files to CORE (tests check both)
src/core/platform.js — wake lock, fatal error screen, context loss, SW registration
tools/OPTIMIZE.md — gltf-transform commands
SOUND_GUIDE.md — files to put in assets/audio/ (.mp3 or .ogg)
src/weapons/grenades.js — createGrenades (arc, frag, smoke, flash) used by the sim
src/ui/utility.js — grenade visuals, blind overlay, selector, radio + ping
src/game/damage.js — computeDamage(weapon, zone, dist, opts)
src/game/modes/range.js — ?range: dummies, hitscan, box view model, HUD — buildRangeMap, createRange
MAP_GUIDE.md — naming rules for map.glb
src/input/gamepad.js — pad source (first connected pad, standard mapping): createGamepad({onAction}) → {scan, poll, setEnabled, consumeResume, info, rumble, dispose}; PAD_MAP, padStyle(id) xbox|ps|nintendo, padLabel(i,id)
src/input/hints.js — per-device button hints: hintFor(action, mode, padId), hintLine(mode, padId), HINT_ACTIONS, actionLabel — keyboard hints follow rebinds, pad hints follow the pad style
src/input/touch.js — touch source: floating/fixed joystick (tilt<50% = WALK), right-side look drag, FIRE drag-look, 12 buttons (+optional FIRE2), multitouch by pointerId, haptics, gesture blocking; injects its own CSS — createTouch({onAction}) → {poll, setEnabled, releaseAll, dispose}; computeLayout(vw, vh, insets, left, second); BUTTONS
src/dev/inputtest.js — dev test room opened with ?input=1: crosshair, live PlayerCommand + pad panel, per-device hints, prompts per device, rumble on FIRE
src/main.js — WebGL boot, applies Video settings (pixel-ratio cap, resolution scale, FPS cap), renders backdrop, resize, tab-hidden pause, wires menu/debug/screen, first frame → MENU
assets/models/ — map.glb, player.glb, weapon_pistol(.glb/_world.glb), weapon_rifle(.glb/_world.glb), weapon_shotgun.glb, weapon_knife.glb, bomb.glb, grenade_frag.glb (already renamed per manifest; in the zip)
Not in repo (unused for now): M939 Truck, Gun Case(s), bullet models, Rigged Fps Arms, LowPoly FPS Lite kit files.
## Contracts
- Units: 1 unit = 1 m, Y up (three.js axes). Map extents x ±40, z ±30 (north = −z).
- Map node names (map.glb): `map_visual` (1 merged mesh, 1 draw call), `collision_static` (83 AABB boxes + ground),
  `zone_site_a`, `zone_site_b`, `zone_buy_t`, `zone_buy_ct`, `bounds` (80×60×12 box),
  `spawn_t_01..05`, `spawn_ct_01..05`, `spawn_dm_01..16`. Collision/zone meshes must be hidden by the loader.
- Spawn facing = node rotation about Y; intended forward is −Z after rotation. Confirmed from map.glb data (T face north, CT south); arrows in ?map=main, not yet seen on screen.
- Weapon ids: knife pistol smg rifle shotgun sniper. Grenades: frag flash smoke. Plus bomb. UI shows GENERIC names only (R13).
- Anim names in the weapon GLBs carry the prefix `Armature|` (e.g. `Armature|Shoot`). Look clips up by manifest, never by guess.
- Player model faces +Z in file space and is 1.92 m tall → loader rotates to game forward and scales ~0.94 to reach 1.8 m.
## Decisions
- G throws, 4 swaps grenade; DM gives one of each. Frag kill pays $300. Left over: radio as a wheel, drop/MVP polish, clock sync, bandwidth cap, desync detection, net debug panel.
- Online: host runs the sim; friends take bot slots, send input + position (speed/rise check). Rewind = ping + 0.1 s. Left: clock sync, bandwidth cap, desync detection beyond snap-back, net debug overlay.
- DM: 7 bots, no armor, endless reserve ammo. Bots drive the same player + arsenal code as you. Nav keeps one height per grid cell; wp_* not read. Menu starts a match or range by reloading with a URL.
- Soldier is unrigged: limbs cut by position (partOf). Team tint = torso + arms colour (palette swatch not found). Held gun hangs on the chest, not a hand bone. Arms are not hit zones.
- View models aligned in viewmodel.js FIT (gun GLBs point +X); their clips are not played. Input `look.zoom/stepScope`: scoped look speed, touch SCOPE taps through sniper zooms.
- Spread and kick numbers live in weapons.js (the bible gives only the formula). Armor applies to every body zone, head only with helmet. SLOT1 cycles the four primaries. Range ammo is endless.
- Movement (config MOVE): run 6 m/s until weapons set speed (P4). Grounded = capsule lifted by step 0.4 + 9 ground rays; airborne = full capsule. Outside bounds 2 s, or in kill zone → back to spawn.
- PlayerCommand = {seq, dt, moveX (−1 left..+1 right), moveY (−1 back..+1 fwd), yaw, pitch (ABSOLUTE rad; yaw 0 faces −Z, + turns left; pitch + looks up, clamped ±(90°−0.06°)), buttons}. BTN bits: FIRE 1, SCOPE 2, RELOAD 4, JUMP 8, CROUCH 16, WALK 32, USE 64, GRENADE 128, SLOT1–5 256–4096, LAST 8192, NEXT 16384, PREV 32768. input.sample() merges sources (moves add, clamped to unit length; look deltas add; buttons OR). Short taps are latched until the next sample; slot/last/next/prev are one-shot, others held. UI-only actions (buy, scoreboard, ping, pause) go to onAction. Device mode (A8) = source with newest lastActive (kbm/touch/gamepad); all sources still sum.
- PC: WASD(+arrows), LMB fire, RMB scope, R, Space, C/Ctrl crouch, L-Shift walk, E use, G grenade, 1–5, Q last, wheel next/prev, B buy, Tab scoreboard, Esc releases the mouse → PAUSE. Reserved (unbindable): Esc, F1–F12, Meta/OS, ContextMenu, PrintScreen, Pause. One key = one action (rebinding moves it). Binds stored `sitestrike.binds` {v:1}. Look 0.0016 rad/count × game.sens (× adsSens while scoped), invertY, jumps >500 ignored; raw-mouse lock first, normal fallback. kbm active only in PLAY; click on canvas = lock → PLAY. Wheel accumulator resets after 250 ms/direction change.
- Touch: 844×390 design units, scale u = clamp(min(vh/390, vw/640), 0.8, 1.25), safe-area aware. FIRE(hold, drag looks) JUMP CROUCH RELOAD SWITCH SCOPE(toggle) USE NADE + BUY/TAB/PING/PAUSE; joystick unit-vector, WALK when tilt < 50%, dead zone 12%; look 0.0045 rad/px × controls.touchSens. Shown on coarse-pointer devices or after a real touch; never uses pointer lock (tap resumes, taps <500 ms after pausing ignored). Portrait pauses (screen.js). CSS of touch + test room is injected by the JS (no css/hud.css yet).
- Gamepad (standard mapping): LS move (radial dead zone controls.padDeadzone), RS look 3.4 rad/s × padSens, curve m^1.6; RT fire, LT scope (35/20% hysteresis), A jump, B crouch, X reload, Y next, LB grenade, RB last, D-pad ↑buy ↓use ←ping →prev, L3 walk, View scoreboard, Menu pause; A/Menu resume. Pad activity = button press or stick/trigger CHANGE > 30% (held/drift never counts). Labels by Gamepad.id: xbox|045e / 054c|playstation|dualshock|dualsense|sony / 057e|nintendo; rumble via vibrationActuator, respects controls.haptics. hintFor(action, mode, padId) gives per-device prompts.
- Settings `sitestrike.settings` {v:1,data}; paths game.{sens,adsSens,fov,invertY} video.{quality low|med|high|auto,resScale,fpsCap 0|30|60} audio.{master,sfx,music} controls.{padDeadzone,padSens,touchSens,touchOpacity,joystick,leftHanded,secondFire,haptics}. Invalid/corrupt → per-key defaults; saves debounced 250 ms, flushed on pagehide. Video applies live: pixel ratio = min(DPR, cap) × resScale, cap low 1 / med 1.5 / high 2 (Auto by device.tier). Two-tap reset. Migration: bump SETTINGS_VERSION + MIGRATIONS[old].
- App: states BOOT→MENU→LOADING→PLAY⇄PAUSE (illegal moves rejected). Menu only in MENU; keyboard/gamepad/mouse/touch nav; nothing auto-focused on touch. Debug overlay only with ?debug=1; rotate overlay on mobile portrait (pauses PLAY); fullscreen button hidden where unsupported. body touch-action:none (menus opt in with pan-y). P1.1 and P3.1 were split (R10: >6 files).
- Menu SP setup: mode Defuse/Deathmatch, team size 1v1–5v5, difficulty Easy/Normal/Hard, rounds 5/8/13, side T/CT/Random; Start/Join/Create/Range show "coming in Pn" toasts until built. Join code = 4 letters.
- Blockout map (P3.1a, replaces nothing: map.glb stays the real map candidate): seeded (rng, seed 1), 104 solids, 1 visual mesh `map_visual` (vertex colours, 1252 tris, 1 draw call) + 1 hidden `collision_static` (1244 tris) + spawn empties. Names/zones/bounds per convention. Test features: A stairs 6×0.2 m + 1.2 m platform, B ramp 13.5° + platform, mid-west crouch vent (opening 1.4 m), mid-east window (sill 1.0, head 2.4), doors (lintel 2.6), 0.9 m jump crates, 1.4 m low walls, 2 m cover. DM spawns: farthest-point, ≥1.5 m clearance. Spawn yaw uses the PlayerCommand convention (T 0 = north, CT π). Routes T→site ≈76 m, CT→site ≈35 m (ratio 2.2).
- Real map = Low Poly FPS Lite kit baked into map.glb (FBX2glTF, palette texture re-embedded, 1 visual mesh + collision boxes, validator-clean). Character = Soldier as-is, unrigged (procedural motion, option A); team tint by recolouring palette swatches (P5.1). SMG/Sniper = box placeholders; flash/smoke reuse frag model; shotgun/knife/bomb no arms rig (procedural). Muzzle: pistol `Barrel_end`, others via config offset. Images placeholders; audio P12. Libs: three@0.170.0, three-mesh-bvh@0.7.8.
## ASSET_MANIFEST
```json
{
  "version": 1,
  "maps": [{ "id": "main", "file": "assets/models/map.glb", "status": "provided",
    "names": { "collision": ["collision_static"],
      "spawnT": ["spawn_t_01","spawn_t_02","spawn_t_03","spawn_t_04","spawn_t_05"],
      "spawnCT": ["spawn_ct_01","spawn_ct_02","spawn_ct_03","spawn_ct_04","spawn_ct_05"],
      "spawnDM": ["spawn_dm_01","spawn_dm_02","spawn_dm_03","spawn_dm_04","spawn_dm_05","spawn_dm_06","spawn_dm_07","spawn_dm_08","spawn_dm_09","spawn_dm_10","spawn_dm_11","spawn_dm_12","spawn_dm_13","spawn_dm_14","spawn_dm_15","spawn_dm_16"],
      "sites": ["zone_site_a","zone_site_b"], "buy": ["zone_buy_t","zone_buy_ct"], "bounds": "bounds", "waypoints": [] },
    "notes": "Kit-built blockout, 15k tris, 1.1 MB. No wp_* (auto nav grid), no surface-type names (default footsteps). CT walks ~32 m to a site, T ~70 m: balance tweak pending." }],
  "player": { "file": "assets/models/player.glb", "status": "provided", "height_m": 1.92,
    "animations": { "idle": "", "walk": "", "run": "", "crouch_idle": "", "crouch_walk": "", "jump": "", "shoot": "", "reload": "", "death": "" },
    "bones": { "head": "", "spine": "", "handR": "" }, "teamTintMaterial": "Material.002",
    "notes": "Static mesh node Cube.011 (scale 100, rot -90 deg X baked in node), 7104 tris, 1 material, 56x56 palette texture, A-pose, faces +Z, NO skeleton / NO animations. Procedural pose in P5." },
  "weapons": {
    "pistol":  { "file": "assets/models/weapon_pistol.glb", "world": "assets/models/weapon_pistol_world.glb", "status": "provided", "muzzle": "Barrel_end",
      "anims": { "idle": "Armature|Idle", "shoot": "Armature|Shoot", "reload": "Armature|Reload", "grip": "Armature|Grip" },
      "notes": "View: mesh nodes ArmModel + Glock19, 82 joints (Slide, Trigger, Barrel, SlideCatch...). World: joints Root Slide Trigger Magazine Barrel SlideCatch, no anims." },
    "rifle":   { "file": "assets/models/weapon_rifle.glb", "world": "assets/models/weapon_rifle_world.glb", "status": "provided", "muzzle": "",
      "anims": { "idle": "Armature|Idle", "shoot": "Armature|Shoot", "reload": "Armature|Reload" },
      "notes": "View: ArmModel + AKM_model, 56 joints, shoot clip 0.17 s. World: joints Root Magazine Trigger Bolt. No muzzle node." },
    "shotgun": { "file": "assets/models/weapon_shotgun.glb", "status": "provided", "muzzle": "", "anims": {},
      "notes": "Mesh node Mossberg590A1, joints Root Trigger FR (pump). No arms, no anims." },
    "knife":   { "file": "assets/models/weapon_knife.glb", "status": "provided", "muzzle": "", "anims": {}, "notes": "Mesh node CombatKnife, 408 tris, static." },
    "smg":     { "file": "", "status": "placeholder", "muzzle": "", "anims": {} },
    "sniper":  { "file": "", "status": "placeholder", "muzzle": "", "anims": {} }
  },
  "extras": {
    "bomb": { "file": "assets/models/bomb.glb", "status": "provided", "notes": "Mesh node C4, static, 3.7k tris." },
    "grenades": {
      "frag":  { "file": "assets/models/grenade_frag.glb", "status": "provided", "notes": "Nodes Grenade + Pin, static." },
      "flash": { "file": "assets/models/grenade_frag.glb", "status": "provided", "notes": "Reuse of frag model, tinted." },
      "smoke": { "file": "assets/models/grenade_frag.glb", "status": "provided", "notes": "Reuse of frag model, tinted." }
    }
  },
  "images": { "logo": "placeholder", "menu_bg": "placeholder", "decal_bullet": "placeholder", "smoke": "placeholder", "flash": "placeholder", "weapon_icons": "placeholder", "radar_main": "placeholder" },
  "audio": { "status": "later" }
}
```
## Known bugs / Unverified
- NOTHING has run in a real browser yet (the assistant has none). Verified in jsdom/Node: syntax, import graph, real three r170 with a fake GPU, 19 end-to-end scenarios and unit suites (storage, input/binds, kbm, touch, pad). Needs YOUR check on real PC + phone + controller: look/colours/layout, the GitHub Pages deploy (Appendix A), real localStorage across reloads, slider dragging, all controls.
- Pages readiness (static scan): no absolute paths, exact-case relative imports, only host jsdelivr.net, no asset > 25 MB.
- Input: real pointer lock + raw mouse and feel of defaults (mouse 0.0016 rad/count, touch 0.0045 rad/px, pad 3.4 rad/s); Chrome blocks re-locking ~1 s after Esc; iPhone Safari has no pointer lock (touch is used).
- Touch: layouts computed (no overlaps on 9 screen sizes incl. notch + left-handed) but never seen on a phone: thumb reach, real multitouch, iOS gesture blocking, vibration (Android Chrome only), env() safe-area probe.
- Gamepad: never held; browsers expose a pad only after a button press; Firefox/Safari may report non-standard mapping (warned once, Xbox layout assumed); rumble is Chromium-only; menu.js has its own simple pad navigation (A/B/D-pad).
- TODO: key-rebinding screen (binds.js ready); touch layout editor (P8.3); gyro; pad button remapping. Ctrl crouch: Ctrl+W/T can't be blocked, C is safer.
- Dev test room: `<page>/?input=1` (+ `&debug=1`; its Copy button makes a bug report). About credits are placeholders: confirm asset licences before release (P15).
- Blockout (P3.1a): verified headlessly only (own grid + Dijkstra, raycasts on the real collision mesh, 61 checks); never rendered in a browser. Loading bar + `?map=` viewer: jsdom only, blockout only.
- Map: map.glb passes the glTF validator + a walkability check (26 spawns reachable) but parses with three r170 in Node; never rendered; map id `main` = map.glb; Building_01 solid; T→site ≈70 m vs CT→site ≈32 m.
- Soldier unrigged (no held-weapon bone), team-tint swatch not found, 1.92 m tall (scale ~0.94). View-model/camera alignment and missing draw anims: P4.
- Loads and plays in headless Chromium (software GL); never on a real device. Mouse capture untested (it freezes that browser even on a blank page). Guns clip walls. Model licenses unrecorded (CREDITS.md).
## Log   (newest first)
- Full history: docs/LOG.md
- P15: browser bug-bash, touch/gamepad Buy/Scores/Ping fixed, hints, changelog, credits, deploy notes.
