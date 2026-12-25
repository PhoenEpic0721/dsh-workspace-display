<div align="center">
  <img src="icon.svg" width="64" height="64" alt="">
  <h1>DSH 工作区显示</h1>
  <p><strong>把常用的工作区放在最上面，其他的先藏起来。想用时，点一下就能找回。</strong></p>
  <p>DeepSeek Harness 第三方侧栏插件 · Windows · DSH 0.4.0 Alpha 1</p>
  <p><a href="https://github.com/PhoenEpic0721/dsh-workspace-display/actions/workflows/check.yml"><img src="https://github.com/PhoenEpic0721/dsh-workspace-display/actions/workflows/check.yml/badge.svg?branch=main" alt="Build and test"></a></p>
  <p><a href="docs/guide.md">安装和使用</a>　·　<a href="docs/maintenance.md">开发指南</a>　·　<a href="CHANGELOG.md">更新记录</a>　·　<a href="https://github.com/PhoenEpic0721/dsh-workspace-display/issues/new/choose">反馈问题</a></p>
</div>

## 为什么做这个插件？

假如你攒了 20 个工作区，这周只用其中 3 个。剩下的项目下个月还要接着做，你只是暂时不想在侧栏里看见它们。

原版 DSH 0.4.0 Alpha 1 已经能给会话置顶、按工作区分组，也能搜索和归档。麻烦在于，折叠后那 17 个工作区的名字还在。要是点了「删除工作区」，文件和会话虽然会保留，会话却会跑到「未分组」里。

这个版本的原生侧栏缺少两个工作区级别的操作，**整组置顶**和**临时隐藏**。装上插件后，常用的工作区可以固定在同级最上方，暂时不用的连同子工作区一起放进「已隐藏」。等项目重新开工，点一下恢复，里面的会话还在原来的组里。

![浅色和深色下的在用列表，以及可以随时恢复分支的已隐藏列表](docs/preview.png)

*上图是插件在浅色、深色和隐藏视图里的实际效果。文中所有项目名和会话名都是虚构的演示数据。*

## 试着把一个项目藏起来

1. 右键点「交互实验室」，打开 **工作区显示 → 隐藏此分支**。也可以直接把工作区拖到「已隐藏」。
2. 左边的「在用」从 5 变成 4，「已隐藏」变成 1。点错了就按工具栏上的 **撤销**。
3. 想拿回来时，点 **已隐藏**，再点工作区右边的 **恢复** 按钮。之前单独藏起来的子工作区会继续隐藏。

![在 DSH 的工作区右键菜单中打开工作区显示，选择隐藏此分支](docs/workspace-menu.png)

<details>
<summary><strong>看隐藏后的效果</strong> · 刷新后仍然是 4 个在用、1 个已隐藏</summary>

![DSH 重载后保留了工作区置顶和隐藏设置](docs/after-hiding.png)

这两张图截自独立的 DSH 网页测试环境。最上面的「桌面客户端」也保留了图钉。

</details>

## 还有哪些顺手的地方？

| 你想做什么 | 怎么操作 |
| --- | --- |
| 让常用项目排在前面 | 鼠标移到工作区名称上，点图钉。同一层里，它就排在没置顶的项目之前。再点一次取消。 |
| 找到眼前这段对话 | 点顶部的准星。即使所在的工作区已收起或隐藏，也会临时展开到这条会话。 |
| 只查一条旧消息 | 照常用 DSH 搜索。打开结果后，原先隐藏的项目仍归在「已隐藏」里。 |
| 快速收起一长串会话 | 点准星旁的收展按钮。它只管当前分区和筛选范围里的工作区。 |
| 看看有没有任务在等你 | 收起工作区，右边会显示最需要留意的状态。等你确认的请求排第一，接下来是未读的失败、运行中和未读的完成消息。 |

**隐藏只改变侧栏里显示什么。** 它不会归档会话、移动文件或改变权限。能访问会话的人仍然能搜到它。

## 怎么装？

当前是候选版 `0.4.0-alpha.1.local.6`，适配 Windows 版 [DSH 0.4.0 Alpha 1](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1)。请先核对版本。GitHub 的 **Download ZIP** 下载的是源码，照着[安装指南](docs/guide.md)就能打出 DSH 使用的 `.tgz` 插件包。

已经用独立的 DSH 网页环境和测试工作区跑过置顶、隐藏、刷新、恢复与撤销。正式 Electron 桌面和多个侧栏插件一起启用时的表现还需验证。想试用的话，建议先拿一个测试工作区试试。

## 谁写的？

**整个项目由 AI Agent 编写。** 人提出需求、决定功能取舍。界面设计、插件代码、测试、构建脚本和这份说明都由 Agent 完成。项目复用了 DSH 的界面组件和搜索能力，与 DeepSeek 官方没有隶属关系。

## 许可

本项目原创部分采用 [MIT + NO ANTHROPIC（MITNA-1.0）](LICENSE)。源码公开，许可对 Anthropic 及关联方、通过 Claude 等工具处理本项目的行为有限制。使用和分发前请阅读[完整条款](LICENSE)。

第三方代码沿用各自的 MIT 许可，包括 [DeepSeek Harness 工作区组件](LICENSE.dsh-workspace) 和 [fuzzysort](LICENSE.fuzzysort)。

