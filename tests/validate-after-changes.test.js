"use strict";

const assert = require("assert");
const net = require("net");
const test = require("node:test");

const {
  isRpcConnectionFailureMessage,
  runValidateAfterChanges,
} = require("../scripts/lib/validate-after-changes");

async function getUnusedPort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test("RPC connection failure messages are detected", () => {
  assert.equal(isRpcConnectionFailureMessage("Could not connect to EditorRpc at 127.0.0.1:47841"), true);
  assert.equal(isRpcConnectionFailureMessage("Timed out waiting for EditorRpc at 127.0.0.1:47841."), true);
  assert.equal(isRpcConnectionFailureMessage("RPC server stopped."), true);
  assert.equal(isRpcConnectionFailureMessage("Compilation failed."), false);
});

test("validate-after-changes skips by default when EditorRpc is unreachable", async () => {
  const result = await runValidateAfterChanges({
    port: await getUnusedPort(),
    timeoutSeconds: 1,
    clearConsoleFirst: false,
    initialWaitSeconds: 0,
  });

  assert.equal(result.ok, true);
  assert.equal(result.validationSkipped, true);
  assert.match(result.skipReason, /EditorRpc/);
  assert.equal(result.validation, null);
});

test("validate-after-changes can keep strict failure behavior", async () => {
  const result = await runValidateAfterChanges({
    port: await getUnusedPort(),
    timeoutSeconds: 1,
    clearConsoleFirst: false,
    initialWaitSeconds: 0,
    maxStateAttempts: 1,
    retryDelaySeconds: 0,
    skipRpcValidationOnConnectionFailure: false,
  });

  assert.equal(result.ok, false);
  assert.notEqual(result.validationSkipped, true);
  assert.ok(result.steps.some((step) => step.rpcConnectionFailed));
});
