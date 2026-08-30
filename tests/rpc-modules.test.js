"use strict";

const assert = require("assert");
const test = require("node:test");

const {
  filterMethodsByModule,
  getAvailableModules,
  getMethodsResponseError,
  normalizeModuleName,
} = require("../scripts/lib/rpc-modules");

function responseWithMethods() {
  const payload = {
    returnedCount: 4,
    methods: [
      { name: "list_methods", category: "system", module: "system" },
      { name: "create_empty_prefab", category: "assets", module: "prefab" },
      { name: "list_ui_roots", category: "ui" },
      { name: "inspect_animator_controller", category: "animator", module: "animator" },
    ],
  };
  return {
    success: true,
    payload,
    raw: { success: true, payload_json: JSON.stringify(payload) },
  };
}

test("module aliases normalize to EditorRpc categories", () => {
  assert.equal(normalizeModuleName("Prefabs"), "prefab");
  assert.equal(normalizeModuleName("UGUI"), "ui");
  assert.equal(normalizeModuleName("animation"), "animator");
  assert.equal(normalizeModuleName("core"), "system");
});

test("available modules are unique and sorted", () => {
  assert.deepEqual(getAvailableModules(responseWithMethods()), ["animator", "prefab", "system", "ui"]);
});

test("method discovery can be filtered without mutating the live response", () => {
  const original = responseWithMethods();
  const filtered = filterMethodsByModule(original, "prefabs");

  assert.equal(original.payload.returnedCount, 4);
  assert.equal(filtered.payload.returnedCount, 1);
  assert.equal(filtered.payload.methods[0].name, "create_empty_prefab");
  assert.equal(filtered.payload.resolvedModule, "prefab");
  assert.deepEqual(filtered.payload.availableModules, ["animator", "prefab", "system", "ui"]);
  assert.equal(JSON.parse(filtered.raw.payload_json).returnedCount, 1);
  assert.equal(JSON.parse(filtered.raw.payload_json).methods[0].name, "create_empty_prefab");
});

test("empty module filter preserves the EditorRpc response", () => {
  const original = responseWithMethods();
  assert.strictEqual(filterMethodsByModule(original, ""), original);
});

test("method discovery validation reports upstream failure and malformed payloads", () => {
  assert.match(getMethodsResponseError({ success: false, message: "list failed" }), /list failed/);
  assert.match(getMethodsResponseError({ success: true, payload: "not-json" }), /invalid methods payload/);
  assert.equal(getMethodsResponseError(responseWithMethods()), "");
});
