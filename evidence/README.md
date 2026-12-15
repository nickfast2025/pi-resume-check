# Pi 会话重开后看到了什么

九份文件全部由脚本合成。脚本用 Pi `SessionManager` 在临时目录写入并重新打开文件。[压缩对照实验](https://nickfast2025.github.io/pi-resume-check/zh/after-compaction/)使用 `contextEntries` 记录 `buildContextEntries()` 的返回顺序。分支实验在同一个 Node 进程中使用两个独立实例，控制写入顺序。[结果](results.json)中 `branch` 是重开后的分支，`leafPaths` 是每个叶子回溯得到的路径，`context` 摘录 `buildSessionContext().messages` 的内容和摘要。没有向模型发送请求。

| 样本 | 写入条件 | 重开后可见内容 |
| --- | --- | --- |
| [split.jsonl](split.jsonl) | A 在 base 后写 A1、A2。B 沿旧指针 base 写 B1 | base、B1。A1 和 A2 仍在另一支 |
| [linear.jsonl](linear.jsonl) | B 写入前重开文件，读到 A2 | base、A1、A2、B1 |
| [metadata.jsonl](metadata.jsonl) | B 沿旧指针只追加一次模型切换 | 仅 base。另一支仍有 A1、A2 |
| [broken.jsonl](broken.jsonl) | 一次追加写入前 12 字节后模拟 ENOSPC，同一实例继续写 retry、next | 内存曾有 base、retry、next。重开只见 next。第 3 行故意损坏，next 的父节点 00000002 无法解析 |
| [compact.jsonl](compact.jsonl) | 正常写入摘要并指定从 A1 开始保留 | summary、A1。原始分支完整 |
| [tool-branch.jsonl](tool-branch.jsonl) | 第 3 行发起调用。第 4 行保存结果，另一实例仍从第 3 行续写 | base、调用、continue。第 4 行在另一条分支上 |
| [tool-missing.jsonl](tool-missing.jsonl) | 第 3 行发起同样的调用，未写入结果 | base、调用、continue。文件里没有对应的结果 |
| [tool-kept.jsonl](tool-kept.jsonl) | 写入结果后重新加载，再追加后续提问 | base、调用、结果、continue |
| [tool-compact.jsonl](tool-compact.jsonl) | 在上例后追加摘要，指定从第 5 行开始保留 | summary、continue。第 4 行仍在当前路径上，早于保留起点 |

分支场景参考 [Pi #11684](https://github.com/earendil-works/pi/issues/11684) 和 [#12266](https://github.com/earendil-works/pi/issues/12266)。实验控制了两次写入的顺序，无法用它判定实际分叉是人为选择还是意外。断链参考 [#11460](https://github.com/earendil-works/pi/issues/11460) 中的父记录缺失，测试只模拟文件追加中断，未验证内置工具列表。压缩直接写入合成摘要。未启动两个终端，未调用模型，未读取个人会话。

## 两个不同的文件为什么有同一句提示

[公报 Q001](https://nickfast2025.github.io/ai-agent-recovery-bulletin/editions/001/index.html#Q001) 以及 [Pi #7053](https://github.com/earendil-works/pi/issues/7053)、[#12463](https://github.com/earendil-works/pi/issues/12463) 提出了工具结果能否保留的问题。这组实验只控制写入内容和顺序，不触发真实工具、中断或模型调用。

将前三个工具样本重开的消息传给 Pi 的 [`transformMessages`](https://github.com/earendil-works/pi/blob/97979de7faac6c3bd1b60c3fcd940f05dfab31b9/packages/ai/src/api/transform-messages.ts#L179-L254)。结果保存在另一分支和没有匹配结果时，`transformedResults` 都是合成错误 `No result provided`。在正常续写的对照组，转换后保留原有的 `demo result`。因此需要回看原始文件的父节点关系，不能仅靠错误文本断定结果是否落盘。[逐行对照](https://nickfast2025.github.io/pi-resume-check/zh/missing-tool-result/) · [English guide](https://nickfast2025.github.io/pi-resume-check/missing-tool-result/)

## 复跑

实测 Node 24.19.0、Pi 1.10.0，[源码固定为 97979de7](https://github.com/earendil-works/pi/blob/97979de7faac6c3bd1b60c3fcd940f05dfab31b9/packages/coding-agent/src/core/session-manager.ts)。准备好该提交的源码及其工作区依赖后，在本目录运行下列命令，最后一个路径替换为实际的 Pi 源码目录。

```sh
node capture.mjs /path/to/pi
```

脚本校验 Pi 版本和模块哈希。它先在临时目录生成并重开每个原始样本，统一记录编号和时间后再次读取，检查两次观测完全相同，最后与随附文件比较。默认不会改写归档。若要另存一套样本，可将 [capture.mjs](capture.mjs) 复制到空目录，再加 `--write` 运行。该模式仅在脚本旁新建文件，遇到同名文件会停止。
