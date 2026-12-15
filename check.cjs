/* Read-only Pi JSONL branch inspection. Only structural metadata leaves inspectPi. */
"use strict";

const MAX_BYTES = 32 * 1024 * 1024;
const limit = 100000;
const lastLines = rows => rows.slice(-12).map(row => row.line);
const keyOf = id => typeof id === "string" && id.trim() ? id : null;

// A repeated ID anywhere in the file is ambiguous. Keep only unique locations.
function remember(map, id, row) {
  if (id) map.set(id, map.has(id) ? null : row);
}

// Compare IDs only on disk. A matching row can represent an error or cancellation.
// Never infer whether the action really ran, succeeded, or reached a provider.
function matchCalls(entries, path, calls, results) {
  const counts = {current:0, matched:0, offPathOnly:0, unmatched:0, ambiguous:0};
  const lines = {offPathOnly:new Set(), unmatched:new Set(), ambiguous:new Set()};
  for (const row of entries) {
    if (!row.calls || !path.has(row.line)) continue;
    for (const id of row.calls) {
      counts.current++;
      const result = results.get(id);
      let kind;
      if (!id || calls.get(id) !== row) kind = "ambiguous";
      else if (result === undefined) kind = "unmatched";
      else if (!result?.linked) kind = "ambiguous";
      else kind = path.has(result.line) ? "matched" : "offPathOnly";
      counts[kind]++;
      if (lines[kind]) lines[kind].add(row.line);
    }
  }
  for (const [kind, set] of Object.entries(lines)) counts[kind+"Lines"] = [...set].slice(-12);
  return counts;
}

