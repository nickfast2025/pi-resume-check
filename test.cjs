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
  ["tool-branch","branch",3,3],["tool-missing","linear",3,3],
  ["tool-kept","linear",3,3],["tool-compact","compacted",3,3],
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

const sample = name => inspectPi(readFileSync(join(dir,name+".jsonl"),"utf8"));
test("Pi fixture pair: identical reopened context, different evidence on disk",()=>{
  const saved=sample("tool-branch"), missing=sample("tool-missing");
  const {cases}=require("./evidence/results.json");
  assert.deepEqual(cases["tool-branch"].context, cases["tool-missing"].context);
  assert.deepEqual(saved.toolResults,{total:1,current:0,offPath:1,offPathLines:[4],unkeyed:0});
  assert.equal(saved.toolCalls.offPathOnly,1);
  assert.deepEqual(saved.toolCalls.offPathOnlyLines,[3]);
  assert.equal(missing.toolResults.total,0);
  assert.equal(missing.toolCalls.unmatched,1);
  assert.deepEqual(missing.toolCalls.unmatchedLines,[3]);
});
test("on-path matching precedes compaction, keeping the original boundary",()=>{
  const kept=sample("tool-kept"), compact=sample("tool-compact");
  assert.deepEqual(kept.toolCalls,compact.toolCalls);
  assert.equal(kept.toolCalls.matched,1);
  assert.equal(kept.retention,null);
  assert.deepEqual(compact.retention,{firstKeptLine:5,summaryBlank:false,chatBefore:2,chatLines:[2,3],
    toolResultsBefore:1,toolResultLines:[4]});
  assert.equal(compact.compactionLine,6);
  assert.equal(compact.toolResults.current,1);
});
const call=(id,parentId,...keys)=>JSON.stringify({type:"message", id, parentId,
  message:{role:"assistant",content:keys.map(key=>({type:"toolCall",id:key,name:"private-tool",arguments:{x:"secret-input"}}))}});
const result=(id,parentId,key)=>JSON.stringify({type:"message",id,parentId,
  message:{role:"toolResult",toolCallId:key,isError:true,toolName:"private-tool",content:[{type:"text",text:"secret-output"}]}});
