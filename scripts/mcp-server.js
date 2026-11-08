"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline");

const { callEditorRpc, isWriteMethod, listMethods } = require("./lib/editor-rpc-client");
const { filterMethodsByModule, getMethodsResponseError } = require("./lib/rpc-modules");
const { getUpdateStatus, hasBlockingUpdates } = require("./lib/update-status");
const { dismissUnityReloadSceneDialog } = require("./lib/unity-dialogs");
const { runValidateAfterChanges } = require("./lib/validate-after-changes");
const {
  DEFAULT_PACKAGE_URL,
  addEditorRpcDependency,
  getEditorRpcDependency,
} = require("./lib/unity-manifest");

const pluginRoot = path.resolve(__dirname, "..");
const serverVersion = "0.3.0";
const TOOL_PREFIX = "unity_editor_";
const LEGACY_TOOL_PREFIX = "codex_unity_";

const updateCheckProperties = {
  skipUpdateCheck: { type: "boolean", description: "Skip the pre-use plugin update gate for this call." },
  forceUpdateCheck: { type: "boolean", description: "Bypass the cached update status and query Git again." },
  pluginRepoPath: { type: "string", description: "Optional local Git repo path for Unity Editor Bridge." },
  editorRpcRepoPath: { type: "string", description: "Optional local Git repo path for the Unity Editor RPC package." },
  gitProxy: { type: "string", description: "Optional Git HTTP proxy, for example http://127.0.0.1:6789." },
  updateCheckTtlSeconds: { type: "number", description: "Update status cache TTL. Default 300 seconds." },
  skipRemoteCheck: { type: "boolean", description: "Only inspect local Git state without querying remotes." },
};

const rpcWaitProperties = {
  autoAcceptSceneReload: {
    type: "boolean",
    description: "Automatically accept Unity scene reload dialogs in the background while waiting. Default true on Windows.",
  },
};

