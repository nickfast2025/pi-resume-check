import {inspectBranch, sample} from './inspect.js';

export function snapshot(session) {
  try {
    if (session.getHeader()?.version !== 3) return {state:'unsupported'};
    if (session.getEntryCount?.() > 100000) return {state:'limit'};
    return inspectBranch(session.getEntries(), session.getLeafId());
  } catch { return {state:'invalid'}; }
}

function terminal(view, refresh, close) {
  return {
    invalidate() {},
    render(width) {
      const v = view();
      const lines = [
        'Pi Resume Check' + (v.demo ? ' | DEMO' : ' | Loaded snapshot'),
        {
          infoFork:'Session metadata ends a different path from the latest chat.',
          branch:'Some messages are outside the active path.',
          earlier:'The selected entry precedes a later chat on this path.',
          separate:'The latest off-path chat has no shared ancestor with the active path.',
          toolBranch:'A tool result is outside the active path.',
          aligned:v.tools?.unmatched || v.tools?.ambiguous ? 'A tool call needs checking.' :
            v.kept ? 'This path includes a compaction.' : 'All loaded chat messages are on this path.',
          limit:'Over 100,000 entries. This session was not checked.',
          invalid:'Cannot verify the loaded chain. Inspect a backup copy.',
          unsupported:'A Pi v3 session header is required.',
          noChat:'No chat messages in this snapshot.', noLeaf:'No active branch.', empty:'No entries yet.'
        }[v.state]
      ];
      if (v.chats !== undefined) {
        lines.push('Chat messages: '+v.onPath+' on path / '+v.chats+' loaded. Elsewhere: '+v.offPath,
          'Active entry #'+v.tip+' | Last chat on path: '+(v.lastOnPath ?? 'none'));
        if (v.offPath) lines.push('Latest chat elsewhere: #'+v.newestOther+' | Common entry: '+(v.common ?? 'none'));
        const t = v.tools;
        if (t.elsewhere || t.unmatched || t.ambiguous || t.matched) {
          lines.push('Tool results elsewhere: '+t.elsewhere+' | Linked to calls here: '+t.linkedElsewhere,
            'Calls matched here: '+t.matched+' | Missing result: '+t.unmatched+' | Unclear: '+t.ambiguous);
          if (t.elsewhere || t.unmatched || t.ambiguous)
            lines.push('Verify the actual outcome before retrying any action.');
        }
        if (v.kept) lines.push('Before compaction boundary #'+v.kept.from+': '+v.kept.chatsBefore+
          ' chats and '+v.kept.toolsBefore+' tool results.');
        if (!v.demo && (v.offPath || t.elsewhere)) lines.push('Back up first. Compare paths in /tree.');
        lines.push('Entry numbers exclude the header. No disk or context check.');
        if (v.demo) lines.push('Synthetic example. Run /resume-check to check this session.');
      }
      if (close) lines.push('R refresh | Q close');
      return lines.flatMap(line => line.match(new RegExp('.{1,'+Math.max(1,Math.min(500,width))+'}', 'g')) || []);
    },
    handleInput(key) {
      if (key === 'r' || key === 'R') refresh();
      if (['q','Q','\x1b','\r'].includes(key)) close();
    }
  };
}

export default function extension(pi) {
  let showing = false;
  pi.registerCommand('resume-check', {
    description:'Inspect the loaded branch and tool results. Try demo or demo tools.',
    handler: async (args,ctx) => {
      const arg = (args || '').trim();
      if (!['','demo','demo tools'].includes(arg)) return ctx.ui.notify('Use /resume-check, /resume-check demo or /resume-check demo tools', 'warning');
      if (showing) return ctx.ui.notify('Close the current Resume Check panel first.', 'info');
      const demo = !!arg;
      let revision = 0;
      const read = () => ({...(demo ? sample(arg) : snapshot(ctx.sessionManager)),demo,revision:++revision});
      let view = read();
      if (ctx.hasUI === false || (ctx.mode && ctx.mode !== 'tui') || typeof ctx.ui.custom !== 'function') {
        ctx.ui.notify(terminal(() => view).render(80).join('\n'), 'info');
        return;
      }
      showing = true;
      try {
        await ctx.ui.custom((tui, _theme, _keys, done) => {
          const refresh = () => { view = read(); tui.requestRender(); };
          pi.events.emit('pi-web/v1/claim-ui', {
            // Registered Pi packages resolve web cards from the package root.
            entry:'./extensions/resume-check/web/card.js', placement:'panel', props:() => view,
            onMessage: message => { if (message?.type === 'refresh') refresh(); }
          });
          return terminal(() => view, refresh, () => done(undefined));
        });
      } finally { showing = false; }
    }
  });
}
