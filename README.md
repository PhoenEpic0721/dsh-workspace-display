<div align="center">
  <img src="icon.svg" width="64" height="64" alt="">
  <h1>DSH 工作区显示</h1>
  <p><strong>收起工作区，组头也会显示状态。扫一眼就知道哪个项目在等你。</strong></p>
  <p>DeepSeek Harness 第三方侧栏插件 · Windows · DSH 0.4.0 Alpha 2</p>
  <p><a href="https://github.com/PhoenEpic0721/dsh-workspace-display/actions/workflows/check.yml"><img src="https://github.com/PhoenEpic0721/dsh-workspace-display/actions/workflows/check.yml/badge.svg?branch=main" alt="Build and test"></a></p>
  <p><a href="docs/guide.md">安装和使用</a>　·　<a href="docs/maintenance.md">开发指南</a>　·　<a href="CHANGELOG.md">更新记录</a>　·　<a href="https://github.com/PhoenEpic0721/dsh-workspace-display/issues/new/choose">反馈问题</a></p>
</div>

![同样四个收起的工作区。原版只显示文件夹和名称。开启插件后，组头右侧依次显示等待处理、失败未读、运行中、完成未读。](docs/group-status.png)

*两边截自同一个隔离测试环境，分别使用原版 DSH 工作区组件和插件。右侧文字是图解。全文的工作区和会话名都是虚构的。*

## 为什么做这个插件？

你让几个 Agent 同时干活，把工作区都收起来，腾出地方看手头的对话。过了十分钟才发现，其中一个 Agent 一直在等你批准操作。

原版 DSH 0.4.0 Alpha 2 能在**会话那一行**显示状态。工作区一收起，这些会话就看不见了，工作区名称那一行也没有汇总提示。想知道哪个项目需要你，只好挨个展开看。

装上插件后，收起工作区，看看**组头右侧**就行。比如上图里，「设计工作台」有一个任务还在跑，另一个在等你确认。组头会优先亮起黄色三角，提醒你先看这里。展开后，汇总图标让位给会话数，你可以逐条查看进度。

## 同时有几件事，先显示哪一个？

每个收起的工作区只显示一个图标，按下表从上到下选。把鼠标放在图标上也能看到状态名称。

| 组头右侧 | 发生了什么 |
| --- | --- |
| **黄色三角 · 等待处理** | Agent 等你批准操作、审阅计划或回答问题。 |
| **红色圈叉 · 失败未读** | 任务出错了，你还没看过失败消息。 |
| **蓝色圆弧 · 运行中** | 有任务还在跑。 |
| **蓝色对勾 · 完成未读** | 任务完成了，有新结果等你看。 |

用「按工作区树」分组时，子工作区的状态默认也会传给上级。已经隐藏的分支只在「已隐藏」里提醒你。[了解汇总范围和开关](docs/guide.md#怎么看组头状态)

## 工作区太多，怎么整理？

原版可以给单条会话置顶，也能搜索和归档。这一版还不能把整个工作区置顶，收起后项目名也一直占着一行。插件让你把常用的工作区固定在同级最上面，把暂时不用的整组藏起来。下次恢复时，会话还在原来的组里。

<details>
<summary><strong>看看浅色、深色和「已隐藏」三种视图</strong></summary>

![插件组件在浅色、深色和已隐藏分区中的显示效果](docs/preview.png)

</details>

### 试着把一个项目藏起来

1. 右键点「交互实验室」，打开 **工作区显示 → 隐藏此分支**。也可以直接把工作区拖到「已隐藏」。
2. 左边的「在用」从 5 变成 4，「已隐藏」变成 1。点错了就按工具栏上的 **撤销**。
3. 想拿回来时，点 **已隐藏**，再点工作区右边的 **恢复** 按钮。之前单独藏起来的子工作区会继续隐藏。

![在 DSH 的工作区右键菜单中打开工作区显示，选择隐藏此分支](docs/workspace-menu.png)

<details>
<summary><strong>看隐藏后的效果</strong> · 刷新后仍然是 4 个在用、1 个已隐藏</summary>

![DSH 重载后保留了工作区置顶和隐藏设置](docs/after-hiding.png)

这两张操作示例图沿用 Alpha 1 的独立 DSH 网页测试环境。最上面的「桌面客户端」也保留了图钉。

</details>

## 还有哪些顺手的地方？

| 你想做什么 | 怎么操作 |
| --- | --- |
| 让常用项目排在前面 | 鼠标移到工作区名称上，点图钉。同一层里，它就排在没置顶的项目之前。再点一次取消。 |
| 找到眼前这段对话 | 点顶部的准星。即使所在的工作区已收起或隐藏，也会临时展开到这条会话。 |
| 只查一条旧消息 | 用 DSH 搜索会话正文，结果会分批出现。换关键词会取消上一次搜索。打开结果后，原先隐藏的项目仍归在「已隐藏」里。 |
| 快速收起一长串会话 | 点准星旁的收展按钮。它只管当前分区和筛选范围里的工作区。 |

**隐藏只改变侧栏里显示什么。** 它不会归档会话、移动文件或改变权限。能访问会话的人仍然能搜到它。

## 怎么装？

当前版本 `0.4.0-alpha.2.local.6` 仅适配 Windows 版 [DSH 0.4.0 Alpha 2](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.2)。GitHub 的 **Download ZIP** 下载的是源码，照着[安装指南](docs/guide.md)就能打出 DSH 使用的 `.tgz` 插件包。还在使用 Alpha 1 的话，请用 [Alpha 1 对应的源码](https://github.com/PhoenEpic0721/dsh-workspace-display/tree/edd4ba6a0956dae441bb3144841255a580af88b1)。

已在隔离浏览器里用模拟会话验证四种组头状态、置顶、隐藏、恢复、撤销，以及 Alpha 2 的分批搜索和归档筛选。真实会话与多个侧栏插件一起启用时的表现仍需验证。建议先拿测试工作区试用。

## 谁写的？

**整个项目由 AI Agent 编写。** 人提出需求、决定功能取舍。界面设计、插件代码、测试、构建脚本和这份说明都由 Agent 完成。项目复用了 DSH 的界面组件和搜索能力，与 DeepSeek 官方没有隶属关系。

## 许可

本项目原创部分采用 [MIT + NO ANTHROPIC（MITNA-1.0）](LICENSE)。源码公开，许可对 Anthropic 及关联方、通过 Claude 等工具处理本项目的行为有限制。使用和分发前请阅读[完整条款](LICENSE)。

第三方代码沿用各自的 MIT 许可，包括 [DeepSeek Harness 工作区组件](LICENSE.dsh-workspace) 和 [fuzzysort](LICENSE.fuzzysort)。

