# Pi Resume Check

[简体中文](README.zh-CN.md) · [Try the browser demo](https://nickfast2025.github.io/pi-resume-check/) · [Download the offline HTML](https://github.com/nickfast2025/pi-resume-check/releases/latest/download/pi-resume-check.html)

**Pi Coding Agent session history missing after `pi --resume`?** If an old conversation opens on an empty branch or shows only the last few messages, the rest may still be in the same JSONL file. Pi Resume Check traces parent links and flags malformed lines, missing parents and compaction records.

Try four built-in examples without a file of your own. The free checker runs locally in your browser or with Node.js. It never uploads the transcript, prints message text or rewrites the file.

[![Pi Resume Check shows two messages outside the current branch in a four-message example](evidence/demo-en.png)](https://nickfast2025.github.io/pi-resume-check/)

## Find the missing conversation

1. **Back up the file before reopening it.** If the session is already open, use `/session` to identify the file. Stop writes from all instances and copy the JSONL. The default folder is `~/.pi/agent/sessions/`. A custom session directory can override it.
2. Open the [inspector](https://nickfast2025.github.io/pi-resume-check/) or the downloaded HTML and select **the copy**. Check for damaged records before trying to navigate the history.
3. If the links are intact, use `pi --resume` to choose the right file and `/tree` to move between branches inside it. Select an assistant response to continue from that point. Selecting a user message puts it back in the editor. See [Pi’s session guide](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sessions.md).

## Read the result

| Status | Next step |
| --- | --- |
| `branch` | Check the lines in `offPathLines` on your copy. Look for the corresponding turns in `/tree`. Intentional branching and two instances writing from an old position can look alike. |
| `damaged` | Compare the reported lines with a backup. A truncated JSON line can leave an orphan `parentId`. Treat the counts as partial and preserve the original. |
| `compacted` | Check the summary and the retained turns. The original messages may still be on disk. |
| `linear` or `empty` | All readable chat turns are on the final path, or only a header was found. Check the working directory and other session files. |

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
node check.cjs ./copy.jsonl
```

The CLI writes JSON. Exit code `0` means the structural checks passed, `1` means structural problems were found, and `2` means the file could not be checked.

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

Run `node --test test.cjs` to verify the checker. [Five synthetic fixtures](evidence/results.json) were tested with Pi 1.10.0 and Node.js 24.19.0, including a controlled sequence of writes by two SessionManager instances in one process. The [capture script](evidence/capture.mjs) records the actual branch and restored context.

To rebuild both offline pages and refresh the bundled skill script, run `python build.py` with Python 3.11+. The HTML and CLI share the same checker.

[Report a problem](https://github.com/nickfast2025/pi-resume-check/issues/new/choose) with your Pi version, status and counts. Please leave out transcripts, file paths and private details.
