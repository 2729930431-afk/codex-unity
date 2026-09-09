"use strict";

const assert = require("assert");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const test = require("node:test");

const SERVER_PATH = path.resolve(__dirname, "..", "scripts", "mcp-server.js");
const PACKAGE_NAME = "com.codex.editor-rpc";

function startMcp(extraEnv = {}) {
  const child = spawn(process.execPath, [SERVER_PATH], {
    cwd: path.resolve(__dirname, ".."),
    env: { ...process.env, ...extraEnv },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const pending = new Map();
  let buffer = "";

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    for (;;) {
      const index = buffer.indexOf("\n");
      if (index < 0) {
        break;
      }
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) {
        continue;
      }
      const message = JSON.parse(line);
      const slot = pending.get(message.id);
      if (slot) {
        pending.delete(message.id);
        slot.resolve(message);
      }
    }
  });

  let nextId = 1;
  return {
    child,
    request(method, params) {
      const id = nextId;
      nextId += 1;
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        setTimeout(() => {
          if (pending.has(id)) {
            pending.delete(id);
            reject(new Error(`Timed out waiting for ${method}`));
          }
        }, 3000);
      });
    },
    stop() {
      child.kill();
    },
  };
}

async function withRpcServer(handler, callback) {
  const server = net.createServer((socket) => {
    socket.once("data", (chunk) => {
      const request = JSON.parse(String(chunk).trim());
      socket.write(`${JSON.stringify(handler(request))}\n`);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await callback(server.address().port);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function getUnusedPort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function makeUnityProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "codex-unity-mcp-"));
  fs.mkdirSync(path.join(root, "Packages"), { recursive: true });
  fs.writeFileSync(
    path.join(root, "Packages", "manifest.json"),
    `${JSON.stringify({ dependencies: { "com.unity.ugui": "1.0.0" } }, null, 2)}\n`,
    "utf8"
  );
  return root;
}

test("MCP initialize and tools/list work", async () => {
  const mcp = startMcp();
  try {
    const init = await mcp.request("initialize", { protocolVersion: "2024-11-05" });
    assert.equal(init.result.serverInfo.name, "unity-editor-bridge");
    const list = await mcp.request("tools/list", {});
    const names = list.result.tools.map((tool) => tool.name);
    assert.ok(names.includes("unity_editor_rpc_call"));
    assert.ok(names.includes("unity_editor_rpc_methods"));
    assert.ok(names.includes("unity_editor_generate_terrain"));
    assert.ok(names.includes("unity_editor_update_status"));
    assert.ok(!names.some((name) => name.startsWith("codex_unity_")));
  } finally {
    mcp.stop();
  }
});

test("Codex compatibility mode exposes legacy tool aliases", async () => {
  const mcp = startMcp({ UNITY_EDITOR_BRIDGE_INCLUDE_LEGACY_TOOLS: "1" });
  try {
    const list = await mcp.request("tools/list", {});
    const names = list.result.tools.map((tool) => tool.name);
    assert.ok(names.includes("unity_editor_rpc_call"));
    assert.ok(names.includes("codex_unity_rpc_call"));
    assert.ok(names.includes("codex_unity_install_editor_rpc"));
  } finally {
    mcp.stop();
  }
});

test("MCP write guard blocks mutating calls without allowWrite", async () => {
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_rpc_call",
      arguments: { method: "set_transform", skipUpdateCheck: true },
    });
    assert.equal(response.result.isError, true);
    assert.match(response.result.content[0].text, /allowWrite/);
  } finally {
    mcp.stop();
  }
});

