# Sound guide
Put files in `assets/audio/` with the exact name plus `.mp3` (plays everywhere) or `.ogg` (may fail on iPhone). No code changes; a missing file keeps its built-in placeholder.

- 44.1 kHz. Effects mono (needed for direction), ambience and music may be stereo.
- Peaks at -3 dBFS. Loudness: effects about -16 LUFS, footsteps -24, ambience -28, music -22.
- No silence at the start. Loops (`amb_`, `music_`) repeat the whole file, so make the ends join cleanly. MP3 adds a small gap, so use OGG if you can hear it.
- Only use sounds you made or are licensed to publish; note source and license for each file in `assets/audio/CREDITS.md`.

| File | Length (s) | Sound |
|---|---|---|
| shot_pistol | 0.18 | pistol shot |
| shot_smg | 0.12 | SMG shot (one bullet) |
| shot_rifle | 0.2 | rifle shot (one bullet) |
| shot_shotgun | 0.35 | shotgun blast |
| shot_sniper | 0.6 | sniper shot with tail |
| knife_swing | 0.14 | knife swish |
| reload | 0.25 | magazine out and in |
| switch | 0.1 | weapon draw |
| step_concrete | 0.08 | footstep, concrete |
| step_wood | 0.09 | footstep, wood |
| step_metal | 0.12 | footstep, metal |
| step_sand | 0.1 | footstep, sand |
| step_grass | 0.1 | footstep, grass |
| step_tile | 0.07 | footstep, tile |
| land | 0.15 | landing thud (range and map view) |
| hit_marker | 0.06 | your shot hit |
| hurt | 0.2 | you were hit |
| kill | 0.15 | you got a kill |
| bomb_beep | 0.07 | single beep (the game speeds it up) |
| bomb_planted | 0.5 | planted alert |
| bomb_defused | 0.6 | defused chime |
| bomb_explode | 2 | large explosion |
| grenade_frag | 1 | frag explosion |
| grenade_flash | 0.5 | flashbang pop |
| grenade_smoke | 1.2 | smoke hiss |
| round_start | 0.5 | round start cue |
| round_win | 0.9 | round won jingle |
| round_lose | 0.9 | round lost jingle |
| radio | 0.12 | radio click |
| ui_click | 0.04 | button click |
| amb_outdoor | 4 | outdoor ambience, seamless loop |
| music_menu | 8 | menu music, seamless loop |
