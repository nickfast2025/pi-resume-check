import checker from '../../check.cjs';
export const inspectBranch = checker.inspectLoaded;

export function sample(scenario = 'demo') {
  if (scenario === 'demo tools') {
    return inspectBranch([
      {id:'1',parentId:null,type:'message',message:{role:'user'}},
      {id:'2',parentId:'1',type:'message',message:{role:'assistant',
        content:[{type:'toolCall',id:'example'}]}},
      {id:'3',parentId:'2',type:'message',message:{role:'toolResult',toolCallId:'example'}},
      {id:'4',parentId:'2',type:'message',message:{role:'user'}}
    ], '4');
  }
  const entries = Array.from({length:275}, (_,i) => ({
    id:String(i+1), parentId:i ? String(i) : null, type:'message',
    message:{role:i%2 ? 'assistant' : 'user'}
  }));
  entries.push({id:'276',parentId:'14',type:'session_info'});
  return inspectBranch(entries, '276');
}