test("MCP method discovery filters parsed and raw payloads by module", async () => {
  const payload = {
    returnedCount: 2,
    methods: [
      { name: "get_editor_state", category: "system", module: "system" },
      { name: "list_ui_roots", category: "ui", module: "ui" },
    ],
  };
  await withRpcServer((request) => ({
    request_id: request.request_id,
    success: true,
    message: "methods",
    payload_json: JSON.stringify(payload),
    processed_at_utc: "now",
  }), async (port) => {
    const mcp = startMcp();
    try {
      const response = await mcp.request("tools/call", {
        name: "unity_editor_rpc_methods",
        arguments: { module: "ui", port, skipUpdateCheck: true },
      });
      const result = JSON.parse(response.result.content[0].text);
      const rawPayload = JSON.parse(result.raw.payload_json);
      assert.equal(response.result.isError, false);
      assert.equal(result.payload.returnedCount, 1);
      assert.equal(result.payload.methods[0].name, "list_ui_roots");
      assert.equal(rawPayload.returnedCount, 1);
      assert.equal(rawPayload.methods[0].name, "list_ui_roots");
    } finally {
      mcp.stop();
    }
  });
});

test("MCP method discovery rejects a non-string module", async () => {
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_rpc_methods",
      arguments: { module: { invalid: true }, skipUpdateCheck: true },
    });
    assert.equal(response.result.isError, true);
    assert.match(response.result.content[0].text, /module to be a string/);
  } finally {
    mcp.stop();
  }
});

test("MCP method discovery reports EditorRpc failure and malformed schema", async () => {
  const responses = [
    { success: false, message: "list failed", payload_json: "", processed_at_utc: "now" },
    { success: true, message: "bad payload", payload_json: "not-json", processed_at_utc: "now" },
  ];
  for (const rpcResponse of responses) {
    await withRpcServer((request) => ({ request_id: request.request_id, ...rpcResponse }), async (port) => {
      const mcp = startMcp();
      try {
        const response = await mcp.request("tools/call", {
          name: "unity_editor_rpc_methods",
          arguments: { module: "ui", port, skipUpdateCheck: true },
        });
        assert.equal(response.result.isError, true);
      } finally {
        mcp.stop();
      }
    });
  }
});

test("MCP tools/call rejects non-object arguments", async () => {
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_rpc_methods",
      arguments: "ui",
    });
    assert.equal(response.result.isError, true);
    assert.match(response.result.content[0].text, /arguments must be an object/);
  } finally {
    mcp.stop();
  }
});

test("MCP write guard allows mutating calls with allowWrite", async () => {
  await withRpcServer((request) => ({
    request_id: request.request_id,
    success: true,
    message: "ok",
    payload_json: JSON.stringify({ method: request.method }),
    processed_at_utc: "now",
  }), async (port) => {
    const mcp = startMcp();
    try {
      const response = await mcp.request("tools/call", {
        name: "unity_editor_rpc_call",
        arguments: { method: "set_transform", port, allowWrite: true, skipUpdateCheck: true },
      });
      assert.equal(response.result.isError, false);
      assert.match(response.result.content[0].text, /set_transform/);
    } finally {
      mcp.stop();
    }
  });
});

test("MCP terrain generation refuses to run without allowWrite", async () => {
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_generate_terrain",
      arguments: { description: "rolling hills", skipUpdateCheck: true },
    });
    assert.equal(response.result.isError, true);
    assert.match(response.result.content[0].text, /allowWrite/);
  } finally {
    mcp.stop();
  }
});

test("MCP terrain generation maps recipe objects to create_terrain", async () => {
  let capturedRequest = null;
  await withRpcServer((request) => {
    capturedRequest = request;
    return {
      request_id: request.request_id,
      success: true,
      message: "terrain",
      payload_json: JSON.stringify({ method: request.method, args: request.args }),
      processed_at_utc: "now",
    };
  }, async (port) => {
    const mcp = startMcp();
    try {
      const response = await mcp.request("tools/call", {
        name: "unity_editor_generate_terrain",
        arguments: {
          port,
          allowWrite: true,
          skipUpdateCheck: true,
          description: "ridge and valley",
          terrainName: "SemanticTerrain",
          heightmapResolution: 129,
          terrainLayerPaths: ["Assets/TerrainLayers/Grass.terrainlayer"],
          recipe: {
            baseHeight: 0.2,
            noise: { amplitude: 0.03, frequency: 2 },
            features: [{ type: "hill", x: 0.5, z: 0.5, radius: 0.25, height: 0.3 }],
          },
        },
      });
      const payload = JSON.parse(response.result.content[0].text).payload;
      assert.equal(response.result.isError, false);
      assert.equal(capturedRequest.method, "create_terrain");
      assert.equal(capturedRequest.args.terrain_name, "SemanticTerrain");
      assert.equal(capturedRequest.args.heightmap_resolution, 129);
      assert.deepEqual(capturedRequest.args.terrain_layer_paths, ["Assets/TerrainLayers/Grass.terrainlayer"]);
      assert.match(capturedRequest.args.recipe_json, /base_height/);
      assert.match(capturedRequest.args.recipe_json, /features/);
      assert.equal(payload.method, "create_terrain");
    } finally {
      mcp.stop();
    }
  });
});

