# Changelog

## 未发布

- 增加 performance/profiler/profiling 模块路由和性能会话写操作保护，复用现有动态 RPC 工具。
- Codex 与 Claude skill 接入性能分析、上下文内交付、容量/可用性解释及只扩展不运行的工作流。

- 明确保留玩家当前场景和地形修改，按现状局部增量编辑；装饰植被默认使用 Terrain 笔刷，并说明可采集树木的功能 Prefab 例外。
- 补充 Terrain Details 刷植 RPC 的发现入口和参考场景配置复用规则。

- 接入数据驱动场景制作工作流，说明原始地形分页、联合碰撞表面采样、局部保护编辑和确定性布置的发现与调用方式。
- 补齐 smooth_、reserve_、scatter_ 地形写入方法的 allowWrite 检查，并扩展已有回归检查。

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
