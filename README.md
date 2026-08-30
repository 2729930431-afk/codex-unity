# Codex Unity

Codex Unity is the Codex-side companion for the Unity package
[`com.codex.editor-rpc`](https://github.com/2729930431-afk/com.codex.editor-rpc).

It provides:

- A Codex plugin manifest and skill.
- An MCP stdio server.
- Dynamic Unity EditorRpc method discovery through `list_methods`, with optional module filtering.
- A guarded generic RPC call tool for all current and future EditorRpc methods.
- A high-level semantic terrain generation tool backed by the Unity-side `create_terrain` RPC.
- A post-change validation tool that refreshes Unity, waits for domain reload, and checks compile/console state.
- A pre-use update gate for the Codex plugin and Unity EditorRpc package repositories.
- A Unity `Packages/manifest.json` helper for installing the EditorRpc UPM package.

The Unity-side protocol layer remains a separate package. This repository does not vendor or replace it.

## MCP Tools

- `codex_unity_doctor`
- `codex_unity_update_status`
- `codex_unity_rpc_methods`
- `codex_unity_rpc_call`
- `codex_unity_generate_terrain`
- `codex_unity_validate_after_changes`
- `codex_unity_install_editor_rpc`

`codex_unity_rpc_methods` accepts an optional `module` value such as `ui`, `prefab`, `scene`,
`assets`, `terrain`, or `animator`. It filters the live Unity schema rather than duplicating RPC
definitions inside this plugin, so newly added EditorRpc methods remain available automatically.
The module map is documented in
[`skills/codex-unity/references/editor-rpc-modules.md`](skills/codex-unity/references/editor-rpc-modules.md).

Mutating RPC method prefixes are blocked unless the caller passes `allowWrite:true`.
`codex_unity_generate_terrain` also requires `allowWrite:true` because it creates TerrainData
assets and scene objects. It accepts a semantic `description`, a structured `recipe` object, or
`recipeJson`, then calls the Unity-side `create_terrain` method.
The post-change validator also requires `allowWrite:true` because it refreshes assets and clears
the Unity console by default.
If EditorRpc cannot be reached, the validator returns a non-error skipped result by default
(`validationSkipped:true`) instead of blocking the task. Pass
`skipRpcValidationOnConnectionFailure:false` when strict RPC validation is required.
Codex Unity tools accept Unity scene reload dialogs through the background `autoAcceptSceneReload`
wait pump by default on Windows. Agents should rely on that path instead of using mouse, keyboard,
or screenshot automation to dismiss Unity reload prompts.
For model asset work (`.blend`, `.fbx`, meshes, rigs, Blender scene edits, or batch model
processing), Codex Unity should hand the model step to the BlenderCodex plugin first. If the
BlenderCodex plugin is not installed, download it from
<https://github.com/2729930431-afk/BlenderCodex.git>, install it through that repository's
marketplace instructions, then use Codex Unity for Unity-side reimport, prefab wiring, and
validation.
Normal tools check whether `codex-unity` and `com.codex.editor-rpc` are behind their GitHub remotes
before running. Pass explicit repo paths when using non-standard local checkouts.

## Development

```powershell
node scripts/check-line-counts.js
node --test tests/*.test.js
```

All scripts are expected to stay under 800 lines.
