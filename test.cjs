const {test} = require("node:test");
const assert = require("node:assert/strict");
const {inspectPi} = require("./check.cjs");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {spawnSync} = require("node:child_process");

const dir = join(__dirname,"evidence");
for (const [sample,status,total,current] of [
  ["linear","linear",4,4],["split","branch",4,2],["metadata","branch",3,1],
  ["broken","damaged",2,1],["compact","compacted",2,2],
]) test(sample, ()=>{
  const file = join(dir,sample+".jsonl");
  const original = readFileSync(file,"utf8");
  const r=inspectPi(original);
  assert.deepEqual([r.status,r.total,r.current,r.offPath],[status,total,current,total-current]);
  if(sample==="split") assert.deepEqual(r.offPathLines,[3,4]);
  if(sample==="broken") {
    assert.equal(r.broken,true);
    assert.deepEqual(r.details,[{line:3,reason:"json"},{line:4,reason:"missing"}]);
  }
  const result=spawnSync(process.execPath,[join(__dirname,"check.cjs"),file],{encoding:"utf8"});
  assert.equal(result.status,sample==="broken"?1:0);
  assert.deepEqual(JSON.parse(result.stdout), r);
  assert.equal(readFileSync(file,"utf8"),original);
});
const header=JSON.stringify({type:"session",version:3,id:"private-user",cwd:"not-for-output"});
const entry=(id,parentId)=>JSON.stringify({type:"message",id,parentId,message:{role:"user",content:"secret-text"}});
const a=entry("private-id",null);
test("no user text, paths or IDs in report, BOM and CRLF accepted",()=>{
  const r=inspectPi("\ufeff"+header+"\r\n"+a+"\r\n");
  assert.equal(r.total,1);
  assert.doesNotMatch(JSON.stringify(r),/private|not-for-output|secret-text/);
});
test("unknown formats and missing header",()=>{
  assert.throws(()=>inspectPi(header.replace("3","2")),/VERSION/);
  for(const input of ["","{",a,"null"])assert.throws(()=>inspectPi(input),/HEADER/);
  assert.equal(inspectPi(header).status,"empty");
});
test("repeated IDs, missing parent, cycle, malformed line cannot get a clean result",()=>{
  for(const rows of [[a,a],[entry("a","unknown")],[entry("a","b"),entry("b","a")],[a,"{"],[a,"[]"]])
    assert.equal(inspectPi([header,...rows].join("\n")).status,"damaged");
});
test("count nonblank records even when JSON parsing fails",()=>{
  assert.equal(inspectPi(header+"\n"+"\n".repeat(100003)+a).total,1);
  assert.throws(()=>inspectPi(header+"\n"+"{}\n".repeat(100000)+"{"), /LIMIT/);
});
test("recognize system messages while rejecting missing or empty roles",()=>{
  const msg=message=>inspectPi(header+"\n"+JSON.stringify({type:"message",id:"m",parentId:null,message}));
  for (const bad of [null,{}, {role:" "}]) assert.equal(msg(bad).status,"damaged");
  for (const role of ["system","toolResult"]) {
    assert.equal(msg({role}).total,0);
    assert.equal(msg({role}).problems,0);
  }
});
test("compaction must keep from its own path or itself",()=>{
  const run=(boundary,summary="synthetic")=>inspectPi([header,entry("base",null),
    entry("left","base"),entry("right","base"),
    JSON.stringify({type:"compaction",id:"c",parentId:"right",firstKeptEntryId:boundary,summary})
  ].join("\n"));
  for(const id of ["c","base","right"]) assert.equal(run(id).problems,0);
  for(const id of [null,"left","gone"]) assert.equal(run(id).details[0].reason,"boundary");
  assert.equal(run("c",null).status,"damaged");
});
test("a deep valid tree does not overflow the call stack",()=>{
  const chain = Array.from({length:100000},(_,i)=>entry(String(i), i ? String(i-1) : null));
  const text=header+"\n"+chain.join("\n");
  assert.equal(inspectPi(text).current,100000);
  assert.throws(()=>inspectPi(text+"\n"+a),/LIMIT/);
});
