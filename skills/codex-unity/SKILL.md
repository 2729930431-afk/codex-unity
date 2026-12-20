---
name: codex-unity
description: Control, inspect, edit, and validate a Unity project from Codex through the shared Unity Editor RPC bridge. Use for Unity scenes, Prefabs, assets, console, Play Mode, Terrain, Animator, UI, and Editor automation.
---

# Codex Unity

Use the canonical `unity_editor_*` MCP tools to operate Unity through the shared Editor RPC package.
The Codex runtime also exposes `codex_unity_*` compatibility aliases, but prefer the canonical names
for new workflows. The Unity-side package currently keeps the legacy package ID
`com.codex.editor-rpc` for project compatibility.

## Start and discover

1. Run `unity_editor_doctor` with `projectRoot` when the Unity project is known.
2. If the project lacks the Editor RPC package, use `unity_editor_install_rpc` only when the task
   includes editing `Packages/manifest.json`, and pass `allowWrite:true`.
3. If Unity cannot be reached, ask the user to open the project and enable `AI Tools > Editor RPC`.
4. Run `unity_editor_rpc_methods` before guessing method names. Use the narrowest relevant `module`.
5. Read [references/editor-rpc-modules.md](references/editor-rpc-modules.md) for module routing.

## RPC calls

Call live methods through `unity_editor_rpc_call`. Use the snake_case argument names returned by
`unity_editor_rpc_methods`; do not invent camelCase or shell-style parameters.

```json
{
  "method": "find_assets",
  "arguments": {
    "filter": "t:Scene",
    "limit": 20
  }
}
```

## Write boundary

Read operations may run directly. Mutating method prefixes such as `set_`, `create_`, `delete_`,
`save_`, `refresh_`, `reimport_`, `open_`, `execute_`, `invoke_`, `batch_`, `enter_`, `exit_`, and
`assign_` require `allowWrite:true`. Treat it as consent for that specific call only.

`unity_editor_generate_terrain`, `unity_editor_validate_after_changes`, and
`unity_editor_install_rpc` also require `allowWrite:true`.

## Validation

- For ordinary changes, finish with asset refresh, compilation, and Console validation through RPC.
- Run Play Mode, start or operate a match, or perform other runtime tests only when the user explicitly requests runtime testing. A request to fix a bug, inspect existing logs, or verify compilation does not authorize starting a runtime test.
- After C# changes, run `unity_editor_validate_after_changes` with `allowWrite:true`.
- After scene, Prefab, asset, or serialized-state changes, validate when the result must be confirmed.
- A result containing `validationSkipped:true` is not a successful Unity compile. Report the failed
  connection and use static checks only as a fallback.
- Let the bridge's `autoAcceptSceneReload` wait pump handle Unity reload dialogs. Do not use mouse or
  keyboard automation for those dialogs.
- Avoid directly editing an open `.unity` scene file. Prefer Editor RPC methods.
- If a domain reload temporarily stops the server, wait 8–15 seconds and retry once or twice.

## Preserve current user edits

Before editing an existing scene, inspect its live RPC state, dirty status, transforms and TerrainData. Treat the current scene (including unsaved user edits) as the baseline. Apply a targeted delta; do not regenerate from a previous recipe, restore an earlier snapshot, replace a generated root wholesale, or reset player-adjusted heights, paint, transforms or component overrides. A generated name does not imply permission to overwrite its contents. Re-read before dependent writes when the user may be editing concurrently. After approved terrain changes, reproject affected vegetation onto the current surface and preserve unrelated regions.

## Vegetation authoring

Default to Unity Terrain brushes for decorative vegetation: grasses/flowers use Terrain Details, decorative trees use Terrain Trees. Inspect reference scenes' actual prototypes, render modes, mesh axes, sizes and density data. A prefab scatter is not a Terrain brush and must not be reported as brushed vegetation. Keep functional harvestable/interactive trees as prefabs when their gameplay components require GameObjects; explain that exception. Model-only surfaces may need explicitly scoped prefab placement.

