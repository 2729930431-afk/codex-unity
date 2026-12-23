# ClaudeCode Unity

ClaudeCode Unity is a Claude Code plugin for controlling Unity Editor. Its shared Unity Editor
Bridge core also works in Codex. It talks to the Unity-side RPC implementation over local TCP and keeps mutations
behind explicit `allowWrite:true` guards.

Platform-facing skills are separated so Codex loads only `skills/codex-unity`, while the canonical
Claude Code skill lives at `platforms/claude/skills/claude-code-unity`. They share the same MCP
server implementation.

The Unity package currently retains the legacy package identifier
[`com.codex.editor-rpc`](https://github.com/2729930431-afk/com.codex.editor-rpc) so existing projects
do not break. Public plugin, server, skill, and tool names are agent-neutral.

## Canonical MCP tools

- `unity_editor_doctor`
- `unity_editor_update_status`
- `unity_editor_rpc_methods`
- `unity_editor_rpc_call`
- `unity_editor_generate_terrain`
- `unity_editor_validate_after_changes`
- `unity_editor_install_rpc`

Codex loads the former `codex_unity_*` names as compatibility aliases. Claude Code exposes only the
canonical names to keep its tool surface clean.

## Claude Code

The plugin includes `.claude-plugin/plugin.json`. During development, load it with:

```powershell
claude --plugin-dir C:\Users\XT194\plugins\codex-unity
```

For a persistent local install, link or copy the repository into
`%USERPROFILE%\.claude\skills\claude-code-unity`. Start a new Claude Code session after installing.

## Codex

The existing Codex identity `codex-unity` remains for marketplace compatibility. Its MCP config
enables both canonical and legacy MCP tool names, and its UI remains named **Codex Unity**.

## Antigravity

The repository includes native Antigravity plugin entry files (`plugin.json` and `mcp_config.json`)
at the plugin root and exposes the shared `skills/codex-unity` skill plus the canonical
`unity_editor_*` MCP tools.

To install locally in Antigravity, clone (or copy) the repository as a real directory under
`~/.gemini/config/plugins/codex-unity` (`%USERPROFILE%\.gemini\config\plugins\codex-unity` on
Windows; note that Antigravity's plugin scanner skips Windows directory junctions):

```powershell
git clone https://github.com/2729930431-afk/codex-unity.git "$env:USERPROFILE\.gemini\config\plugins\codex-unity"
```

## Workflow

1. Open the Unity project and enable `AI Tools > Editor RPC`.
2. Run `unity_editor_doctor` with the project root.
3. Discover methods with `unity_editor_rpc_methods`, optionally filtering by module.
4. Call methods through `unity_editor_rpc_call`; pass `allowWrite:true` for mutations.
5. Run `unity_editor_validate_after_changes` after C# or asset changes.

## Development

The updated Unity-side package adds data-driven terrain authoring under the `terrain` module:
`read_terrain_data`, `query_surface_region`, `set_terrain_region`, `set_terrain_details`, and `create_surface_scatter`.
They use dynamic method discovery; no additional MCP tool is required. The write methods default
to preview and require `allowWrite:true`. See the installed package's
`Documentation~/terrain-authoring.md` for coordinate contracts, masks, limits and recipes.

```powershell
node scripts/check-line-counts.js
node --test tests/*.test.js
claude plugin validate . --strict
```

All scripts are expected to stay under 800 lines.

## Performance profiling (unreleased)

Discover the `performance` module through the existing dynamic RPC tools; no agent-specific profiling transport is required. The matching Unity package source implements bounded in-memory capture, CPU call trees/hotspots, GPU availability/pass timing, memory/GC, frame pacing, startup candidates and controlled comparisons. Start/stop/release/restore operations require `allowWrite:true` through MCP. See the platform skill's module reference for the workflow.

Extension-only work does not install or execute the Unity package. Restarting Codex reloads the MCP/skill; install the matching RPC package into Unity separately when execution is authorized. No reports, logs or project memory are exported automatically.
