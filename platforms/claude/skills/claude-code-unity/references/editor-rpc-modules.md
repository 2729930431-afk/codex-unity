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
| `performance` or `profiler` / `profiling` | Bounded captures, CPU/GPU/GC hotspots, frame pacing, startup and controlled comparisons |
| `console` | Unity Console reads and clearing |
| `advanced` or `diagnostics` | Type discovery, validation, rendering diagnostics, and batches |

Trust the live `module` value when it is present. Query without a filter if a method does not appear
where expected.

## Performance analysis

For FPS, frame spikes, CPU/GPU/GC or load-time investigations, discover `performance` (aliases `profiler`, `profiling`) and call `get_performance_capabilities` first. Trust the live schema; older packages may lack this module. Do not create project helper scripts to compensate.

- Separate implementing tools from executing them. If the user asks only for extension/no running, modify independent plugin/package sources and perform static review only; defer installation into the open Unity project, refresh, compilation, tests and sampling. A Codex restart reloads the MCP/skill but does not install the Unity-side package.
- Inspect Editor state/Console first. Gameplay and capture are separate: never enter Play Mode, create rooms/Bots, change scenes or move the camera without corresponding user authorization. A performance investigation permits capture of an existing workload, not automatic gameplay setup.
- `start_performance_capture`, `stop_performance_capture`, `release_performance_capture`, `set_performance_test_settings` and `restore_performance_test_settings` require `allowWrite:true`. Capture changes temporary Profiler settings, never project gameplay. Deep Profile and existing recording/binary logging are rejected rather than silently interrupted.
- Record build/Editor target, scene, view, resolution, quality, vSync/frame cap, workload/Bot count and warmup. Pass a concise `workload` description; attached Player conditions/memory cannot be inferred from the Editor. Keep conditions fixed for comparisons.
- Start a bounded capture, retain its explicit `capture_id`, poll compact status on a reasonable interval, then read frame pacing and top CPU/allocation/GPU rows. Capture defaults to 30 seconds with startup frames retained separately. CPU hotspots rank self time; parent totals overlap. Wait/sync/sleep markers are evidence of waiting, not proof of GPU saturation.
- Request call trees only for representative frames and page their nodes. Raw details may be evicted to respect capacity while aggregate hotspots and frame intervals remain. `FRAME_DETAIL_EVICTED` is explicit; do not claim a representative call tree was inspected if only its aggregate remains.
- GPU availability and pass coverage are separate. Unavailable is not zero cost. Rendering inventory is current local scene evidence, not measured per-object GPU timing. Allocation attribution uses the nearest instrumented parent; this is not a complete managed call stack. Marker category/startup phase labels are heuristic.
- `get_memory_pressure` returns capture boundary local process/system data and sampled allocations/GC pauses; `include_resources:true` enumerates loaded local textures/meshes/render textures only after sampling. Worker memory is best effort and has an availability flag. Do not claim it represents a remote Player or every native allocation.
- If A/B changes are authorized, change one factor using a short temporary settings lease, keep `lease_id`, capture, restore explicitly in cleanup, then compare finished captures. Expiry/reload restores automatically; expiry during a capture marks it incomplete. Remote Player settings need a separately authorized target-side mechanism. A single pair shows an observed delta, not statistical significance or guaranteed stable 120 FPS.
- On cancellation/error, stop the owned capture and restore the owned lease; never cancel another agent's session. Captures have explicit IDs, one active owner, two retained slots and expiry. Release retained data after analysis. Reload discards captures. Incomplete/limited/dropped frames must be disclosed.
- Default results go directly into conversation as compact structured evidence. Do not automatically export JSON, reports, screenshots, native Profiler files or project memory. For an explicitly requested native export, use an existing supported Profiler export entry point and disclose its scope/history; no exporter is run by this workflow.
- Handoff format: **conditions → measured evidence → changes → validation scope → next step**. Distinguish implementation/static review, compilation/Console checks and runtime measurements. Never describe an unexecuted extension as a measured optimization.