const canonicalTools = [
  {
    name: "unity_editor_doctor",
    description:
      "Check Unity Editor Bridge, plugin update states, optional Unity manifest state, and Editor RPC connectivity.",
    inputSchema: {
      type: "object",
      properties: {
        projectRoot: { type: "string", description: "Optional Unity project root." },
        host: { type: "string", description: "EditorRpc host. Default 127.0.0.1." },
        port: { type: "number", description: "EditorRpc port. Default 47841." },
        timeoutSeconds: { type: "number", description: "Connection timeout. Default 3 for doctor." },
        ...rpcWaitProperties,
        ...updateCheckProperties,
      },
    },
  },
  {
    name: "unity_editor_update_status",
    description: "Check whether Unity Editor Bridge and its Unity Editor RPC package match their Git remotes.",
    inputSchema: {
      type: "object",
      properties: {
        projectRoot: { type: "string", description: "Optional Unity project root for embedded/package path detection." },
        ...updateCheckProperties,
      },
    },
  },
  {
    name: "unity_editor_rpc_methods",
    description: "Call EditorRpc list_methods and return the live method schema from Unity.",
    inputSchema: {
      type: "object",
      properties: {
        module: {
          type: "string",
          description: "Optional EditorRpc module/category filter, for example ui, prefab, scene, assets, terrain, or performance.",
        },
        host: { type: "string" },
        port: { type: "number" },
        timeoutSeconds: { type: "number" },
        ...rpcWaitProperties,
        ...updateCheckProperties,
      },
    },
  },
  {
    name: "unity_editor_rpc_call",
    description: "Call any Unity EditorRpc method through the dynamic guarded interface.",
    inputSchema: {
      type: "object",
      properties: {
        method: { type: "string", description: "EditorRpc method name." },
        arguments: { type: "object", description: "Method arguments as an object." },
        argumentsJson: { type: "string", description: "Method arguments as a JSON object string." },
        host: { type: "string", description: "EditorRpc host. Default 127.0.0.1." },
        port: { type: "number", description: "EditorRpc port. Default 47841." },
        timeoutSeconds: { type: "number", description: "Connection timeout. Default 30." },
        allowWrite: { type: "boolean", description: "Required for mutating method prefixes." },
        ...rpcWaitProperties,
        ...updateCheckProperties,
      },
      required: ["method"],
    },
  },
  {
    name: "unity_editor_generate_terrain",
    description: "Create a Unity Terrain through EditorRpc create_terrain from a description or structured recipe.",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string", description: "Optional semantic terrain description." },
        recipe: { type: "object", description: "Optional structured terrain recipe object." },
        recipeJson: { type: "string", description: "Optional structured terrain recipe JSON." },
        terrainName: { type: "string", description: "Terrain GameObject name. Default Generated_Terrain." },
        scenePath: { type: "string", description: "Optional loaded scene path. Defaults to the active scene." },
        position: { type: "string", description: "Terrain world position as x,y,z. Default 0,0,0." },
        size: { type: "string", description: "Terrain size as x,y,z. Default 256,40,256." },
        heightmapResolution: { type: "number", description: "Heightmap resolution: 33, 65, 129, 257, 513, or 1025." },
        terrainLayerPaths: { type: "array", items: { type: "string" }, description: "Optional TerrainLayer asset paths." },
        saveScene: { type: "boolean", description: "Save the scene after creating the terrain. Default false." },
        host: { type: "string", description: "EditorRpc host. Default 127.0.0.1." },
        port: { type: "number", description: "EditorRpc port. Default 47841." },
        timeoutSeconds: { type: "number", description: "Connection timeout. Default 30." },
        allowWrite: { type: "boolean", description: "Required because terrain generation creates scene objects and assets." },
        ...rpcWaitProperties,
        ...updateCheckProperties,
      },
      required: ["allowWrite"],
    },
  },
  {
    name: "unity_editor_validate_after_changes",
    description:
      "After Unity C# or asset edits, refresh assets, wait for domain reload, then validate editor state and console errors.",
    inputSchema: {
      type: "object",
      properties: {
        host: { type: "string", description: "EditorRpc host. Default 127.0.0.1." },
        port: { type: "number", description: "EditorRpc port. Default 47841." },
        timeoutSeconds: { type: "number", description: "Per-RPC timeout. Default 30." },
        initialWaitSeconds: { type: "number", description: "Seconds to wait after refresh_assets. Default 10." },
        retryDelaySeconds: { type: "number", description: "Seconds between get_editor_state retries. Default 5." },
        maxStateAttempts: { type: "number", description: "Maximum get_editor_state attempts. Default 5." },
        ...rpcWaitProperties,
        consoleCount: { type: "number", description: "Recent console entry count. Default 30." },
        clearConsoleFirst: { type: "boolean", description: "Clear console before refreshing. Default true." },
        skipRpcValidationOnConnectionFailure: {
          type: "boolean",
          description: "Return a skipped non-error result when EditorRpc cannot be reached. Default true; pass false for strict validation.",
        },
        includeLoadedScenes: { type: "boolean", description: "Include loaded scene summary. Default true." },
        includeHierarchy: { type: "boolean", description: "Include hierarchy snapshot. Default false." },
        scenePath: { type: "string", description: "Optional scene path for hierarchy snapshot." },
        hierarchyMaxDepth: { type: "number", description: "Hierarchy snapshot max depth. Default 2." },
        hierarchyLimit: { type: "number", description: "Hierarchy snapshot node limit. Default 120." },
        allowWrite: { type: "boolean", description: "Required because this clears console and refreshes assets." },
        ...updateCheckProperties,
      },
      required: ["allowWrite"],
    },
  },
  {
    name: "unity_editor_install_rpc",
    description: "Add the Unity Editor RPC implementation as a Unity Package Manager dependency.",
    inputSchema: {
      type: "object",
      properties: {
        projectRoot: { type: "string", description: "Unity project root containing Packages/manifest.json." },
        packageUrl: { type: "string", description: `Package URL. Default ${DEFAULT_PACKAGE_URL}.` },
        allowWrite: { type: "boolean", description: "Must be true because this edits manifest.json." },
        ...updateCheckProperties,
      },
      required: ["projectRoot", "allowWrite"],
    },
  },
];

function makeLegacyTool(tool) {
  const legacyName = tool.name.replace(TOOL_PREFIX, LEGACY_TOOL_PREFIX);
  return {
    ...tool,
    name: legacyName === "codex_unity_install_rpc" ? "codex_unity_install_editor_rpc" : legacyName,
    description: `[Legacy Codex-compatible alias] ${tool.description}`,
    inputSchema: {
      ...tool.inputSchema,
      properties: {
        ...(tool.inputSchema.properties || {}),
        codexUnityRepoPath: {
          type: "string",
          description: "Deprecated alias for pluginRepoPath.",
        },
      },
    },
  };
}

const includeLegacyTools = process.env.UNITY_EDITOR_BRIDGE_INCLUDE_LEGACY_TOOLS === "1";
const tools = includeLegacyTools
  ? [...canonicalTools, ...canonicalTools.map(makeLegacyTool)]
  : canonicalTools;

