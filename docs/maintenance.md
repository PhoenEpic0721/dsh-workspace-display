# 维护与验收清单

[返回首页](../README.md) · [安装和配置](guide.md) · [更新记录](../CHANGELOG.md)

## 从干净源码构建

使用 Node.js 24、pnpm 11.25.0 和 Chrome 或 Chromium。先在仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
pnpm run check
pnpm test
pnpm run test:host
pnpm run test:browser
pnpm pack
```

浏览器不在默认位置时，运行 `node tests/browser.mjs --chrome /path/to/chromium`。Windows 的 Chrome 还可以运行 `pnpm run test:zoom`。测试使用回环地址、虚构的工作区和独立的临时浏览器配置，截图在 `.playwright/`。请勿使用个人浏览器配置。

构建、宿主和浏览器测试均支持 `--host <依赖所在目录>`。解开插件包后，使用 `node tests/host.mjs --package package` 和 `node tests/browser.mjs --client package/lib/client.js` 复测。仓库不跟踪构建产物 `lib/client.js`。

0.4.1 Alpha 1 的 npm 工作区组件和 Windows 桌面组件相差四组 CSS 类名前缀。`scripts/workspace.mjs` 只接受这两份已核对的文件。用 npm 依赖构建后，运行 `node scripts/build-client.mjs --host <桌面依赖所在目录> --check`，确认生成的客户端逐字节一致。遇到未知组件时先复核上游变更，保留指纹检查。

### 0.4.1 Alpha 1 的原生功能

核对 [0.4.1 Alpha 1 工作区组件](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.4.1-alpha.1/packages/client/ui-workspace/src/client) 时，先看 `rows/Rows.tsx` 的工作区行，再看 `rows/WorkspaceBrowser.tsx` 的分组、搜索和定位逻辑。保留原生文件夹、箭头、点击切换、搜索请求和单会话操作。插件通过收展回调支持批量操作、撤销和临时展开，避免将临时状态写给 DSH。

目录规则与待处理类型复用 `tree.ts` 中的 `folderPath`、`owningParentFolder` 和 `visiblePendingKind`。同一路径出现多次时，从候选父级中排除它，避免把子工作区随意分给其中一个。`tests/native-tree.mjs` 从校验过的发行件提取同一组函数做回归。保留原生的路径大小写和分隔符语义。

升级时复核[安装目录确认](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.1-alpha.1/docs/upgrade-guide/v0.4.1-alpha.1/workspace-installation-directory/guide.zh.md)和 [Cordis 生命周期](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.1-alpha.1/docs/upgrade-guide/v0.4.1-alpha.1/cordis-fiber-liveness/guide.zh.md)。构建时校验 `WorkspacePickFlow` 未被改写。浏览器测试用虚构路径验证取消和确认，宿主测试用 `await ctx.use()`、`isReady` 和 `isDisposed` 核对注册和释放。

组头对照测试检查两边使用相同的原生文件夹。菜单测试检查「工作区显示」没有重复的单组收展项。原生搜索的测试覆盖取消旧请求、分批返回、继续加载和归档筛选。

### 更新组头对照图

`pnpm run test:browser` 会在独立浏览器里用同一批虚构会话，依次截取插件和卸载后的原版工作区行。生成的 `.playwright/group-status.png` 已在截图外加上图例。检查两边的名称、文件夹、图标位置和中文字体后，再用它更新 [docs/group-status.png](group-status.png)。图片随安装包分发。

适配新版时，先确认原生组头是否已有状态提示。如果原版已经支持，重新比较它的优先级、子工作区汇总和隐藏分区行为，避免出现两套图标。同时更新首页对原版的描述。源码中的 `tests/group-status.mjs` 检查四种提示、组内优先级、展开时撤下提示以及卸载后原生行的恢复。

打包前核对原创部分的 [MITNA-1.0](../LICENSE) 和两份第三方许可。安装包内必须保留全部三份文件。`private` 字段用于避免意外发布到 npm。

## 数据与操作边界

DSH 提供工作区、会话、权限、归档筛选与排序动作。插件从完整的工作区集合计算归属，再把当前筛选范围投影到「在用」和「已隐藏」。隐藏不会把会话变成未分组会话。手动偏好与临时定位分开处理，自动展开不写回 DSH 原生视图。

插件用浏览器本地存储记录工作区标识、隐藏、置顶、手动开合和修订标识。旧版的开合记录仅读取。在可用时，Web Locks 会让同一个来源下的窗口依次写入。没有 Web Locks 时使用写入前后的复核，无法完全消除同时修改的冲突。遇到数据损坏或未知版本时停止写入，保留原值。

| 改动 | 优先查看 | 回归重点 |
| --- | --- | --- |
| 分支归属、状态优先级 | `src/model.js`、`src/scope.js` | 同名前缀、重复路径、缺失父级、归档、隐藏子组恢复、子代理活动 |
| 保存、撤销、多窗口 | `src/preferences.js`、`src/actions.js` | 存储损坏、写入失败、过期菜单、排队过程中切分区 |
| 搜索、菜单和键盘 | `src/controller.js`、`src/components.js` | 方向键和 Shift+F10 可共存，组消失后焦点有去处 |
| 样式与鼠标 | `src/sidebar.css`、`src/icons.js` | 悬停前后对准同一坐标，确认没有触发新建会话 |
| 启动与卸载 | `lib/index.js`、`lib/options.js`、`src/mount.js` | 六个布尔项、清理样式和监听器、冲突时保留其他插件的组件 |

## 适配新版 DSH

1. 记录官方发布标签、对应桌面组件和 npm 包版本，检查宿主是否已经提供所需的正式插槽。如已提供，优先改用正式接口。
2. 现有 `scripts/workspace.mjs` 验证完整产物及工作区组件。源码依赖分析使用 Acorn。接入点仍依赖当前产物的特定文本，每个锚点必须唯一。为不同版本单独审查适配器，检查 CSS 模块前缀、菜单触发器、搜索定位、状态来源、权限、排序和卸载。
3. 在构建入口、测试、锁文件与 `engines.dsh` 中保持版本一致。只有在审查差异后才能更新指纹。使用 npm 包与桌面组件分别构建并比较输出字节，保留实际打入客户端的上游许可。
4. 切换宽窄栏时保留同一个工作区组件，只在宽栏显示插件工具栏和样式。DSH 的搜索请求计数在退出搜索后仍然保留，重新挂载会再次触发搜索。测试时先输入关键词，收起后再打开，确认关键词仍在。退出搜索后收起侧栏，应保持收起。点窄栏的搜索按钮，应再次打开并聚焦搜索框。
5. 插槽不唯一、组件无法识别或渲染出错时，应看到原生列表或原有插件的列表。另一个插件若在运行期间替换同一入口，单靠初始检查无法保证兼容，需要复测组合。

## 发布前复测

- 按本页命令从空目录构建，执行测试、打包并解包，检查宿主入口、客户端、补丁、双语文案、图标、说明和许可。用解包后的文件运行宿主测试和浏览器测试。
- 组件测试使用真实 React、工作区组件、菜单触发器和合成数据。浏览器测量悬停前的按钮中心，移动后在同一点按下并释放。Windows Chrome 缩放测试保持外窗尺寸不变，检查页面宽度和设备像素比，并验证缩放能恢复。
- 搜索测试用异步迭代器模拟正文结果。检查换词时的取消信号、迟到结果、继续加载时已显示的会话 ID，以及三种归档范围。构建时也要确认原生搜索逻辑完整保留。
- 用独立的 DSH 配置和测试工作区复查冷启动、菜单、隐藏、刷新、恢复和撤销。等宿主完成首次初始化后再记录基线，比较显示操作前后的工作区内容。确认未创建额外会话或丢失工作区。
- 在目标桌面复查键盘焦点、显示缩放、系统高对比度、屏幕阅读器、原生拖放和共用侧栏的其他插件。确认禁用后原生列表可用。记录各层实际结果，保留原包及对应清单和锁文件。
- 向公共仓库提交源码和锁文件，安装包可另作发布附件。不要提交浏览器配置、个人数据、测试输出或构建时的依赖目录。
