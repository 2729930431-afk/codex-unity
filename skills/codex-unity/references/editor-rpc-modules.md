# EditorRpc Module Routing

Use `codex_unity_rpc_methods` with the narrowest relevant `module` value, then call the returned method through `codex_unity_rpc_call`. The filter consumes each live method's additive `module` field and falls back to `category` for older EditorRpc packages; CodexUnity does not duplicate Unity-side schemas.

| Module filter | Use for |
| --- | --- |
| `system` or `core` | Editor state, Play Mode, menu execution, and method discovery |
| `assets` | AssetDatabase search, reimport, serialized assets, and operations shared by Prefabs and other asset types |
| `prefab` or `prefabs` | Creating Prefab assets, editing Prefab hierarchy/components, and saving scene objects as Prefabs |
| `scene` | Opening/saving scenes, hierarchy inspection, scene objects, and instantiating Prefabs into loaded scenes |
| `ui` or `ugui` | UGUI roots, controller bindings, RectTransforms, widgets, events, batches, and Prefab layout analysis |
| `materials` | Material assignment |
| `terrain` | Terrain generation, repair, TerrainLayer analysis, and deterministic scattering |
| `animator` or `animation` | AnimatorController inspection and graph edits |
| `console` | Unity Console reads and clearing |
| `advanced` or `diagnostics` | Type/menu discovery, workspace validation, rendering diagnostics, and cross-module batches |

Routing distinctions:

- `instantiate_prefab` has `module: scene` because it creates a loaded scene instance.
- `create_empty_prefab`, `ensure_prefab_child`, `remove_asset_object_component`, and `save_scene_object_as_prefab` have `module: prefab` because they create or alter Prefab assets. Their legacy `category` remains `assets` for compatibility.
- `inspect_asset_object`, `set_asset_object_property`, and `invoke_asset_object_method` remain under `assets` because they also support non-Prefab serialized assets.
- If a method does not appear in an expected module, query without a filter and trust its live `module`; only fall back to `category` when `module` is absent.