const run=(...rows)=>inspectPi([header,...rows].join("\n"));
const compactRow=(id,parentId,keep)=>JSON.stringify({type:"compaction",id,parentId,firstKeptEntryId:keep,summary:"secret-summary"});
test("a parallel batch can have results here, elsewhere, unmatched and ambiguous on one call line",()=>{
  const r=run(call("request",null,"private-key","side","pending-1","pending-2",""),
    result("fork","request","side"),result("reply","request","private-key"),entry("continue","reply"));
  assert.deepEqual(r.toolCalls,{current:5,matched:1,offPathOnly:1,unmatched:2,ambiguous:1,
    offPathOnlyLines:[2],unmatchedLines:[2],ambiguousLines:[2]});
  assert.deepEqual(r.toolResults,{total:2,current:1,offPath:1,offPathLines:[3],unkeyed:0});
  assert.doesNotMatch(JSON.stringify(r),/private|secret|request|reply|pending|continue|fork/);
});
test("do not pair duplicate identifiers, an earlier result, or an unrelated branch",()=>{
  const one=call("one",null,"key");
  for(const rows of [
    [one,result("a","one","key"),result("b","a","key")],
    [one,call("two",null,"key"),result("b","two","key")],
    [result("r",null,"key"),call("later","r","key")],
    [one,result("r",null,"key"),entry("last","one")],
  ]){
    const r=run(...rows);
    assert.equal(r.toolCalls.ambiguous,1);
    assert.equal(r.toolCalls.offPathOnly+r.toolCalls.unmatched+r.toolCalls.matched,0);
  }
});
test("blank IDs, unrelated content and an off-path call are not positive matches",()=>{
  const r=run(call("old",null,"old"),call("a",null,"  ",null,"active"),result("b","a",undefined),
    JSON.stringify({type:"message",id:"c",parentId:"b",message:{role:"user",content:[{type:"toolCall",id:"ignore"}]}}));
  assert.equal(r.toolResults.unkeyed,1);
  assert.equal(r.toolCalls.current,3);
  assert.equal(r.toolCalls.ambiguous,2);
  assert.equal(r.toolCalls.unmatched,1);
});
test("damage blocks call matching and boundary interpretation",()=>{
  for(const row of ["{",entry("orphan","missing"),compactRow("c","tool","missing")]){
    const r=run(call("one",null,"key"),result("tool","one","key"),row);
    assert.equal(r.status,"damaged");
    assert.equal(r.toolResults.total,1);
    assert.equal(r.toolCalls,null);
    assert.equal(r.retention,null);
  }
});
test("latest on-path keep boundary excludes siblings, includes the kept row, and accepts self",()=>{
  const rows=[call("a",null,"x"),result("tool","a","x"),compactRow("c","tool","tool"),
    compactRow("side","tool","side"),entry("go","c")];
  assert.equal(run(...rows).retention.toolResultsBefore,0);
  const r=run(...rows,compactRow("d","go","d"));
  assert.equal(r.retention.firstKeptLine,7);
  assert.equal(r.retention.chatBefore,2);
  assert.deepEqual(r.retention.toolResultLines,[3]);
});
test("bound line lists while retaining counts and physical line numbers",()=>{
  const rows=Array.from({length:16},(_,i)=>call("c"+i,i?"c"+(i-1):null,"id"+i));
  const r=run("",...rows);
  assert.equal(r.toolCalls.unmatched,16);
  assert.deepEqual(r.toolCalls.unmatchedLines,Array.from({length:12},(_,i)=>i+7));
});
test("flag a blank latest summary independently of structure, without returning its text",()=>{
  const c=compactRow("c","x","c");
  for(const content of ["","   ","\t\n","keep-private"]){
    const row={...JSON.parse(c),summary:content};
    const r=run(entry("x",null),JSON.stringify(row));
    assert.equal(r.status,"compacted");
    assert.equal(r.retention.summaryBlank,!content.trim());
    assert.deepEqual(r.retention.chatLines,[2]);
    assert.doesNotMatch(JSON.stringify(r),/keep-private/);
  }
});
test("multiple compactions use only the latest keep point on this branch",()=>{
  const a=JSON.parse(compactRow("a","x","x"));a.summary="";
  const r=run(entry("x",null),JSON.stringify(a),entry("tail","a"),compactRow("b","tail","tail"));
  assert.deepEqual(r.retention.chatLines,[2]);
  assert.equal(r.retention.firstKeptLine,4);
  assert.equal(r.retention.summaryBlank,false);
});
test("the bundled skill and both offline checkers use the same inspection code",()=>{
  const read=rel=>readFileSync(join(__dirname,rel),"utf8").replaceAll("\r\n","\n");
  const source=read("check.cjs");
  assert.equal(read(".agents/skills/pi-resume-check/scripts/check.cjs"),source);
  for(const locale of ["","zh/"]){
    const html=read(locale+"index.html");
    assert.ok(html.includes(source.split("if (typeof module !==")[0]));
    assert.match(html,/connect-src 'none'/);
    assert.doesNotMatch(html,/<script[^>]+src=|<iframe|<form |<img /i);
    const data=JSON.parse(html.match(/const samples=(.+);/)[1]);
    const buttons=Array.from(html.matchAll(/data-case="([^"]+)"/g),m=>m[1]);
    assert.deepEqual(buttons.sort(),Object.keys(data).sort());
    for(const key of buttons)assert.equal(data[key],read("evidence/"+key+".jsonl"));
  }
});
test("public sample links and article anchors resolve in each locale without a script",()=>{
  const base="https://nickfast2025.github.io/pi-resume-check/";
  const sitemap=readFileSync(join(__dirname,"sitemap.xml"),"utf8");
  const pages=new Map();
  for(const locale of ["","zh/"]){
    for(const page of ["","missing-tool-result/","after-compaction/"]){
      const url=base+locale+page;
      const html=readFileSync(join(__dirname,locale,page,"index.html"),"utf8");
      assert.ok(sitemap.includes("<loc>"+url+"</loc>"),url);
      assert.ok(html.includes('<link rel="canonical" href="'+url+'">'));
      assert.doesNotMatch(html,/\{\{\w+\}\}|\[\[.*?\|\|.*?\]\]/);
      assert.match(html,/firstKeptEntryId|toolCallId/);
      if(page)assert.doesNotMatch(html,/<script/i);
      pages.set(url,html);
    }
  }
  for(const [source,html] of pages){
    for(const [,href] of html.matchAll(/<a [^>]*href="([^"]+)"/g)){
      const url=new URL(href,source);
      const fragment=url.hash.slice(1);
      url.hash="";
      if(!url.href.startsWith(base))continue;
      assert.ok(pages.has(url.href),source+" links to "+href);
      if(fragment)assert.ok(pages.get(url.href).includes('id="'+fragment+'"'),source+" #"+fragment);
    }
  }
});
