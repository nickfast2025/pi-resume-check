// Only creates synthetic sessions. Never opens a session supplied by the caller.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , repoPath, mode = "--check"] = process.argv;
if (!repoPath || !["--check", "--write"].includes(mode)) {
  throw new Error("Usage: node capture.mjs <Pi source checkout> [--check|--write]");
}
const repo = resolve(repoPath);
const source = "packages/coding-agent/src/core/session-manager.ts";
const revision = "97979de7faac6c3bd1b60c3fcd940f05dfab31b9";
const read = (path) => fs.readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const hash = createHash("sha256").update(read(join(repo, source))).digest("hex");
const transformSource = "packages/ai/src/api/transform-messages.ts";
const transformHash = createHash("sha256").update(read(join(repo, transformSource))).digest("hex");
const { version } = JSON.parse(read(join(repo, "packages/coding-agent/package.json")));
assert.equal(version, "1.10.0");
assert.equal(hash, "18793b5463b045bebfb6af03a5426c964911ca20490e04f6105366ef15928708");
assert.equal(transformHash, "1afe70d8ab9ac24fcfc7ee46bf002b24f9557396ffe3c61e44d3e35c692e27f4");
const { transformMessages } = await import(pathToFileURL(join(repo, transformSource)).href);
const root = fs.mkdtempSync(join(tmpdir(), "pi-reopen-demo-"));
const files = new Map();
const scenarios = ["split", "linear", "broken", "metadata", "compact",
  "tool-branch", "tool-missing", "tool-kept", "tool-compact"];
const instant = (i) => new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
const message = (content, i) => ({ role: "user", content, timestamp: Date.parse(instant(i)) });
const request = () => ({
  role: "assistant", api: "openai-completions", provider: "example", model: "demo", stopReason: "toolUse",
  content: [{ type: "toolCall", name: "sample", arguments: {}, id: "call-demo" }],
  timestamp: Date.parse(instant(2)),
  usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
});
const result = () => ({
  role: "toolResult", toolName: "sample", toolCallId: "call-demo", isError: false,
  content: [{ type: "text", text: "demo result" }], timestamp: Date.parse(instant(3)),
});

// Load the same unbundled packages as the Pi source tests.
async function loadPi() {
  Object.assign(process.env, {
    PI_OFFLINE: "1", HOME: root, USERPROFILE: root, PI_CODING_AGENT_DIR: join(root, ".pi"),
  });
  const aliases = new Map([
    ["@earendil-works/pi-ai", "packages/ai/src/index.ts"],
    ["@earendil-works/pi-telemetry", "packages/telemetry/src/index.ts"],
    ["@earendil-works/pi-schema", "packages/schema/src/index.ts"],
    ["@earendil-works/pi-schema/formats", "packages/schema/src/formats/index.ts"],
  ]);
  const url = (path) => pathToFileURL(join(repo, path)).href;
  const hooks = registerHooks({
    resolve(name, context, next) {
      const path = aliases.get(name);
      return path ? { url: url(path), shortCircuit: true } : next(name, context);
    },
  });
  try {
    return (await import(url(source))).SessionManager;
  } finally {
    hooks.deregister();
  }
}

function shortWrite(session) {
  const append = fs.appendFileSync;
  const before = session.getLeafId();
  fs.appendFileSync = (path, data) => {
    assert.equal(path, session.getSessionFile());
    append(path, Buffer.from(data).subarray(0, 12));
    throw Object.assign(new Error("Simulated short write"), { code: "ENOSPC" });
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => session.appendMessage(message("failed", 2)), { code: "ENOSPC" });
  } finally {
    fs.appendFileSync = append;
    syncBuiltinESMExports();
  }
  assert.equal(session.getLeafId(), before);
}

function context(session) {
  return session.buildSessionContext().messages.map(m => m.role === "compactionSummary" ? m.summary : m.content);
}

function observe(session, id) {
  const entries = session.getEntries();
  const children = new Set(entries.map(e => e.parentId));
  const leaves = entries.filter(e => !children.has(e.id));
  const missing = entries.filter(e => e.parentId && !session.getEntry(e.parentId));
  return {
    entries: entries.map(e => ({ id: id(e.id), parentId: id(e.parentId), type: e.type })),
    leaf: id(session.getLeafId()),
    branch: session.getBranch().map(e => id(e.id)),
    contextEntries: session.buildContextEntries().map(e => id(e.id)),
    roots: session.getTree().map(node => id(node.entry.id)),
    leafPaths: leaves.map(e => session.getBranch(e.id).map(n => id(n.id))),
    unresolvedParents: missing.map(e => id(e.parentId)),
    context: context(session),
  };
}