function normalizeToolName(name) {
  if (name === "codex_unity_install_editor_rpc") {
    return "unity_editor_install_rpc";
  }
  return String(name || "").replace(/^codex_unity_/, TOOL_PREFIX);
}

function normalizeToolArgs(args = {}) {
  if (args.pluginRepoPath || !args.codexUnityRepoPath) {
    return args;
  }
  return { ...args, pluginRepoPath: args.codexUnityRepoPath };
}

function toolResult(value, isError = false) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

function updateStatusCheckName(check) {
  return `update:${check.name}`;
}

function updateStatusToDoctorCheck(check) {
  const status = check.status === "current" || check.status === "dirty" ? "pass" : "warn";
  return {
    name: updateStatusCheckName(check),
    status,
    message: check.message,
    repoPath: check.repoPath,
    remoteUrl: check.remoteUrl,
    localHead: check.localHead,
    remoteHead: check.remoteHead,
    dirty: check.dirty,
    updateAvailable: check.updateAvailable,
  };
}

function withRpcWaitPump(args = {}) {
  if (args.autoAcceptSceneReload === false) {
    return args;
  }
  return {
    ...args,
    onWait: dismissUnityReloadSceneDialog,
  };
}

function camelToSnake(value) {
  return String(value || "").replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function normalizeRecipeKeys(value) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeRecipeKeys(item));
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  const normalized = {};
  for (const [key, child] of Object.entries(value)) {
    normalized[camelToSnake(key)] = normalizeRecipeKeys(child);
  }
  return normalized;
}

function buildTerrainRpcArgs(args = {}) {
  const rpcArgs = {};
  const mappings = {
    description: "description",
    terrainName: "terrain_name",
    scenePath: "scene_path",
    position: "position",
    size: "size",
    heightmapResolution: "heightmap_resolution",
    saveScene: "save_scene",
  };
  for (const [source, target] of Object.entries(mappings)) {
    if (args[source] !== undefined) {
      rpcArgs[target] = args[source];
    }
  }
  if (args.terrainLayerPaths !== undefined) {
    rpcArgs.terrain_layer_paths = args.terrainLayerPaths;
  }
  if (args.recipeJson !== undefined && args.recipeJson !== null && String(args.recipeJson).trim() !== "") {
    rpcArgs.recipe_json = String(args.recipeJson);
  } else if (args.recipe !== undefined && args.recipe !== null) {
    rpcArgs.recipe_json = JSON.stringify(normalizeRecipeKeys(args.recipe));
  }
  return rpcArgs;
}

async function runDoctor(args = {}) {
  const checks = [
    { name: "pluginRoot", status: "pass", message: pluginRoot },
    { name: "node", status: "pass", message: process.version },
    {
      name: "mcpConfig",
      status: fs.existsSync(path.join(pluginRoot, "scripts", "mcp-server.js")) ? "pass" : "fail",
      message: "scripts/mcp-server.js",
    },
  ];

  const updateStatus = getUpdateStatus({ ...args, pluginRoot });
  for (const check of updateStatus.checks) {
    checks.push(updateStatusToDoctorCheck(check));
  }

  if (args.projectRoot) {
    try {
      const manifest = getEditorRpcDependency(args.projectRoot);
      checks.push({
        name: "unityManifest",
        status: manifest.exists ? "pass" : "fail",
        message: manifest.manifestPath,
      });
      checks.push({
        name: "editorRpcDependency",
        status: manifest.hasDependency || manifest.hasEmbeddedPackage ? "pass" : "warn",
        message: manifest.dependency || manifest.embeddedPackagePath,
      });
    } catch (error) {
      checks.push({ name: "unityManifest", status: "fail", message: error.message });
    }
  }

  try {
    const response = await listMethods(withRpcWaitPump({
      host: args.host,
      port: args.port,
      timeoutSeconds: args.timeoutSeconds || 3,
      autoAcceptSceneReload: args.autoAcceptSceneReload,
    }));
    const methods = response.payload && response.payload.methods ? response.payload.methods : [];
    checks.push({
      name: "editorRpc",
      status: response.success ? "pass" : "fail",
      message: response.message || `${methods.length} methods`,
      methodCount: methods.length,
    });
  } catch (error) {
    checks.push({ name: "editorRpc", status: "warn", message: error.message });
  }

  return {
    ok: checks.every((check) => check.status !== "fail") && updateStatus.ok,
    checks,
    updateStatus,
  };
}

function shouldRunUpdateGate(name, args) {
  if (args && args.skipUpdateCheck === true) {
    return false;
  }
  return name !== "unity_editor_doctor" && name !== "unity_editor_update_status";
}

