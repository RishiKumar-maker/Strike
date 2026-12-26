# Map guide (`assets/models/map.glb`)
1 unit = 1 m, Y up. Name objects exactly like this:
- `collision_*` invisible simple meshes (none = visible meshes are used, slow)
- `spawn_t_01..05`, `spawn_ct_01..05`, `spawn_dm_01..16`: empties. **A spawn faces −Z in the exported GLB, turned by its Y rotation** (Blender: +Y forward).
- `zone_site_a`, `zone_site_b`, `zone_buy_t`, `zone_buy_ct`, `bounds`, `kill_*`: boxes (hidden by the game)
- `wp_*`: optional bot waypoints
Draco and meshopt compression work; KTX2 textures do not yet.
Check it: open the game with `?map=main` (orange = T, blue = CT, green = DM arrows). If the file is missing or lacks team spawns, the blockout loads instead.

## Before shipping a map
- Both `zone_site_a` / `zone_site_b` reachable on foot, or bots cannot plant; spawns not overlapping walls.
- Test with `?map=main`, `?dm=Normal&map=main` and `?defuse=Normal&map=main`. Add `&dev=1` to see the bot nav points.
- Size limits and compression: `tools/OPTIMIZE.md`.
