"use strict";

const MODULE_ALIASES = Object.freeze({
  animation: "animator",
  animations: "animator",
  animator: "animator",
  asset: "assets",
  assets: "assets",
  core: "system",
  diagnostic: "advanced",
  diagnostics: "advanced",
  performance: "performance",
  profiler: "performance",
  profiling: "performance",
  material: "materials",
  materials: "materials",
  prefab: "prefab",
  prefabs: "prefab",
  scene: "scene",
  scenes: "scene",
  system: "system",
  terrain: "terrain",
  terrains: "terrain",
  ugui: "ui",
  ui: "ui",
});

function normalizeModuleName(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return MODULE_ALIASES[normalized] || normalized;
}

function getAvailableModules(response) {
  const methods = response && response.payload && Array.isArray(response.payload.methods)
    ? response.payload.methods
    : [];
  return Array.from(new Set(
    methods
      .map((method) => normalizeModuleName(method && (method.module || method.category)))
      .filter(Boolean)
  )).sort();
}

function getMethodsResponseError(response) {
  if (!response || response.success !== true) {
    const detail = response && response.message ? `: ${response.message}` : ".";
    return `EditorRpc list_methods failed${detail}`;
  }
  if (!response.payload || typeof response.payload !== "object" || Array.isArray(response.payload)
      || !Array.isArray(response.payload.methods)) {
    return "EditorRpc list_methods returned an invalid methods payload.";
  }
  return "";
}

function filterMethodsByModule(response, requestedModule) {
  if (requestedModule === undefined || requestedModule === null || String(requestedModule).trim() === "") {
    return response;
  }
  if (!response || !response.payload || !Array.isArray(response.payload.methods)) {
    return response;
  }

  const resolvedModule = normalizeModuleName(requestedModule);
  const methods = response.payload.methods.filter(
    (method) => normalizeModuleName(method && (method.module || method.category)) === resolvedModule
  );
  const filteredPayload = {
    ...response.payload,
    requestedModule: String(requestedModule),
    resolvedModule,
    availableModules: getAvailableModules(response),
    returnedCount: methods.length,
    methods,
  };
  const filteredRaw = response.raw && typeof response.raw === "object"
    ? { ...response.raw, payload_json: JSON.stringify(filteredPayload) }
    : response.raw;

  return {
    ...response,
    payload: filteredPayload,
    raw: filteredRaw,
  };
}

module.exports = {
  MODULE_ALIASES,
  filterMethodsByModule,
  getAvailableModules,
  getMethodsResponseError,
  normalizeModuleName,
};