test("MCP validate-after-changes refuses to run without allowWrite", async () => {
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_validate_after_changes",
      arguments: { skipUpdateCheck: true },
    });
    assert.equal(response.result.isError, true);
    assert.match(response.result.content[0].text, /allowWrite/);
  } finally {
    mcp.stop();
  }
});

test("MCP validate-after-changes refreshes, waits for idle, and validates console", async () => {
  const methods = [];
  await withRpcServer((request) => {
    methods.push(request.method);
    if (request.method === "get_editor_state") {
      return {
        request_id: request.request_id,
        success: true,
        message: "state",
        payload_json: JSON.stringify({ isCompiling: false, isUpdating: false }),
        processed_at_utc: "now",
      };
    }
    if (request.method === "validate_workspace") {
      return {
        request_id: request.request_id,
        success: true,
        message: "validated",
        payload_json: JSON.stringify({
          errorCount: 0,
          warningCount: 0,
          editorState: { isCompiling: false, isUpdating: false },
        }),
        processed_at_utc: "now",
      };
    }
    return {
      request_id: request.request_id,
      success: true,
      message: request.method,
      payload_json: "",
      processed_at_utc: "now",
    };
  }, async (port) => {
    const mcp = startMcp();
    try {
      const response = await mcp.request("tools/call", {
        name: "unity_editor_validate_after_changes",
        arguments: {
          port,
          allowWrite: true,
          skipUpdateCheck: true,
          initialWaitSeconds: 0,
          retryDelaySeconds: 0,
        },
      });
      const payload = JSON.parse(response.result.content[0].text);
      assert.equal(response.result.isError, false);
      assert.equal(payload.ok, true);
      assert.deepEqual(methods, ["clear_console", "refresh_assets", "get_editor_state", "validate_workspace"]);
    } finally {
      mcp.stop();
    }
  });
});

test("MCP validate-after-changes skips cleanly when EditorRpc is unreachable", async () => {
  const port = await getUnusedPort();
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_validate_after_changes",
      arguments: {
        port,
        allowWrite: true,
        skipUpdateCheck: true,
        clearConsoleFirst: false,
        initialWaitSeconds: 0,
        timeoutSeconds: 1,
      },
    });
    const payload = JSON.parse(response.result.content[0].text);
    assert.equal(response.result.isError, false);
    assert.equal(payload.ok, true);
    assert.equal(payload.validationSkipped, true);
    assert.match(payload.skipReason, /EditorRpc/);
    assert.equal(payload.validation, null);
  } finally {
    mcp.stop();
  }
});

test("MCP install tool refuses to edit without allowWrite", async () => {
  const root = makeUnityProject();
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_install_rpc",
      arguments: { projectRoot: root, skipUpdateCheck: true },
    });
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "Packages", "manifest.json"), "utf8"));
    assert.equal(response.result.isError, true);
    assert.equal(manifest.dependencies[PACKAGE_NAME], undefined);
  } finally {
    mcp.stop();
  }
});

test("MCP install tool writes manifest with allowWrite", async () => {
  const root = makeUnityProject();
  const mcp = startMcp();
  try {
    const response = await mcp.request("tools/call", {
      name: "unity_editor_install_rpc",
      arguments: { projectRoot: root, allowWrite: true, skipUpdateCheck: true },
    });
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "Packages", "manifest.json"), "utf8"));
    assert.equal(response.result.isError, false);
    assert.match(manifest.dependencies[PACKAGE_NAME], /com\.codex\.editor-rpc/);
  } finally {
    mcp.stop();
  }
});