function inspectPi(text) {
  const entries = [], index = new Map(), errors = [];
  const calls = new Map(), results = new Map();
  const error = (line, reason) => errors.push({line, reason});
  let version, count = 0, start = 0, line = 0;
  while (start < text.length) {
    line++;
    const end = text.indexOf("\n", start);
    const raw = text.slice(start, end < 0 ? text.length : end).trim();
    start = end < 0 ? text.length : end + 1;
    if (!raw) continue;
    if (version && ++count > limit) throw new Error("LIMIT");
    let obj;
    try { obj = JSON.parse(raw); }
    catch {
      if (!version) throw new Error("HEADER");
      error(line, "json"); continue;
    }
    if (!version) {
      if (obj?.type !== "session" || typeof obj.id !== "string" || !obj.id) throw new Error("HEADER");
      if (obj.version !== 3) throw new Error("VERSION");
      version = obj.version;
      continue;
    }
    if (!obj || typeof obj.type !== "string" || !obj.type || obj.type === "session" ||
        typeof obj.id !== "string" || !obj.id ||
        !(obj.parentId === null || (typeof obj.parentId === "string" && obj.parentId))) {
      error(line, "shape"); continue;
    }
    if (index.has(obj.id)) { error(line, "duplicate"); continue; }
    const role = obj.type === "message" ? obj.message?.role : null;
    if (obj.type === "message" && (typeof role !== "string" || !role.trim())) error(line,"shape");
    if (obj.type === "compaction" && typeof obj.summary !== "string") error(line,"shape");
    const node = {line, key:obj.id, parent:obj.parentId, chat:role === "user" || role === "assistant",
      compact:obj.type === "compaction", keep:obj.type === "compaction" ? obj.firstKeptEntryId : null,
      children:[]};
    if (node.compact && typeof obj.summary === "string") node.blank = !obj.summary.trim();
    if (role === "assistant" && Array.isArray(obj.message.content)) {
      for (const block of obj.message.content) {
        if (block?.type !== "toolCall") continue;
        const id = keyOf(block.id);
        (node.calls ??= []).push(id);
        remember(calls, id, node);
      }
    } else if (role === "toolResult") {
      node.tool = true;
      node.resultId = keyOf(obj.message.toolCallId);
      remember(results, node.resultId, node);
    }
    entries.push(node);
    index.set(node.key, node);
  }
  if (!version) throw new Error("HEADER");
  // In an append-only tree the parent must precede the child. Reject cycles/forward links.
  const roots = [];
  for (const row of entries) {
    if (row.parent === null) { roots.push(row); continue; }
    const parent = index.get(row.parent);
    if (!parent) { error(row.line, "missing"); roots.push(row); }
    else if (parent.line >= row.line) { error(row.line, "order"); roots.push(row); }
    else parent.children.push(row);
  }
  // Pi can keep from an ancestor or from the summary itself. Walk each edge once,
  // without recursion, even for a 100k-line chain of compactions.
  const ancestors = new Set(), stack = roots;
  while (stack.length) {
    const row = stack.pop();
    if (ancestors.delete(row.key)) continue;
    ancestors.add(row.key);
    if (row.compact && !ancestors.has(row.keep)) error(row.line, "boundary");
    // A result must descend from its call. An identical ID in a sibling is insufficient.
    if (row.tool) row.linked = ancestors.has(calls.get(row.resultId)?.key);
    stack.push(row);
    for (const child of row.children) stack.push(child);
  }
  const total = entries.filter(x=>x.chat).length;
  const last = entries.at(-1);
  const path = new Set();
  let compact = null, broken = false;
  for (let step=last; step;) {
    path.add(step.line);
    if (!compact && step.compact) compact = step;
    if (step.parent === null) break;
    const parent = index.get(step.parent);
    if (!parent || parent.line >= step.line) { broken = true; break; }
    step = parent;
  }
  const current = entries.filter(x=>x.chat && path.has(x.line)).length;
  const other = entries.filter(x=>x.chat && !path.has(x.line));
  const tools = entries.filter(x=>x.tool);
  const outside = tools.filter(x=>!path.has(x.line));
  const toolResults = {total:tools.length, current:tools.length-outside.length,
    offPath:outside.length, offPathLines:lastLines(outside), unkeyed:tools.filter(x=>!x.resultId).length};
  // On a sound append-only path, line order is also ancestor order. A compaction
  // retaining itself keeps no earlier rows. Do not project damaged histories.
  let retention = null;
  if (!errors.length && compact) {
    const firstKeptLine = index.get(compact.keep).line;
    const before = entries.filter(x=>path.has(x.line) && x.line < firstKeptLine);
    const priorChat = before.filter(x=>x.chat);
    const priorTools = before.filter(x=>x.tool);
    retention = {firstKeptLine, summaryBlank:compact.blank,
      chatBefore:priorChat.length, chatLines:lastLines(priorChat),
      toolResultsBefore:priorTools.length, toolResultLines:lastLines(priorTools)};
  }
  const leaves = entries.filter(x=>!x.children.length).map(x=>x.line);
  // An invalid row can hide a branch. Never interpret damage as a healthy alternate path.
  const status = errors.length ? "damaged" : !entries.length ? "empty" :
    other.length || outside.length ? "branch" : compact ? "compacted" : "linear";
  return {status, version, entries:entries.length, total, current, offPath:other.length,
    lastLine:last?.line ?? null, broken, compactionLine:compact?.line ?? null, retention,
    toolResults, toolCalls:errors.length ? null : matchCalls(entries, path, calls, results),
    leafCount:leaves.length, leafLines:leaves.slice(-12), offPathLines:lastLines(other),
    problems:errors.length, details:errors.sort((a,b)=>a.line-b.line).slice(0,12)};
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {inspectPi,MAX_BYTES};
  if (require.main === module) {
    const fs = require("node:fs");
    try {
      if (process.argv.length!==3) throw new Error("ARG");
      const stat = fs.statSync(process.argv[2]);
      if (!stat.isFile() || stat.size>MAX_BYTES) throw new Error("LIMIT");
      const data = fs.readFileSync(process.argv[2]);
      if (data.length>MAX_BYTES) throw new Error("LIMIT");
      const out = inspectPi(new TextDecoder("utf-8",{fatal:true}).decode(data));
      console.log(JSON.stringify(out,null,2));
      if (out.status==="damaged") process.exitCode=1;
    } catch (error) {
      console.error(["ARG","HEADER","LIMIT","VERSION"].includes(error.message)
        ? error.message : "READ_OR_ENCODING_ERROR");
      console.error("Usage: node check.cjs <copy.jsonl>  (Pi v3, UTF-8, max 32 MiB / 100000 records)");
      process.exitCode=2;
    }
  }
}
