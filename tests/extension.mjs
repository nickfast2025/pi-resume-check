import test from 'node:test';
import assert from 'node:assert/strict';
import register, {snapshot} from '../extensions/resume-check/index.js';
import {inspectBranch as inspect, sample} from '../extensions/resume-check/inspect.js';
import checker from '../check.cjs';
import {readFileSync} from 'node:fs';

function row(id, parentId, type = 'message', role = 'user') {
  return {id, parentId, type, message: {role}};
}
const branch = [
  row('first',null), row('second','first','message','assistant'),
  row('rename','first','session_info')
];
const manager = {
  getHeader: () => ({version:3}),
  getEntries: () => branch,
  getLeafId: () => 'rename'
};

test('demo reproduces the off-path count and shared entry', () => {
  assert.deepEqual(sample(), {
    state:'infoFork', chats:275, onPath:14, offPath:261, tip:276, info:true, infoAt:276,
    lastOnPath:14, newestOther:275, common:14,
    tools:{elsewhere:0,linkedElsewhere:0,unmatched:0,ambiguous:0,matched:0}, kept:null
  });
});
test('a normal rename preserves both messages', () => {
  const v = inspect([...branch.slice(0,2), row('ok','second','session_info')], 'ok');
  assert.equal(v.state,'aligned');
  assert.equal(v.onPath,2);
  assert.equal(v.offPath,0);
});
test('settings appended at startup keep the metadata clue', () => {
  const v = inspect([...branch, row('m','rename','model_change'),
    row('t','m','thinking_level_change')], 't');
  assert.equal(v.state,'infoFork');
  assert.equal(v.tip,5);
  assert.equal(v.infoAt,3);
  assert.equal(v.common,1);
});
test('an ordinary split and an explicitly selected earlier path are neutral', () => {
  const entries = [...branch, row('fork','rename')];
  assert.equal(inspect(entries,'fork').state,'branch');
  assert.equal(inspect(entries,'rename').state,'earlier');
  assert.equal(inspect(branch,'second').state,'aligned');
});
test('does not look past a compaction to infer a rename', () => {
  assert.equal(inspect([...branch,{...row('c','rename','compaction'),summary:'synthetic',firstKeptEntryId:'first'}],'c').state,'branch');
});
test('counts user and assistant entries, ignores tools, handles disjoint roots', () => {
  const v = inspect([row('a',null),row('b','a','message','toolResult'),
    row('c',null,'message','assistant'),row('d','b','label')], 'd');
  assert.equal(v.chats,2);
  assert.equal(v.onPath,1);
  assert.equal(v.newestOther,3);
  assert.equal(v.common,null);
});
test('broken chains, invalid tips and duplicates are inconclusive', () => {
  for (const entries of [[row('a','a')],[row('a','b'),row('b',null)],
    [row('a',null),row('a',null)],[row('a','missing')],[null]]) {
    assert.deepEqual(inspect(entries,'a'),{state:'invalid'});
  }
  assert.equal(inspect(branch,'missing').state,'invalid');
});
test('empty, unselected, non-chat and oversized sessions have distinct states', () => {
  assert.equal(inspect([],null).state,'empty');
  assert.equal(inspect(branch,null).state,'noLeaf');
  assert.equal(inspect([row('a',null,'model_change')],'a').state,'noChat');
  assert.equal(inspect(new Array(100001),'a').state,'limit');
});
test('an unsupported header or SDK error does not expose the error', () => {
  assert.deepEqual(snapshot({getHeader:()=>({version:4})}),{state:'unsupported'});
  assert.deepEqual(snapshot({getHeader:()=>{throw Error('private');}}),{state:'invalid'});
});
test('message bodies and metadata values stay out of the view', () => {
  const entries = structuredClone(branch);
  const forbid = {get(){throw Error('unexpected content access');}};
  Object.defineProperty(entries[0].message,'content',forbid);
  Object.defineProperty(entries[2],'name',forbid);
  const v = snapshot({...manager,getEntries:()=>entries});
  assert.equal(v.state,'infoFork');
  assert.doesNotMatch(JSON.stringify(v),/first|second|rename/);
});
test('command claims a panel, refreshes, closes, and demo needs no session', async () => {
  let cmd, claim, renders=0, attempt=0;
  register({
    registerCommand(name, spec){ assert.equal(name,'resume-check'); cmd=spec; },
    events:{emit(topic, spec){assert.equal(topic,'pi-web/v1/claim-ui'); claim=spec;}}
  });
  const ui={custom(factory){
    let closed=false;
    const component=factory({requestRender(){renders++;}},null,null,()=>{closed=true;});
    assert.equal(claim.placement,'panel');
    assert.equal(claim.entry,'./extensions/resume-check/web/card.js');
    assert.match(readFileSync(new URL('../'+claim.entry,import.meta.url),'utf8'),/export default function panel/);
    assert.equal(claim.props().chats,attempt ? 275 : 2);
    assert.equal(claim.props().revision,1);
    claim.onMessage({type:'ignore'});
    assert.equal(claim.props().revision,1);
    claim.onMessage({type:'refresh'});
    assert.equal(claim.props().revision,2);
    assert(component.render(24).every(s=>s.length<=24));
    component.handleInput('q');
    assert(closed);
    attempt++;
  }};
  await cmd.handler('',{mode:'tui',sessionManager:manager,ui});
  await cmd.handler('demo',{mode:'tui',ui});
  assert.equal(attempt,2);
  assert.equal(renders,2);
});