function runUpdateGate(name, args) {
  if (!shouldRunUpdateGate(name, args)) {
    return null;
  }
  const updateStatus = getUpdateStatus({ ...args, pluginRoot });
  if (!hasBlockingUpdates(updateStatus)) {
    return null;
  }
  return toolResult({
    message: "One or more Unity automation plugins are not up to date. Update them or retry with skipUpdateCheck:true if you intentionally want to continue.",
    updateStatus,
  }, true);
}

async function callTool(name, args = {}) {
  name = normalizeToolName(name);
  args = normalizeToolArgs(args);

  if (name === "unity_editor_doctor") {
    return toolResult(await runDoctor(args));
  }

  if (name === "unity_editor_update_status") {
    return toolResult(getUpdateStatus({ ...args, pluginRoot, forceUpdateCheck: args.forceUpdateCheck !== false }));
  }

  const updateGate = runUpdateGate(name, args);
  if (updateGate) {
    return updateGate;
  }

  if (name === "unity_editor_rpc_methods") {
    if (args.module !== undefined && typeof args.module !== "string") {
      return toolResult("unity_editor_rpc_methods requires module to be a string when provided.", true);
    }
    const response = await listMethods(withRpcWaitPump(args));
    const responseError = getMethodsResponseError(response);
    if (responseError) {
      return toolResult({ message: responseError, response }, true);
    }
    return toolResult(filterMethodsByModule(response, args.module));
  }

  if (name === "unity_editor_rpc_call") {
    const method = String(args.method || "");
    if (!method) {
      return toolResult("unity_editor_rpc_call requires method.", true);
    }
    if (isWriteMethod(method) && args.allowWrite !== true) {
      return toolResult(`EditorRpc method '${method}' looks mutating. Retry with allowWrite:true when this write is intended.`, true);
    }
    return toolResult(await callEditorRpc(withRpcWaitPump(args)));
  }

  if (name === "unity_editor_generate_terrain") {
    if (args.allowWrite !== true) {
      return toolResult(
        "unity_editor_generate_terrain creates Unity Terrain assets and scene objects; retry with allowWrite:true when this write is intended.",
        true
      );
    }
    const rpcArgs = buildTerrainRpcArgs(args);
    if (!rpcArgs.description && !rpcArgs.recipe_json) {
      return toolResult("unity_editor_generate_terrain requires description, recipe, or recipeJson.", true);
    }
    return toolResult(await callEditorRpc(withRpcWaitPump({
      host: args.host,
      port: args.port,
      timeoutSeconds: args.timeoutSeconds,
      autoAcceptSceneReload: args.autoAcceptSceneReload,
      method: "create_terrain",
      arguments: rpcArgs,
    })));
  }

  if (name === "unity_editor_validate_after_changes") {
    if (args.allowWrite !== true) {
      return toolResult(
        "unity_editor_validate_after_changes refreshes Unity assets and clears the console by default; retry with allowWrite:true when validation is intended.",
        true
      );
    }
    const result = await runValidateAfterChanges(withRpcWaitPump(args));
    return toolResult(result, !result.ok);
  }

  if (name === "unity_editor_install_rpc") {
    if (args.allowWrite !== true) {
      return toolResult("unity_editor_install_rpc edits Packages/manifest.json and requires allowWrite:true.", true);
    }
    return toolResult(addEditorRpcDependency(args.projectRoot, args.packageUrl || DEFAULT_PACKAGE_URL));
  }

  return toolResult(`Unknown tool: ${name}`, true);
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  if (!line.trim()) {
    return;
  }

  let request;
  try {
    request = JSON.parse(line);
  } catch {
    send({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" } });
    return;
  }

  const id = request.id;
  const method = request.method;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: request.params && request.params.protocolVersion ? request.params.protocolVersion : "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "unity-editor-bridge", version: serverVersion },
        },
      });
      return;
    }
    if (method === "notifications/initialized") {
      return;
    }
    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools } });
      return;
    }
    if (method === "tools/call") {
      const params = request.params || {};
      const toolArguments = params.arguments === undefined ? {} : params.arguments;
      if (!toolArguments || typeof toolArguments !== "object" || Array.isArray(toolArguments)) {
        send({
          jsonrpc: "2.0",
          id,
          result: toolResult("tools/call arguments must be an object when provided.", true),
        });
        return;
      }
      send({ jsonrpc: "2.0", id, result: await callTool(params.name, toolArguments) });
      return;
    }
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (error) {
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: error && error.message ? error.message : String(error) },
    });
  }
});

module.exports = { callTool, runDoctor, tools };
