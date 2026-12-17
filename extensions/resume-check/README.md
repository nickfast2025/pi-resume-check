# Pi Resume Check for Pi Web and Pi

[简体中文](README.zh-CN.md) · [Offline checker](https://github.com/nickfast2025/pi-resume-check) · [Pi Web plugin guide](https://github.com/agegr/pi-web/blob/main/docs/extensions.md)

**Where did the rest of my conversation go?** Type `/resume-check` to inspect the selected path, find tool results saved elsewhere and locate the latest compaction boundary.

This independent Pi extension opens a panel in Pi Web and a text view in the Pi terminal. It needs no additional runtime dependencies or model call. Review the source before installing. If you need to preserve a file byte for byte, copy it before opening it in Pi. The host can append settings on startup.

## Try the local package

1. Extract the archive on the machine running Pi Web. Keep the folder containing both `check.cjs` and `extensions/` in a stable location. This folder is the package root.
2. In **Settings → Plugins → Add plugin**, enter its absolute path. Pick **project** in a trusted test project. Pi and Pi Web share package settings.
3. Start a new session or reload an idle one with `/reload`. Use a preset that loads extensions. **Chat only** disables them.
4. Check that `/resume-check` appears in the extension command list. Try one of the examples below before checking a real session.

For a one-time terminal trial from the parent directory, run `pi -e ./pi-resume-check`. Adjust the folder name if needed. For a trusted project's saved configuration, use `pi install --local ./pi-resume-check`. Disable or remove the plugin in **Settings → Plugins**.

| Command | Expected result |
| --- | --- |
| `/resume-check demo` | A synthetic session has 275 chat messages. The selected path contains 14. The remaining 261 are still present. |
| `/resume-check demo tools` | All three chat messages are on the selected path. The tool result is elsewhere. |
| `/resume-check` | Checks the loaded session. In Pi Web, select **Recheck** for another snapshot. In the terminal use **R** to refresh and **Q** to close. |

## Read the evidence

- **Earlier position or separate branch.** The latest off-path message can descend from your selection. A session-info entry on a different path may follow a rename. Neither proves which path you intended. Stop other writers and back up the file before comparing paths in **Branches** or `/tree`.
- **Tool results.** A match requires a unique call and result ID and an ancestor link. A saved result can describe an error. An unmatched call may already have changed external state. Check the actual outcome before retrying.
- **Compaction.** The latest keep point separates earlier records from retained history. Counts cover the loaded graph, including earlier user and assistant messages. They can differ from visible messages and model input.
- **Scope.** The plugin starts at the selected SDK entry. The standalone file checker starts at the last readable file entry. Results can differ. Panel numbers are 1-based positions after the header. They can differ from JSONL line numbers. Recheck reads memory. To diagnose skipped lines or changes on disk, inspect a backup with the offline checker.

The extension accepts up to 100,000 loaded Pi v3 entries. It checks structure and tool identifiers locally. Only counts, positions and fixed state flags go to the card. It never sends message text, tool arguments, paths or session IDs to the card. It makes no external requests, edits no session files and never switches branches or replays tools. Pi Web still handles your session normally.

Tested on Windows with Pi Web 0.22.2, Pi Coding Agent 1.10.0 and Node 24.19.0. The first example is inspired by [Pi Web #943](https://github.com/agegr/pi-web/issues/943). All examples are synthetic.