function exercise(SessionManager, scenario) {
  const file = join(root, scenario + ".jsonl");
  const header = { type: "session", version: 3, id: "sample-" + scenario, timestamp: instant(0), cwd: "/demo" };
  fs.writeFileSync(file, JSON.stringify(header) + "\n");
  const open = () => SessionManager.open(file, root, root);
  const ids = new Map([[null, null]]);
  function record(value) {
    assert(!ids.has(value));
    ids.set(value, String(ids.size).padStart(8, "0"));
    return value;
  }
  function normalize(value) {
    assert(ids.has(value));
    return ids.get(value);
  }
  const a = open();
  const base = record(a.appendMessage(message("base", 1)));
  let writer = a;
  if (scenario === "broken") {
    shortWrite(a);
    record(a.appendMessage(message("retry", 2)));
    record(a.appendMessage(message("next", 3)));
    assert.deepEqual(context(a), ["base", "retry", "next"]);
  } else if (scenario === "compact") {
    const keep = record(a.appendMessage(message("A1", 2)));
    record(a.appendCompaction("summary", keep, 1000));
  } else if (scenario.startsWith("tool-")) {
    // Record only the storage pattern. No tools, model requests or real interrupts.
    const call = record(a.appendMessage(request()));
    const b = open();
    assert.equal(b.getLeafId(), call);
    if (scenario !== "tool-missing") record(a.appendMessage(result()));
    writer = scenario === "tool-branch" ? b : open();
    const keep = record(writer.appendMessage(message("continue", 4)));
    if (scenario === "tool-compact") record(writer.appendCompaction("summary", keep, 1000));
  } else {
    const b = open();
    assert.equal(b.getLeafId(), base);
    record(a.appendMessage(message("A1", 2)));
    record(a.appendMessage(message("A2", 3)));
    writer = scenario === "linear" ? open() : b;
    assert.equal(writer.getLeafId(), scenario === "linear" ? a.getLeafId() : base);
    record(scenario === "metadata" ? writer.appendModelChange("demo", "model-B") : writer.appendMessage(message("B1", 4)));
  }
  const original = read(file);
  const observed = observe(open(), normalize);
  assert.equal(read(file), original);
  // Normalize generated IDs and wall times, leaving the broken line broken.
  let normalized = original.replace(/"timestamp":"[^"]+"/g, (() => {
    let i = 0;
    return () => '"timestamp":"' + instant(i++) + '"';
  })());
  normalized = normalized.replace(/"(id|parentId|firstKeptEntryId)":"([\da-f]{8})"/g,
    (_, key, value) => '"' + key + '":"' + normalize(value) + '"');
  fs.writeFileSync(file, normalized);
  assert.deepEqual(observe(open(), v => v), observed);
  assert.equal(read(file), normalized);
  const malformedLines = [];
  normalized.trimEnd().split("\n").forEach((line, i) => {
    try { JSON.parse(line); } catch { malformedLines.push(i + 1); }
  });
  assert.deepEqual(malformedLines, scenario === "broken" ? [3] : []);
  files.set(scenario + ".jsonl", normalized);
  const report = { writerContext: context(writer), malformedLines, ...observed };
  if (scenario.startsWith("tool-") && scenario !== "tool-compact") {
    const model = { id: "demo", provider: "example", api: "openai-completions", input: ["text"] };
    const messages = open().buildSessionContext().messages;
    // Run Pi's own offline message transform. Do not send a provider request.
    report.transformedResults = transformMessages(messages, model)
      .filter(m => m.role === "toolResult").map(m => ({ content: m.content, isError: m.isError }));
  }
  return report;
}

try {
  const SessionManager = await loadPi();
  const cases = {};
  for (const name of scenarios) {
    cases[name] = exercise(SessionManager, name);
  }
  assert.deepEqual(cases.split.context, ["base", "B1"]);
  assert.deepEqual(cases.split.leafPaths, [["00000001", "00000002", "00000003"], ["00000001", "00000004"]]);
  assert.deepEqual(cases.linear.context, ["base", "A1", "A2", "B1"]);
  assert.deepEqual(cases.linear.leafPaths, [["00000001", "00000002", "00000003", "00000004"]]);
  assert.deepEqual(cases.broken.context, ["next"]);
  assert.deepEqual(cases.broken.unresolvedParents, ["00000002"]);
  assert.deepEqual(cases.metadata.context, ["base"]);
  assert.deepEqual(cases.compact.context, ["summary", "A1"]);
  assert.deepEqual(cases.compact.contextEntries, ["00000003", "00000002"]);
  assert.deepEqual(cases["tool-branch"].context, ["base", request().content, "continue"]);
  assert.deepEqual(cases["tool-branch"].leafPaths, [["00000001", "00000002", "00000003"],
    ["00000001", "00000002", "00000004"]]);
  assert.deepEqual(cases["tool-missing"].context, cases["tool-branch"].context);
  assert.deepEqual(cases["tool-kept"].context, ["base", request().content, result().content, "continue"]);
  assert.deepEqual(cases["tool-compact"].context, ["summary", "continue"]);
  assert.deepEqual(cases["tool-compact"].contextEntries, ["00000005", "00000004"]);
  for (const name of ["tool-branch", "tool-missing"]) {
    assert.deepEqual(cases[name].transformedResults,
      [{ content: [{ type: "text", text: "No result provided" }], isError: true }]);
  }
  assert.deepEqual(cases["tool-kept"].transformedResults, [{ content: result().content, isError: false }]);
  files.set("results.json", JSON.stringify({ version, revision, source, sha256LF: hash,
    transformSource, transformSha256LF: transformHash, cases }, null, 2) + "\n");
  for (const [name, data] of files) {
    const path = join(import.meta.dirname, name);
    if (mode === "--write") fs.writeFileSync(path, data, { flag: "wx" });
    else assert.equal(read(path), data, name + " changed");
  }
  console.log("Verified " + scenarios.length + " synthetic histories with Pi " + version + " and Node " + process.version);
} finally {
  // Delete only files created by this test in its own directory.
  for (const name of scenarios) {
    fs.rmSync(join(root, name + ".jsonl"), { force: true });
  }
  fs.rmdirSync(root);
}