for (const name of ['linear','split','metadata','compact','tool-branch','tool-compact','tool-kept','tool-missing','broken']) {
  test('file and loaded graph agree on available evidence for '+name, () => {
    const text=readFileSync(new URL('../evidence/'+name+'.jsonl',import.meta.url),'utf8');
    const report=checker.inspectPi(text);
    // The SDK can omit malformed lines. Compare only records it could read.
    const entries=text.trim().split('\n').slice(1).flatMap(s=>{
      try {return [JSON.parse(s)];} catch {return [];}
    });
    const v=inspect(entries,entries.at(-1).id);
    if (report.status==='damaged') return assert.equal(v.state,'invalid');
    assert.deepEqual([v.chats,v.onPath,v.offPath],[report.total,report.current,report.offPath]);
    const calls=report.toolCalls;
    assert.deepEqual(v.tools,{elsewhere:report.toolResults.offPath,linkedElsewhere:calls.offPathOnly,
      unmatched:calls.unmatched,ambiguous:calls.ambiguous,matched:calls.matched});
    const keep=report.retention;
    assert.deepEqual(v.kept,keep ? {from:keep.firstKeptLine-1,chatsBefore:keep.chatBefore,toolsBefore:keep.toolResultsBefore}:null);
    if (name==='tool-branch') assert.equal(v.state,'toolBranch');
  });
}

test('selecting an ancestor does not prove a fork',()=>{
  const entries=[row('a',null),row('b','a'),row('c','b')];
  const v=inspect(entries,'b');
  assert.equal(v.state,'earlier');
  assert.equal(v.tip,v.common);
  assert.equal(v.offPath,1);
});
test('a separate root does not imply an older rename',()=>{
  const v=inspect([row('a',null),row('b',null,'session_info')],'b');
  assert.equal(v.state,'separate');
  assert.equal(v.common,null);
});
test('invalid shapes, blank IDs and compaction on another branch stop analysis',()=>{
  for (const bad of [row('x','first',''),row('x','first','message',' '),row(' ','first'),
    {...row('x','first','compaction'),summary:'ok',firstKeptEntryId:'second'}]) {
    assert.equal(inspect([...branch,bad],bad.id).state,'invalid');
  }
  assert.equal(snapshot({...manager,getEntryCount:()=>100001,getEntries(){throw Error('too large');}}).state,'limit');
});
test('demo with all chats on path still detects the result outside it',()=>{
  const v=sample('demo tools');
  assert.equal(v.offPath,0);
  assert.equal(v.tools.linkedElsewhere,1);
  assert.equal(v.state,'toolBranch');
});
test('static mode omits keyboard controls',async()=>{
  let command,message;
  register({registerCommand(_,cmd){command=cmd;}});
  await command.handler('demo',{mode:'tui',hasUI:false,ui:{
    custom(){throw Error('unexpected interaction');},notify(line){message=line;}
  }});
  assert.match(message,/275 loaded/);
  assert.doesNotMatch(message,/R refresh|Q close/);
});
test('card payload stays structural on open and refresh',async()=>{
  const secret=()=>{throw Error('private');};
  const input=[row('x',null,'message','assistant'),row('y','x','message','toolResult')];
  input[0].message.content=[{type:'text',get text(){return secret();}},
    {type:'toolCall',id:'private',get arguments(){return secret();}}];
  input[1].message.toolCallId='private';
  Object.defineProperty(input[1].message,'content',{get:secret});
  let command,claim;
  register({registerCommand(_,cmd){command=cmd;},events:{emit(_,opts){claim=opts;}}});
  await command.handler('',{mode:'tui',sessionManager:{...manager,getEntries:()=>input,getLeafId:()=> 'y'},
    ui:{custom(factory){
      factory({requestRender(){}},null,null,()=>{});
      for (const revision of [1,2]) {
        const v=claim.props();
        assert.deepEqual(Object.keys(v).sort(),['state','chats','onPath','offPath','tip','info','infoAt',
          'lastOnPath','newestOther','common','tools','kept','demo','revision'].sort());
        assert.equal(v.revision,revision);
        assert.equal(v.tools.matched,1);
        assert.doesNotMatch(JSON.stringify(v),/private|arguments|content/);
        claim.onMessage({type:'refresh'});
      }
    }}});
});
