# Editor RPC module routing

Use `unity_editor_rpc_methods` with the narrowest relevant `module`, then call the returned method
through `unity_editor_rpc_call`. The filter uses the live method's `module` field and falls back to
`category` for older Unity-side packages.

| Module filter | Use for |
| --- | --- |
| `system` or `core` | Editor state, Play Mode, menu execution, and method discovery |
| `assets` | AssetDatabase search, reimport, serialized assets, and shared asset operations |
| `prefab` or `prefabs` | Creating and editing Prefab assets and saving objects as Prefabs |
| `scene` | Scenes, hierarchy, scene objects, and Prefab instances in loaded scenes |
| `ui` or `ugui` | UGUI, RectTransforms, widgets, events, bindings, and layout analysis |
| `materials` | Material inspection and assignment |
| `terrain` | Terrain generation, repair, layers, and deterministic scattering |
| `animator` or `animation` | AnimatorController inspection and graph edits |
| `console` | Unity Console reads and clearing |
| `advanced` or `diagnostics` | Type discovery, validation, rendering diagnostics, and batches |

Trust the live `module` value when it is present. Query without a filter if a method does not appear
where expected.
