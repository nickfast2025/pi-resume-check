# Pi Resume Check

[中文指南](README.zh-CN.md) · [Try the browser demo](https://nickfast2025.github.io/pi-resume-check/) · [Download offline HTML](https://github.com/nickfast2025/pi-resume-check/releases/latest/download/pi-resume-check.html) · [Codex skill](#ask-codex-to-check-a-pi-file)

**Pi Coding Agent session history missing after `pi --resume`?** If the conversation opens on an empty branch or a tool result disappears after an interruption, the data may still be in your JSONL file. Pi Resume Check traces the last branch, compares tool calls with saved results and flags broken links and compaction boundaries.

The free offline checker runs in a browser or Node.js without installation. Try eight synthetic examples or inspect a copy locally. Reports omit message text, paths, arguments and IDs.

### Inside Pi Web and Pi

**Pi reopened with 14 of 275 messages. Where did the other 261 go?** Try `/resume-check demo` in the [optional Pi extension](extensions/resume-check/README.md). The example uses synthetic data. Run `/resume-check demo tools` to see how a tool result can be outside the selected path even when every chat message is present.

From the parent of a local checkout, try `pi -e ./pi-resume-check` for one session. In Pi Web, add the checkout folder in **Settings → Plugins**. Run `/resume-check` to inspect the loaded path. The offline checker follows the last readable entry on disk, so the two views can differ. Neither switches branches or retries tools.

[![Pi Web showing 14 chat messages on the selected path and 261 elsewhere in a synthetic session](evidence/pi-web-en.png)](extensions/resume-check/README.md)

### Offline checks

[Pi 重启后聊天记录不见了？](https://nickfast2025.github.io/pi-resume-check/zh/#empty-branch) · [中断后工具结果丢失，怎么查另一条分支？](https://nickfast2025.github.io/pi-resume-check/zh/missing-tool-result/)

| What happened? | Check first |
| --- | --- |
| [Only the last few messages appear after restart](https://nickfast2025.github.io/pi-resume-check/#split) | Check the session file with `/session`. Compare `offPathLines` with earlier replies in `/tree`. |
| [I saw a tool finish, then got “No result provided”](https://nickfast2025.github.io/pi-resume-check/missing-tool-result/) | A result can be saved on another branch or lack a matching row. Verify external state before retrying. |
| [The message is in the JSONL but missing from context](https://nickfast2025.github.io/pi-resume-check/after-compaction/) | Compare its line with `retention.firstKeptLine` after compaction. |
| [Disk full, ENOSPC or orphan parentId](https://nickfast2025.github.io/pi-resume-check/#broken-parent) | Preserve the original. Compare malformed lines and missing parents with a backup before navigating. |

[![Pi Resume Check shows two messages outside the current branch in a four-message example](evidence/demo-en.png)](https://nickfast2025.github.io/pi-resume-check/)

## Find the missing conversation

1. **Back up the file before reopening it.** If the session is already open, use `/session` to identify the file. Stop writes from all instances and copy the JSONL. The default folder is `~/.pi/agent/sessions/`. A custom session directory can override it.
2. Open the [inspector](https://nickfast2025.github.io/pi-resume-check/) or the downloaded HTML and select **the copy**. Check for damaged records before trying to navigate the history.
3. If the links are intact, use `pi --resume` to choose the right file and `/tree` to move between branches inside it. Select an assistant response to continue from that point. Selecting a user message puts it back in the editor. See [Pi’s session guide](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sessions.md).

## Why does Pi say “No result provided” after resume?

The same message can come from two different files. In [case A](evidence/tool-branch.jsonl), line 4 holds a `toolResult`, but line 5 points back to line 3. In [case B](evidence/tool-missing.jsonl), there is no matching result row anywhere. Pi 1.10.0 reopened both with identical messages. Its offline [message transform](https://github.com/earendil-works/pi/blob/97979de7faac6c3bd1b60c3fcd940f05dfab31b9/packages/ai/src/api/transform-messages.ts#L179-L254) emitted the same synthetic error for both. [Compare the four examples](https://nickfast2025.github.io/pi-resume-check/missing-tool-result/#comparison).

| Field | What a positive count means |
| --- | --- |
| [`toolCalls.offPathOnly`](https://nickfast2025.github.io/pi-resume-check/#tool-branch) | The call is on the last path. Its result is on another branch. Look at `toolResults.offPathLines`. |
| [`toolCalls.unmatched`](https://nickfast2025.github.io/pi-resume-check/#tool-missing) | No saved result shares the call ID. Check the backup and the service’s own records. |
| [`toolCalls.matched`](https://nickfast2025.github.io/pi-resume-check/#tool-kept) | A matching row is on this path before compaction is applied. Even failed or cancelled tools can have result rows. |
| [`retention.toolResultsBefore`](https://nickfast2025.github.io/pi-resume-check/#tool-compact) | Some on-path results precede the latest retained range. They can also count as matched. |

Matching considers top-level `toolCall` blocks in assistant messages on the last path. A result must be a descendant with the same `toolCallId`. Blank call IDs, duplicate IDs or unrelated paths can make a match `ambiguous`. Results with unusable IDs count separately as `toolResults.unkeyed`. Neither a match nor a missing row establishes whether the action ran. **Check the external service before repeating an action.**

This question came from [AI Agent Recovery Bulletin Q001](https://nickfast2025.github.io/ai-agent-recovery-bulletin/editions/001/index.en.html#Q001). Compare the reports in [Pi #7053](https://github.com/earendil-works/pi/issues/7053) and [Pi #12463](https://github.com/earendil-works/pi/issues/12463). The examples isolate file structure without running a tool or reproducing the original interruptions.

## Read the result

| Status | Next step |
| --- | --- |
| `branch` | Check `offPathLines` for chat and `toolResults.offPathLines` for tool results. Either can be off path. Intentional branching and two writers can look alike. |
| `damaged` | Compare the lines with a backup. A truncated JSON line can leave an orphan `parentId`. Counts are partial. The checker sets `toolCalls` and `retention` to `null`. |
| `compacted` | Check the summary and retained turns. An empty or whitespace summary sets `retention.summaryBlank`. Earlier chat rows are listed in `retention.chatLines`. |
| `linear` or `empty` | No off-path chat or result rows and no on-path compaction, or only a header. A linear file may still have unmatched tool calls. Check the selected file and working directory. |

In the [split example](evidence/split.jsonl), two writers start at the same entry. The second writer appends B1 after A1 and A2 have already been saved.

```text
base ─┬─ A1 ─ A2    lines 3 and 4, still on disk
      └─ B1         last entry, Pi reopens here
```

The file has four chat messages. Only two are reachable from B1. This reproduces the pattern reported in [Pi #11684](https://github.com/earendil-works/pi/issues/11684) and [#12266](https://github.com/earendil-works/pi/issues/12266). [Pi #11460](https://github.com/earendil-works/pi/issues/11460) describes a different cause after a disk-full error (`ENOSPC`).

## Run locally with Node.js

From a checkout of this repository, run the example first, then substitute the path to your own copy. No package installation or model key is required.

```sh
node check.cjs evidence/split.jsonl
node check.cjs evidence/tool-branch.jsonl
node check.cjs ./copy.jsonl
```

The CLI writes JSON. Exit code `0` means the structural checks passed, including files with unmatched calls. Code `1` means structural problems were found, and `2` means the file could not be checked. Line lists show up to 12 recent physical lines per group. Structural problems show the first 12.

## Ask Codex to check a Pi file

Optionally install the [Pi Resume Check skill](https://github.com/nickfast2025/pi-resume-check/tree/main/.agents/skills/pi-resume-check) in Codex with this prompt.

```text
$skill-installer Install https://github.com/nickfast2025/pi-resume-check/tree/main/.agents/skills/pi-resume-check
```

Once available, replace the example path with the path to your copy. Keep the transcript out of chat.

```text
$pi-resume-check Check only ./copy.jsonl using the local checker. Explain the JSON result and the next safe step. Do not open the transcript in chat or modify the file.
```

## Scope and verification

Supports one UTF-8 [Pi v3 JSONL file](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/session-format.md) up to 32 MiB and 100,000 entries. `total` counts readable user and assistant messages across the file. `current` counts those reachable from the final entry before compaction is applied. Model input can differ. The checker cannot detect unsaved turns or repair damaged history.

Run `node --test test.cjs` to verify the checker. [Nine synthetic fixtures](evidence/results.json) were tested with Pi 1.10.0 and Node.js 24.19.0, including a controlled sequence of writes by two SessionManager instances in one process. The [capture script](evidence/capture.mjs) records the actual branch, restored context and selected offline transform outputs. This independent checker does not simulate context edits or the final provider request.

Run `node --test test.cjs tests/extension.mjs` for the combined test suite. To rebuild both offline pages and refresh the bundled skill script, run `python build.py` with Python 3.11+. The extension, HTML and CLI share the same analysis code.

[Report a problem](https://github.com/nickfast2025/pi-resume-check/issues/new/choose) with your Pi version, status and counts. Please leave out transcripts, file paths and private details.