Use current terrain texture weights to exclude sand roads and shorelines, plus masks for buildings, docks and reserved gameplay areas. Re-sample the current terrain after user sculpting. Match reference prototype orientation rather than applying random Euler tilts to flat grass meshes. Discover `set_terrain_details` when available; preview and use reference prototypes without replacing existing user detail layers. If the installed RPC lacks the needed brush capability, explain the gap and obtain explicit approval before extending RPC; do not silently substitute thousands of objects.

## Terrain finishing and surface grounding

Automatically finish Codex-authored terrain height changes, including generation, sculpting, flattening, resizing and `height_patch`, with **local smoothing before vegetation or prop placement**. Use the existing `set_terrain_region` `smooth` operation with an explicit affected-area mask and a narrow transition; preview first, then apply gentle strength/passes appropriate to the current surface. Preserve intended cliffs, building foundations, ramps and unrelated terrain through protected masks. This finishing pass is part of the authorized terrain edit and does not need separate confirmation. Honor explicit requests to keep hard edges or skip smoothing. Painting or placing vegetation alone does not authorize height smoothing; treat terrain the user has already smoothed as the current baseline.

Follow this order: **height edit → local smoothing → re-sample the final surface → ground affected vegetation and scenery → verify and save**. Do not finish by snapping objects to pre-smoothing heights or by leaving a resized island's vegetation, rocks or props at their old coordinates.

- Terrain Details follow the Terrain surface automatically. Check grass/flower prototype axes, base offsets and render modes; retain the established upright orientation. When brush eligibility or coverage changes, update only the affected area using current texture weights, water level, slopes and building/path exclusions. Preserve existing prototypes, resolution and densities outside that area. Check affected Terrain Trees against the final surface through supported existing tools.
- For vegetation or scenery implemented as GameObjects, query the actual supporting Terrain/model surface, excluding water, vegetation and unrelated buildings. Ground using the rendered/collision base and footprint rather than assuming every pivot is at the bottom. Check trees, rocks, chests and other affected props after smoothing; preserve their intended scale, orientation, prefab links, gameplay IDs and counts unless the user requested changes. Keep authored horizontal positions where still valid; relocate only where the terrain edit requires it.
- Verify representative interior, shoreline, slope and building-adjacent locations for floating, buried or submerged decoration and blocked entrances. Keep all finishing changes within the edited region, then run the normal RPC validation. If an existing tool cannot complete a required step, report the precise gap instead of claiming success or adding an unapproved RPC/helper script.

## Terrain and model assets

When shaping an existing scene or reusing its visual setup, discover the `terrain` module first.
Use `read_terrain_data` for paged original heights/layers/holes/details and `query_surface_region`
for combined Terrain and model collision surfaces. TerrainData alone may describe only the seabed.
Choose the actual water level and surface roots; explicitly exclude water and unrelated objects.
Missing hits are unknown, and collision proxies are not necessarily the render geometry.

Use `set_terrain_region` for protected local edits and `create_surface_scatter` for weighted,
seeded prefab placement. Both default to preview; use `dry_run:false` only for the intended apply.
These calls still require outer `allowWrite:true`. For coordinate contracts, masks, recipes,
budgets and Undo behavior, read `Documentation~/terrain-authoring.md` in the installed
`com.codex.editor-rpc` package (normally `Packages/com.codex.editor-rpc`). Trust live discovery
when an older project package does not expose these methods.

For creating a new semantic terrain, interpret the user's description or image in Codex, then call
`unity_editor_generate_terrain` with a concise `description` or structured `recipe`.

Use an available dedicated 3D/modeling integration for `.blend`, `.fbx`, mesh, rig, collider, or
batch model work, then return to Codex Unity for reimport, Prefab wiring, scene changes, and
validation.

## Temporary editor scripts

Inspect existing RPC methods first and respect project restrictions on temporary Editor scripts. Obtain explicit user approval before adding or extending RPC capabilities; a missing capability does not grant permission to create a helper or expand the bridge.

## Known traps

- `invoke_editor_static_method.arguments` expects typed objects such as
  `{"type":"string","value":"x"}`.
- `inspect_asset_object` needs `include_properties:true` to list serialized properties.
- `read_console` uses `count`, not `limit`.
- Use `find_game_objects` before `list_hierarchy` when locating a specific object.
- Prefer structured MCP arguments for non-ASCII paths and values containing `&`.
