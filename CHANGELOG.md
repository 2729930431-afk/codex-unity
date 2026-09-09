# Changelog

## 0.3.0

- Split Codex and Claude Code skills into platform-specific directories so each client sees only its own branded skill.
- Restored the Codex-facing display name, prompts, and skill to `Codex Unity` / `codex-unity`.
- Added a Claude Code plugin manifest and persistent local-install support.
- Renamed the Claude Code plugin and skill to `claude-code-unity` per the author's naming convention.
- Renamed the public plugin/server/tool surface to Unity Editor Bridge and `unity_editor_*`.
- Kept optional `codex_unity_*` aliases for existing Codex workflows.
- Added agent-neutral repo-path and environment-variable names with legacy fallbacks.
- Preserved the Unity package ID `com.codex.editor-rpc` to avoid breaking existing projects.

## 0.2.0

- Added optional functional-module filtering to live EditorRpc method discovery.
- Documented UI, Prefab, Scene, Assets, Terrain, Animator, Console, Advanced, and System routing without duplicating Unity-side schemas.
- Added module alias and filtering tests while preserving the existing seven MCP tools and write guards.
- Reduced plugin default prompts to the supported three entries and refreshed the local plugin cache version.

## 0.1.0

- Added Codex-side EditorRpc discovery, guarded calls, update checks, semantic Terrain generation, package installation, and post-change Unity validation.
