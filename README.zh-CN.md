# Pi Resume Check · Pi 会话检查器

[English](README.md) · [直接试用](https://nickfast2025.github.io/pi-resume-check/zh/) · [下载中文离线单页](https://github.com/nickfast2025/pi-resume-check/releases/latest/download/pi-resume-check-zh.html)

**Pi Coding Agent 执行 `pi --resume` 后，聊天记录不见了？** 如果重开会话只剩最后几条消息，甚至是一条空分支，原来的对话可能还在同一个 JSONL 文件里。这个工具沿父记录查找路径，帮你判断是否切换了分支、记录是否断链、是否发生过上下文压缩。

可以先试四个内置样例，无需提供自己的文件。检查器免费，在浏览器或本机 Node.js 中运行，不上传文件、不展示消息正文、不改写记录。

[![分支检查样例，四条消息中有两条在当前路径之外](evidence/demo-zh.png)](https://nickfast2025.github.io/pi-resume-check/zh/)

## 怎么找回原来的对话

1. **重新打开可疑文件前，先备份。** 如果会话已打开，可用 `/session` 确认文件位置。停止所有实例向该文件写入，复制对应的 JSONL。默认目录为 `~/.pi/agent/sessions/`，自定义目录以实际设置为准。
2. 打开[在线检查页](https://nickfast2025.github.io/pi-resume-check/zh/)或下载的离线单页，选择**文件副本**。先排查损坏的记录，再考虑切换分支。
3. 如果记录结构完整，用 `pi --resume` 选中目标文件，再用 `/tree` 查看文件内的其他分支。选择一条助手回复可以从该处继续。选择用户消息会把原文放回编辑器。详见 [Pi 会话指南](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sessions.md)。

## 检查结果怎么看

| 状态 | 下一步 |
| --- | --- |
| `branch` 有分支外消息 | 在副本中查看 `offPathLines` 列出的行号，用 `/tree` 找对应的对话。主动切换分支和两个实例从旧位置写入，都可能留下这种记录。 |
| `damaged` 记录异常 | 对照备份核查异常行。截断的 JSON 可能使下一条记录找不到 `parentId` 指向的父节点。此时计数可能不全，请保留原件。 |
| `compacted` 发生过压缩 | 查看摘要和保留的消息范围，原文可能仍在磁盘上。 |
| `linear` 或 `empty` | 可读取的对话都在末条记录所在的路径上，或文件只有会话头。再检查工作目录和其他会话文件。 |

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
node check.cjs ./copy.jsonl
```

命令行输出 JSON。退出码 `0` 表示所检结构正常，`1` 表示发现结构异常，`2` 表示无法检查。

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

运行 `node --test test.cjs` 验证检查器。我们用 Pi 1.10.0 和 Node.js 24.19.0 验证了[五组合成样本](evidence/README.md)，其中包括同一进程内两个 SessionManager 实例按固定顺序写入的实验。[采集脚本](evidence/capture.mjs)记录了重开后的分支和上下文。

使用 Python 3.11+ 运行 `python build.py` 可重新生成中英文离线页面并同步技能脚本。网页和命令行共用相同的检查逻辑。

[反馈问题](https://github.com/nickfast2025/pi-resume-check/issues/new/choose)时请只提供 Pi 版本、结果类型和计数，避免附上原始会话、文件路径或私人信息。
