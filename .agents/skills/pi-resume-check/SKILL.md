---
name: pi-resume-check
description: Check a selected Pi Coding Agent v3 JSONL copy for missing chat history after pi --resume, an empty /tree branch, “No result provided” or a missing tool result, compaction, or orphan parentId after ENOSPC. Pi 重启后聊天记录或工具结果不见了。Skip Codex transcripts and non-Pi files.
---

# Pi Resume Check

If a Pi transcript may be damaged, first preserve a copy before reopening it. In an already open Pi session, `/session` identifies the file. If the user needs general guidance, explain how a branch differs from a separate session. For diagnosis use the local copy the user identifies. Keep the transcript private and avoid searching other sessions.

Run the bundled checker with Node.js (tested on Node 24). Resolve the script relative to this skill folder. Pass the selected path as one argument.

```sh
node "<skill directory>/scripts/check.cjs" "<local copy.jsonl>"
```

Use only the resulting counts, line numbers and status for this diagnosis. No raw conversation needs to be loaded into chat. The checker never edits the file. Do not upload, concatenate, or repair the original as part of a check.

- Exit 2 means no result. Explain the input issue. The supported input is a single UTF-8 Pi v3 JSONL copy of at most 32 MiB and 100,000 data records.
- Exit 1 or `damaged` means structural anomalies. Give the affected lines and reasons. Counts can be partial. Stop before interpreting branches, compaction or calls. Compare with a backup.
- For `branch`, distinguish chat counts from `toolResults`. Either can have rows outside the path. Suggest `/tree` to locate a known assistant reply. A file alone cannot establish simultaneous writers.
- For lost tool results, distinguish `toolCalls.offPathOnly`, `unmatched`, `ambiguous` and `matched`. Use their line lists and `toolResults.offPathLines`. An unmatched call has no same-ID result in this copy. A result without a usable ID is counted in `toolResults.unkeyed`. A saved result can record an error or cancellation. Ask the user to verify external state before a retry. Never repeat an action based on a missing result.
- A `compactionLine` marks a summary on the path. Check `retention.firstKeptLine`, `chatBefore` and `toolResultsBefore`. An empty or whitespace summary sets `retention.summaryBlank`. Use `retention.chatLines` to locate earlier turns. Matching uses the path before compaction. Stored rows can differ from model input.
- A `linear` file may still have unmatched calls. For missing history with `linear` or `empty`, confirm the selected file and directory. Never infer complete recovery from a clean parse.

See the [tool result comparison](https://nickfast2025.github.io/pi-resume-check/missing-tool-result/) and [offline samples](https://github.com/nickfast2025/pi-resume-check/tree/main/evidence). No network access is needed for the check.
