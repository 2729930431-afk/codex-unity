---
name: claude-code-unity
description: Control, inspect, edit, and validate a Unity project through the agent-neutral Unity Editor RPC bridge. Use for Unity scenes, Prefabs, assets, console, Play Mode, Terrain, Animator, UI, performance profiling, and Editor automation from Codex or Claude Code.
---

# ClaudeCode Unity

Use the `unity_editor_*` MCP tools to operate Unity through the reusable Editor RPC package. The
MCP server is client-neutral and works in Codex and Claude Code. The Unity-side package currently
keeps the legacy package ID `com.codex.editor-rpc` for project compatibility; treat that ID as an
implementation detail, not the protocol name.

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
`assign_`, `start_`, `stop_`, `release_`, and `restore_` require `allowWrite:true`. Treat it as consent for that specific call only.

`unity_editor_generate_terrain`, `unity_editor_validate_after_changes`, and
`unity_editor_install_rpc` also require `allowWrite:true`.

## Performance analysis

For FPS, CPU/GPU/GC, frame pacing, startup or controlled A/B analysis, read the performance workflow in [references/editor-rpc-modules.md](references/editor-rpc-modules.md) and discover the live `performance` module. Results stay in conversation by default; sampling and gameplay require their own authorized scope.

## Validation

- After C# changes, run `unity_editor_validate_after_changes` with `allowWrite:true`.
- After scene, Prefab, asset, or serialized-state changes, validate when the result must be confirmed.
- A result containing `validationSkipped:true` is not a successful Unity compile. Report the failed
  connection and use static checks only as a fallback.
- Let the bridge's `autoAcceptSceneReload` wait pump handle Unity reload dialogs. Do not use mouse or
  keyboard automation for those dialogs.
- Avoid directly editing an open `.unity` scene file. Prefer Editor RPC methods.
- If a domain reload temporarily stops the server, wait 8–15 seconds and retry once or twice.

## Terrain

For semantic terrain, interpret the user's description or image in the agent, then call
`unity_editor_generate_terrain` with a concise `description` or structured `recipe`. Recipe objects
use camelCase keys; the bridge converts them to the RPC wire format.

## Model assets

Use an available dedicated 3D/modeling integration for `.blend`, `.fbx`, mesh, rig, collider, or
batch model work, then return to Unity Editor Bridge for reimport, Prefab wiring, scene changes, and
validation. Do not create disposable Unity editor scripts when a reusable RPC method already exists.

## Temporary editor scripts

Before adding an `Assets/Editor/*.cs` helper, inspect `unity_editor_rpc_methods`. If a recurring
capability is missing, prefer adding it to the reusable Editor RPC package. Any unavoidable temporary
helper and its `.meta` file must be removed before finishing, followed by asset refresh and validation.

## Known traps

- `invoke_editor_static_method.arguments` expects typed objects such as
  `{"type":"string","value":"x"}`.
- `inspect_asset_object` needs `include_properties:true` to list serialized properties.
- `read_console` uses `count`, not `limit`.
- Use `find_game_objects` before `list_hierarchy` when locating a specific object.
- Prefer structured MCP arguments for non-ASCII paths and values containing `&`.
