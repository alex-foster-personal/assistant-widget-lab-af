import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  initialState,
  transition,
  validateReply,
  artifactDocument,
} from "../src/model.mjs";

test("shared controls validate inputs and preserve state across modes", () => {
  let state = transition(initialState(), { type: "detail", value: 9 });
  state = transition(state, { type: "mode", value: "json" });
  assert.equal(state.detail, 9);
  for (const action of [
    { type: "detail", value: 0 },
    { type: "detail", value: 2.5 },
    { type: "count", value: 1000 },
    { type: "mode", value: "other" },
    { type: "mounted", value: "yes" },
    { type: "style", value: "Unknown" },
  ])
    assert.throws(() => transition(state, action));
});
test("JSON rejects unknown components, executable props, invalid and oversized content", () => {
  for (const input of [
    [{ type: "script" }],
    [{ type: "style", onClick: "evil()" }],
    [{ type: "text", text: 4 }],
    [],
    Array(31).fill({ type: "summary" }),
    [{ type: "text", text: "a".repeat(4001) }],
  ])
    assert.throws(() => validateReply(input));
  assert.deepEqual(
    validateReply([{ type: "text", text: "<script>literal text</script>" }]),
    [{ type: "text", text: "<script>literal text</script>" }],
  );
});
test("invalid JSON never replaces the applied reply", () => {
  const state = transition(initialState(), {
    type: "edit",
    target: "json",
    value: '[{"type":"unknown"}]',
  });
  const before = structuredClone(state.reply);
  assert.throws(
    () => transition(state, { type: "apply", target: "json" }),
    /Unknown block type/,
  );
  assert.deepEqual(state.reply, before);
  const malformed = { ...state, jsonSource: "[" };
  assert.throws(
    () => transition(malformed, { type: "apply", target: "json" }),
    SyntaxError,
  );
  const valid = { ...state, jsonSource: '[{"type":"summary"}]' };
  assert.deepEqual(transition(valid, { type: "apply", target: "json" }).reply, [
    { type: "summary" },
  ]);
});
test("HTML edits are inert until applied; unmount retains source", () => {
  let state = transition(initialState(), {
    type: "edit",
    target: "html",
    value: "<h1>Changed</h1>",
  });
  assert.notEqual(state.htmlApplied, state.htmlSource);
  state = transition(state, { type: "apply", target: "html" });
  state = transition(state, { type: "mounted", value: false });
  assert.equal(state.htmlApplied, "<h1>Changed</h1>");
  assert.deepEqual(transition(state, { type: "reset" }), {
    ...initialState(),
    htmlRun: state.htmlRun + 1,
  });
});
test("artifact policy precedes content and disables connections, nested frames and forms", () => {
  const html = artifactDocument("<script>1</script>");
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<script>"));
  for (const rule of [
    "Content-Security-Policy",
    "default-src 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ])
    assert.ok(html.includes(rule));
});
test("CLI accepts UI actions and fails nonzero on invalid input", () => {
  const result = spawnSync(process.execPath, ["control.mjs"], {
    cwd: new URL("..", import.meta.url),
    input: '{"type":"detail","value":7}\n{"type":"mode","value":"json"}\n',
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout.trim().split("\n").at(-1)).detail, 7);
  const bad = spawnSync(process.execPath, ["control.mjs"], {
    cwd: new URL("..", import.meta.url),
    input: '{"type":"detail","value":99}\n',
    encoding: "utf8",
  });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /1 to 12/);
  const empty = spawnSync(process.execPath, ["control.mjs"], {
    cwd: new URL("..", import.meta.url),
    input: "null\n",
    encoding: "utf8",
  });
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /Action must be an object/);
});
test("CLI exits on invalid input while stdin is still open", async () => {
  const child = spawn(process.execPath, ["control.mjs"], {
    cwd: new URL("..", import.meta.url),
    stdio: ["pipe", "ignore", "ignore"],
  });
  const timeout = setTimeout(() => child.kill(), 5000);
  child.stdin.write("null\n");
  const code = await new Promise((resolve) => child.on("exit", resolve));
  clearTimeout(timeout);
  child.stdin.destroy();
  assert.equal(code, 1);
});
