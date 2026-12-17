// Self-contained Pi Web ADR 0008 command card. All dynamic values are text.
export default function panel(card) {
  let zh = String(card.locale).startsWith('zh');
  const root = document.createElement('section');
  card.el.append(root);
  const style = document.createElement('style');
  style.textContent = `
  section.rc {font:14px/1.55 system-ui,"Microsoft YaHei",sans-serif;color:var(--text,#213938);
    font-variant-numeric:tabular-nums;max-width:650px;margin:auto;padding:14px;overflow-wrap:anywhere}
  .rc * {box-sizing:border-box}
  .rc header,.rc footer,.rc .split {display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .rc header {font-weight:700;letter-spacing:-.3px}
  .rc h2 {font-size:21px;line-height:1.28;letter-spacing:-.5px;margin:12px 0}
  .rc p {margin:6px 0 12px}
  .rc small {font-size:12px;opacity:.8}
  .rc button {font:inherit;cursor:pointer;padding:6px 12px;border:1px solid #84a5a660;
    background:transparent;color:inherit;border-radius:8px}
  .rc button:hover {background:#80b0b022}
  .rc button:focus-visible {outline:2px solid #249d90;outline-offset:2px}
  .rc header button {padding:3px 9px;font-size:12px}
  .rc .label {font-size:11px;letter-spacing:1px;opacity:.75;margin-top:22px}
  .rc .bar {overflow:hidden;background:#91a2bb99;border-radius:4px;height:9px;margin:14px 0 9px}
  .rc .bar b {background:#139984;display:block;height:100%}
  .rc .branch {margin:16px 0;padding:1px 0 1px 13px;border-left:3px solid #139984}
  .rc .branch.other {border-color:#91a2bb}
  .rc .note {background:#649e9719;border-radius:10px;padding:13px;margin:14px 0 10px}
  .rc .note p {margin:4px 0}
  .rc footer {margin-top:18px}
  .rc footer button:first-child {background:#08766a;color:white;border:1px solid #08766a}
  `;
  document.head.append(style);
  root.className = 'rc';
  const t = (en,cn) => zh ? cn : en;
  function add(parent,tag,text,cls='') {
    const e=document.createElement(tag);
    e.textContent=text;
    e.className=cls;
    parent.append(e);
    return e;
  }
  function button(parent, text, action) {
    const e=add(parent,'button',text);
    e.type='button';
    e.onclick=action;
  }
  function draw() {
    root.replaceChildren();
    root.lang=zh?'zh-CN':'en';
    const v=card.props;
    const h=add(root,'header','');
    add(h,'span','Pi Resume Check');
    button(h,t('中文','English'),()=>{zh=!zh;draw();});
    add(root,'div',v.demo ? t('SYNTHETIC EXAMPLE','模拟样例') :
        t('CURRENT SESSION  /  SNAPSHOT ','当前会话  /  快照 ')+v.revision,'label');
    const title = {
      infoFork:t('The latest chat is on another branch','最近写入的对话在另一条分支'),
      branch:t('Some messages are outside the active path','部分消息不在当前路径上'),
      earlier:t('More messages follow the selected entry','当前所选节点之后还有对话'),
      separate:t('These two paths have no shared entry','两条路径没有共同节点'),
      toolBranch:t('A tool result is outside the active path','有工具结果不在当前路径上'),
      aligned:t('All loaded chats are on this path','已加载的对话都在当前路径上'),
      empty:t('No entries yet','还没有会话记录'),
      noChat:t('No chat messages yet','暂无对话消息'),
      noLeaf:t('No active branch selected','当前没有选中分支'),
      invalid:t('The branch links are unclear','分支关系无法核实'),
      unsupported:t('This check needs a Pi v3 session','此检查适用于 Pi v3 会话'),
      limit:t('This snapshot exceeds 100,000 entries','快照超出十万条记录的检查上限')
    };
    const tools = v.tools;
    const uncertain = tools && (tools.unmatched || tools.ambiguous);
    add(root,'h2',v.state==='aligned' && uncertain ?
      t('A tool call needs checking','有工具调用需要核对') :
      v.state==='aligned' && v.kept ? t('This path includes a compaction','当前路径有压缩记录') : title[v.state]);
    if (v.chats > 0) {
      if(v.state==='infoFork') add(root,'p',t(
        'Session info at #'+v.infoAt+' follows an earlier path. A rename can leave this pattern. This may be intentional.',
        '会话信息 #'+v.infoAt+' 接在较早的路径上。重命名可能留下这种结构，也可能是主动分叉。'));
      const bar=add(root,'div','','bar');
      add(bar,'b','').style.width=(v.onPath/v.chats*100)+'%';
      const total=add(root,'div','','split');
      add(total,'strong',t(v.onPath+' on this path', '当前路径 '+v.onPath+' 条'));
      add(total,'span',t(v.offPath+' elsewhere','其他路径 '+v.offPath+' 条'));
      add(root,'small',t(v.chats+' user and assistant messages, including history before compaction.',
        '共 '+v.chats+' 条用户和助手消息，含压缩前的历史。'));
      const pos=n=>n===null?t('none','无'):'#'+n;
      const active=add(root,'div','','branch');
      add(active,'strong',t('Active entry ','当前节点 ')+pos(v.tip)+(v.info?' · session_info':''));
      add(active,'div',t('Last chat on this path ','这条路径的最后一条对话 ')+pos(v.lastOnPath));
      if (v.offPath) {
        const alt=add(root,'div','','branch other');
        add(alt,'strong',t('Latest chat elsewhere ','路径外最近写入的对话 ')+pos(v.newestOther));
        add(alt,'div',t('Last shared entry ','最后共同节点 ')+pos(v.common));
      }
    }
    if (tools && (tools.elsewhere || uncertain || tools.matched)) {
      const block=add(root,'div','','branch other');
      add(block,'strong',t('Tool calls on this path','当前路径上的工具调用'));
      add(block,'div',t(tools.matched+' matched here · '+tools.linkedElsewhere+' matched elsewhere',
        '当前路径匹配 '+tools.matched+' 次 · 路径外匹配 '+tools.linkedElsewhere+' 次'));
      if (uncertain) add(block,'div',t(tools.unmatched+' without a result · '+tools.ambiguous+' ambiguous',
        '未找到结果 '+tools.unmatched+' 次 · 无法确认 '+tools.ambiguous+' 次'));
      if (tools.elsewhere) add(block,'div',t('Total tool results outside this path · '+tools.elsewhere,
        '其他路径上共有 '+tools.elsewhere+' 条工具结果。'));
      if (tools.elsewhere || uncertain) add(block,'small',t(
        'A saved result can also record a failure. Verify the actual outcome before retrying.',
        '已保存的结果也可能记录失败。重试前请先核实操作是否已经发生。'));
    }
    if (v.kept) {
      const k=v.kept;
      const block=add(root,'div','','branch');
      add(block,'strong',t('Latest compaction kept entries from #'+k.from,'最近一次压缩从 #'+k.from+' 开始保留记录'));
      add(block,'div',t('Before this boundary · '+k.chatsBefore+' chat messages · '+k.toolsBefore+' tool results',
        '此边界之前有 '+k.chatsBefore+' 条对话和 '+k.toolsBefore+' 条工具结果。'));
    }
    const note=add(root,'div','','note');
    add(note,'strong',t('Next step','建议下一步'));
    add(note,'p',v.demo?t('This example uses synthetic data. Close it and run /resume-check to inspect your loaded session.',
      '这是模拟数据。关闭示例后，运行 /resume-check 检查当前已加载的会话。'):
      v.state==='earlier'?t('The latest off-path chat descends from this entry. Check the selected position in Branches. A new fork may not have been created.',
        '路径外最近的对话是此节点的后续记录。请在分支面板核对选中位置，可能还没有形成新分支。'):
      (v.offPath || tools?.elsewhere)?t('Stop other writers and back up the file. Open Branches in Pi Web to compare paths before continuing. No branch was changed.',
      '先停止其他实例写入并备份，再打开 Pi Web 的分支面板（Branches）核对路径。本工具没有切换分支。'):
      uncertain?t('Check a backup for missing or duplicate tool records.','请在备份中核对缺失或重复的工具记录。'):
      ['empty','noLeaf','noChat'].includes(v.state)?t('Select a session with a conversation, then run the check again.','请选择有对话记录的会话，再重新检查。'):
      v.kept?t('Check the summary before repeating work. Earlier details may only be present in the saved history.',
        '再次操作前先核对摘要。较早的细节可能只保存在历史记录里。'):
      v.state==='aligned'?t('If something is missing, check the selected file and compaction history.','如果仍然缺少消息，请核对所选文件和压缩历史。'):
      t('Check a backup copy with the standalone Pi Resume Check.','请用独立版 Pi Resume Check 核对备份副本。'));
    add(root,'small',t('Only loaded entries are checked. Numbers exclude the header and are not file lines. Recheck reads memory, not disk.',
      '仅检查已加载的记录。编号从首条非文件头记录算起，不代表文件行号。复查只重新读取内存。'));
    const footer=add(root,'footer','');
    if(!v.demo)button(footer,t('Recheck','复查'),()=>card.send({type:'refresh'}));
    button(footer,t('Close','关闭'),()=>card.cancel());
  }
  draw();
  return {update(next){card=next;draw();},dispose(){root.remove();style.remove();}};
}
