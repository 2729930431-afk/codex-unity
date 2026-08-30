---
name: codex-unity
description: Use when Codex needs to control, inspect, validate, install, or troubleshoot a Unity project through the com.codex.editor-rpc protocol layer; triggers include Unity EditorRpc, CodexUnity, Unity scene/prefab/asset/console/Play Mode automation, Unity MCP calls, or adding com.codex.editor-rpc to a Unity project.
---

# Codex Unity

Use this skill to operate Unity through the reusable `com.codex.editor-rpc` package. The Unity side is a separate UPM package; this plugin only provides Codex-side MCP tools, workflow rules, and diagnostics.

## First Steps

1. Run `codex_unity_doctor` with `projectRoot` when a Unity project is known. The doctor checks both `codex-unity` and `com.codex.editor-rpc` update status before normal use.
2. If the project lacks `com.codex.editor-rpc`, call `codex_unity_install_editor_rpc` only when the user intends to edit `Packages/manifest.json` and pass `allowWrite:true`.
3. Ask the user to open Unity and enable `AI Tools > Editor RPC` when `codex_unity_doctor` cannot connect.
4. Run `codex_unity_rpc_methods` before guessing method names. Pass `module` when the task clearly belongs to UI, Prefab, Scene, Assets, Terrain, Animator, or another module.

Read [references/editor-rpc-modules.md](references/editor-rpc-modules.md) when selecting a module or deciding whether a Prefab operation belongs to Prefab assets or loaded scenes.

## Update Gate

- Normal MCP tools run a pre-use update gate for both local repos: `codex-unity` and `com.codex.editor-rpc`.
- If either repo is behind its GitHub remote, the call is blocked with update status details. Update the repo first, or pass `skipUpdateCheck:true` only when the user explicitly wants to continue with a known old version.
- Use `codex_unity_update_status` to inspect the two plugin repos directly. Pass `projectRoot` so the checker can also find embedded or file-based `com.codex.editor-rpc` packages.
- If local repo paths are non-standard, pass `codexUnityRepoPath` and `editorRpcRepoPath`, or set `CODEX_UNITY_PLUGIN_REPO` and `CODEX_UNITY_EDITOR_RPC_REPO`.

## RPC Calls

Use `codex_unity_rpc_call` for all EditorRpc methods:

```json
{
  "method": "find_assets",
  "arguments": {
    "filter": "t:Scene",
    "limit": 20
  }
}
```

Use snake_case argument names exactly as returned by `codex_unity_rpc_methods`. Do not invent PowerShell-style named parameters such as `-filter` or camelCase names such as `assetPath`.

Module filters only narrow the returned live schema. They do not add wrapper tools or change RPC method names, parameters, write guards, or payloads.

## Semantic Terrain

When the user asks to generate terrain from natural language, a concept image, or a contour-style image, interpret the visual/text input in Codex first, then call `codex_unity_generate_terrain` with either a concise `description` or a structured `recipe` object. Do not ask Unity RPC to read the image itself.

Use recipe objects with camelCase keys; the tool converts them to the Unity RPC `recipe_json` shape. The minimum useful recipe includes `baseHeight`, optional `noise`, and `features`. Supported feature types are `hill`, `ridge`, `valley`, `plateau`, `basin`, `terrace`, and `flatten`, with normalized `x` and `z` coordinates from 0 to 1.

Example:

```json
{
  "description": "mountain ridge with a shallow valley",
  "terrainName": "Generated_Ridge",
  "heightmapResolution": 257,
  "recipe": {
    "baseHeight": 0.12,
    "noise": { "amplitude": 0.04, "frequency": 4, "octaves": 3 },
    "features": [
      { "type": "ridge", "x": 0.48, "z": 0.5, "width": 0.12, "length": 0.9, "height": 0.28, "angle": 25 },
      { "type": "valley", "x": 0.68, "z": 0.55, "width": 0.14, "length": 0.65, "height": 0.12, "angle": -20 }
    ]
  },
  "allowWrite": true
}
```

## Model Asset Workflow

When a Unity task involves model creation or edits, including `.blend`, `.fbx`, meshes, rigs, model import/export, Blender scene adjustments, mesh simplification, collider/proxy mesh generation from model geometry, or batch model processing, hand the model work to BlenderCodex before changing Unity-side prefabs or scenes.

- Prefer the installed BlenderCodex plugin (`blendercodex` skills and `blendercodex_*` MCP tools) for model inspection, generation, conversion, and live Blender edits.
- If BlenderCodex is not available in the current Codex session or local plugin list, download it from <https://github.com/2729930431-afk/BlenderCodex.git>, install it using that repository's marketplace instructions, then start a new Codex thread so its skills/tools are loaded.
- Keep Unity-specific wiring in this plugin: after BlenderCodex produces or edits model assets, use Unity RPC to reimport assets, inspect prefabs/serialized fields, update scene or prefab references, and validate compile/import state.
- Do not hand-edit binary model assets or create ad hoc Blender automation inside a Unity project when BlenderCodex can own the model step.

