---
name: pi-resume-check
description: Diagnose missing Pi Coding Agent messages after pi --resume, an empty /tree branch, compaction, or orphan parentId after ENOSPC. Inspect a chosen Pi v3 JSONL copy locally. 适用于 Pi 恢复后聊天记录不见了、分支丢失、会话断链。Does not inspect Codex chat history.
---

# Pi Resume Check

If a Pi transcript may be damaged, first preserve a copy before reopening it. In an already open Pi session, `/session` identifies the file. If the user needs general guidance, explain how a branch differs from a separate session. For diagnosis use the local copy the user identifies. Keep the transcript private and avoid searching other sessions.

Run the bundled checker with Node.js (tested on Node 24). Resolve the script relative to this skill folder. Pass the selected path as one argument.

```sh
node "<skill directory>/scripts/check.cjs" "<local copy.jsonl>"
```

Use only the resulting counts, line numbers and status for this diagnosis. No raw conversation needs to be loaded into chat. The checker never edits the file. Do not upload, concatenate, or repair the original as part of a check.

- Exit 2 means no result. Explain the input issue. The supported input is a single UTF-8 Pi v3 JSONL copy of at most 32 MiB and 100,000 data records.
- Exit 1 or `damaged` means structural anomalies. Give the affected lines and reasons. An orphan or skipped row may shorten the path. Compare a backup before assuming there is a second intact branch.
- For `branch`, report total and off-path chat counts. Suggest `/tree` in Pi to locate an earlier assistant reply. Branching may be intentional. A file alone does not establish simultaneous writers.
- A `compactionLine` indicates a summary on the path. Stored messages may differ from active model context. For `linear` or `empty`, confirm the working directory and selected file. Never infer complete recovery from a clean parse.

Source and offline samples are at [Pi Resume Check](https://github.com/nickfast2025/pi-resume-check).
