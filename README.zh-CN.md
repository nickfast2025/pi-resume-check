# Pi Resume Check · Pi 会话检查器

[English](README.md) · [直接试用](https://nickfast2025.github.io/pi-resume-check/zh/) · [下载中文离线单页](https://github.com/nickfast2025/pi-resume-check/releases/latest/download/pi-resume-check-zh.html) · [Codex 技能](.agents/skills/pi-resume-check)

**Pi Coding Agent 执行 `pi --resume` 后，聊天记录不见了？** 如果重开会话只剩最后几条消息，甚至是一条空分支，原来的对话可能还在同一个 JSONL 文件里。这个工具沿父记录查找路径，帮你判断是否切换了分支、记录是否断链、是否发生过上下文压缩。

免费试用八个内置样例，或在浏览器和本机 Node.js 中检查自己的副本。无需安装依赖或提供模型密钥。检查器不上传文件、不改写记录，报告中不含消息正文、路径、参数或 ID。

### 在 Pi Web 和 Pi 终端中检查

**重开会话只看到 275 条消息中的 14 条，另外 261 条去哪了？** 加载[可选的 Pi 插件](extensions/resume-check/README.zh-CN.md)后，用 `/resume-check demo` 查看模拟案例。还可以试试 `/resume-check demo tools`，看看为什么所有聊天都在，工具结果却在当前路径之外。

从本地仓库的上一级目录运行 `pi -e ./pi-resume-check` 即可临时试用。在 Pi Web 中，进入 **Settings → Plugins** 添加仓库根目录。运行 `/resume-check` 查看已加载的当前路径。离线版从磁盘中最后一条可读记录回溯，结果可能不同。两者都不会切换分支或重试工具。

[![模拟会话在 Pi Web 中显示当前路径 14 条消息，路径外 261 条](evidence/pi-web-zh.png)](extensions/resume-check/README.zh-CN.md)

### 离线检查

| 遇到的现象 | 先查什么 |
| --- | --- |
| [Pi 重启后聊天记录只剩几条](https://nickfast2025.github.io/pi-resume-check/zh/#split) | 用 `/session` 核对文件，再用 `/tree` 查看原来的分支。 |
| [工具明明跑完了，却提示 No result provided](https://nickfast2025.github.io/pi-resume-check/zh/missing-tool-result/) | 看结果是在另一条分支，还是没有匹配记录。重试前先核对外部执行状态。 |
| [JSONL 有原文，压缩后模型却不记得](https://nickfast2025.github.io/pi-resume-check/zh/after-compaction/) | 将消息行号与 `retention.firstKeptLine` 标出的保留起点比较。 |
| [磁盘写满、ENOSPC 或 parentId 断链](https://nickfast2025.github.io/pi-resume-check/zh/#broken-parent) | 保留原件，先用备份核对损坏行和找不到父节点的行。 |

[![分支检查样例，四条消息中有两条在当前路径之外](evidence/demo-zh.png)](https://nickfast2025.github.io/pi-resume-check/zh/)

## 怎么找回原来的对话

1. **重新打开可疑文件前，先备份。** 如果会话已打开，可用 `/session` 确认文件位置。停止所有实例向该文件写入，复制对应的 JSONL。默认目录为 `~/.pi/agent/sessions/`，自定义目录以实际设置为准。
2. 打开[在线检查页](https://nickfast2025.github.io/pi-resume-check/zh/)或下载的离线单页，选择**文件副本**。先排查损坏的记录，再考虑切换分支。
3. 如果记录结构完整，用 `pi --resume` 选中目标文件，再用 `/tree` 查看文件内的其他分支。选择一条助手回复可以从该处继续。选择用户消息会把原文放回编辑器。详见 [Pi 会话指南](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sessions.md)。

## 工具结果丢了，还是在另一条分支上？

只看 `No result provided` 无法下结论。[样本 A](evidence/tool-branch.jsonl) 在第 4 行保存了 `toolResult`，但第 5 行指向第 3 行，重开时跳过了结果。[样本 B](evidence/tool-missing.jsonl) 整份文件都没有对应的结果。Pi 1.10.0 重开这两份文件后得到相同的上下文，离线运行 [Pi 消息转换函数](https://github.com/earendil-works/pi/blob/97979de7faac6c3bd1b60c3fcd940f05dfab31b9/packages/ai/src/api/transform-messages.ts#L179-L254) 也补出了相同的错误。[逐行比较四种样例](https://nickfast2025.github.io/pi-resume-check/zh/missing-tool-result/#comparison)。

| 有计数的字段 | 如何理解 |
| --- | --- |
| [`toolCalls.offPathOnly`](https://nickfast2025.github.io/pi-resume-check/zh/#tool-branch) | 当前路径有调用，另一条分支才有匹配的结果。查看 `toolResults.offPathLines`。 |
| [`toolCalls.unmatched`](https://nickfast2025.github.io/pi-resume-check/zh/#tool-missing) | 副本中没有相同调用 ID 的结果。检查备份和外部系统的回执。 |
| [`toolCalls.matched`](https://nickfast2025.github.io/pi-resume-check/zh/#tool-kept) | 当前路径上有匹配结果。取消和报错也能留下这种记录。 |
| [`retention.toolResultsBefore`](https://nickfast2025.github.io/pi-resume-check/zh/#tool-compact) | 结果在当前路径上，但早于最近一次压缩的保留起点。它也可能计入上面的匹配数。 |

检查器只看当前路径上助手消息中的顶层 `toolCall`，用调用 ID 和父节点关系匹配后续 `toolResult` 的 `toolCallId`。调用缺少 ID、编号重复或路径无关时，匹配可能记为 `ambiguous`。没有可用 ID 的结果另计入 `toolResults.unkeyed`。单看文件无法断定工具是否执行，**重试前先向外部系统核实**。

这个问题源于[《AI Agent 中断与恢复问题公报》Q001](https://nickfast2025.github.io/ai-agent-recovery-bulletin/editions/001/index.html#Q001)。相关报告见 [Pi #7053](https://github.com/earendil-works/pi/issues/7053) 和 [Pi #12463](https://github.com/earendil-works/pi/issues/12463)。样本只复现文件结构，未执行真实工具，也没有模拟故障的完整时序。

## 检查结果怎么看

| 状态 | 下一步 |
| --- | --- |
| `branch` 有路径外记录 | 分别查看对话的 `offPathLines` 和工具的 `toolResults.offPathLines`。两者只要有一种在路径外，就会提示分支。 |
| `damaged` 记录异常 | 对照备份核查异常行。损坏的 JSON 可能使下一条记录找不到父节点。此时计数可能不全，`toolCalls` 和 `retention` 均为 `null`。 |
| `compacted` 发生过压缩 | 用 `retention.chatLines` 查看保留起点之前的对话行号。`retention.summaryBlank` 提示摘要是否为空。 |
| `linear` 或 `empty` | 未发现路径外的对话和结果，也没有当前路径上的压缩记录，或文件只有会话头。仍可能有未匹配的调用。请确认所选文件和工作目录。 |

[分支样本](evidence/split.jsonl)里，两个实例记住了相同的起点。A 已经写入 A1、A2，B 仍从旧位置追加 B1。

```text
base ─┬─ A1 ─ A2    第 3、4 行，仍在文件里
      └─ B1         末条记录，重开时从这里回溯
```

文件里有四条消息，从 B1 往回只能找到两条。类似的用户报告见 [Pi #11684](https://github.com/earendil-works/pi/issues/11684) 和 [#12266](https://github.com/earendil-works/pi/issues/12266)。另一种原因见 [Pi #11460](https://github.com/earendil-works/pi/issues/11460)，磁盘写满报错 `ENOSPC` 后出现父记录缺失。

## 命令行检查

下载仓库后，在仓库根目录先运行样本，再把第二条命令的路径改为自己的副本路径。无需安装其他包或配置模型密钥。

```sh
node check.cjs evidence/split.jsonl
node check.cjs evidence/tool-branch.jsonl
node check.cjs ./copy.jsonl
```

命令行输出 JSON。退出码 `0` 表示所检结构正常，仍可能有未匹配的调用。退出码 `1` 表示发现结构异常，`2` 表示无法检查。每组行号最多列最后 12 行，结构异常列前 12 处。

## 用 Codex 帮忙判读 Pi 文件

可以把下面这句话发给 Codex，安装 [Pi Resume Check 技能](https://github.com/nickfast2025/pi-resume-check/tree/main/.agents/skills/pi-resume-check)。

```text
$skill-installer 安装 https://github.com/nickfast2025/pi-resume-check/tree/main/.agents/skills/pi-resume-check
```

技能可用后，明确指定自己的一个副本路径。不要把原始对话贴进聊天窗口。

```text
$pi-resume-check 只用本地检查器检查 ./copy.jsonl 这一份副本，解释 JSON 结果和下一步。不要把会话正文读进聊天，不要修改文件。
```

## 范围与验证

支持单个 UTF-8 编码的 [Pi v3 JSONL 文件](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/session-format.md)，上限 32 MiB、10 万条记录。`total` 统计整个文件中能读取的用户和助手消息，`current` 统计从末条记录能追溯到的部分。压缩后模型实际收到的内容可能不同。检查器无法发现从未落盘的消息，也不自动修复文件。

运行 `node --test test.cjs` 验证检查器。我们用 Pi 1.10.0 和 Node.js 24.19.0 验证了[九组合成样本](evidence/README.md)，其中包括同一进程内两个 SessionManager 实例按固定顺序写入的实验。[采集脚本](evidence/capture.mjs)记录了重开后的分支、上下文以及部分样本的离线消息转换结果。检查器不模拟上下文编辑和最终模型请求。

运行 `node --test test.cjs tests/extension.mjs` 可一起验证离线版和插件。使用 Python 3.11+ 运行 `python build.py` 可重新生成中英文离线页面并同步技能脚本。插件、网页和命令行共用相同的分析逻辑。

[反馈问题](https://github.com/nickfast2025/pi-resume-check/issues/new/choose)时请只提供 Pi 版本、结果类型和计数，避免附上原始会话、文件路径或私人信息。