## Write Boundary

Read methods may run directly. Mutating method prefixes such as `set_`, `create_`, `delete_`, `save_`, `refresh_`, `reimport_`, `open_`, `execute_`, `invoke_`, `batch_`, `enter_`, `exit_`, and `assign_` require `allowWrite:true`.

The high-level `codex_unity_generate_terrain` tool also requires `allowWrite:true`.

Treat `allowWrite:true` as task-local consent for the specific call, not as permanent permission.

## Validation Pattern

- After C# script changes, always run EditorRpc validation before finishing. If the task changed no scripts, RPC refresh can be skipped unless Unity-side state, assets, scenes, prefabs, or serialized data must be verified.
- Prefer `codex_unity_validate_after_changes` with `allowWrite:true` after C# or asset changes. It clears the Console by default, runs `refresh_assets`, waits for Unity domain reload, polls `get_editor_state`, then calls `validate_workspace`.
- If EditorRpc cannot be reached, `codex_unity_validate_after_changes` may return `validationSkipped:true` with `ok:true` by default. Treat this as a skipped RPC validation, not a clean Unity compile; state the failed RPC connection and use static checks as the fallback. Pass `skipRpcValidationOnConnectionFailure:false` only when strict RPC validation is required.
- During validation and RPC calls, rely on the plugin's `autoAcceptSceneReload` background handler to accept Unity scene reload dialogs when they appear, then continue waiting for EditorRpc instead of treating the modal reload prompt as a hard failure.
- Do not use Computer Use, screenshots, foreground mouse clicks, or keyboard input to dismiss Unity scene reload dialogs. If a reload dialog blocks RPC, retry the Codex Unity tool with `autoAcceptSceneReload:true` or use a Codex Unity validation call that includes the same wait pump.
- Avoid directly patching a `.unity` scene file that is currently open in the Editor. Prefer EditorRpc, serialized asset edits, or project editor tools that save assets without rewriting the open scene. If a scene YAML edit is unavoidable, expect a reload dialog and handle it through `autoAcceptSceneReload`, not window automation.
- When using raw RPC calls instead, run `refresh_assets`, wait for Unity domain reload, then call `get_editor_state`.
- If refresh or domain reload temporarily stops the RPC server, wait 8 to 15 seconds and retry once or twice.
- Use `read_console` and `validate_workspace` when available to check compile and import errors.
- If Unity is unreachable, state which MCP call failed and use static checks only as a fallback.

## Script Editing Bias

- When modifying C# scripts, prefer changes that reduce or simplify the net code where practical: remove obsolete branches, reuse existing helpers, and avoid adding new code when a smaller change preserves the same behavior.
- Treat this as a directional bias, not a hard line-count rule. Correct behavior, maintainability, tests, and Unity validation still take priority.

## Temporary Editor Scripts

Principle: do not add one-off editor scripts to Unity projects. Prefer existing EditorRpc methods and `codex_unity_rpc_call` for inspection, mutation, validation, scene/prefab edits, asset repair, and orchestration.

Before considering a script, run `codex_unity_rpc_methods` and check whether the task can be expressed through existing RPC calls. If a capability is genuinely missing and likely to recur, add or request a reusable method in `com.codex.editor-rpc` instead of leaving a project-local helper.

Create a temporary `Assets/Editor/*.cs` script only as a last resort for a narrow capability gap. If you do, it must be task-scoped, named as temporary, and removed together with its `.meta` file before finishing. After deletion, refresh assets and validate the workspace so the project is not left with one-off builders, binders, repair tools, migration helpers, or test runners unless the user explicitly asked to keep a reusable project tool.

## Known Calling Traps

- `invoke_editor_static_method.arguments` expects objects like `{"type":"string","value":"x"}`, not bare values.
- `inspect_asset_object` needs `include_properties:true` to list serialized properties.
- `read_console` uses `count`, not `limit`.
- `list_hierarchy` filters by scene and depth; use `find_game_objects` first when locating a specific object.
- Avoid shell or file round-trips for JSON containing non-ASCII paths or `&`; pass structured objects through MCP when possible.
- `codex_unity_validate_after_changes` is the preferred post-edit compile gate; if it returns `ok:false`, inspect its `validation.consoleEntries` before claiming the Unity compile is clean. If it returns `validationSkipped:true`, do not claim Unity compile/console validation passed.
