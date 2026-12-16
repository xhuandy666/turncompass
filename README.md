<p align="center"><img src="plugins/turncompass/assets/logo.svg" alt="" width="72"></p>

<h1 align="center">TurnCompass 3.1 · 对话罗盘</h1>
<p align="center"><strong>和 Codex 聊了 50 轮，下一句该问什么？</strong></p>
<p align="center">macOS 内测 · <a href="#install">安装</a> · <a href="docs/TRY-3.md">三种模式</a> · <a href="README.en.md">English</a> · <a href="PRIVACY.md">隐私</a> · <a href="https://github.com/xhuandy666/turncompass/issues">反馈</a></p>

GPT-6.3 Astra 能看录屏、改代码、跑测试。我很好奇，这么强的模型，我用上了几成？

我让 Astra 回看过去的 Codex 会话，帮我找出[哪些工作最值得优先优化](#scenarios)。它发现，我常常等 Codex 说「修好了」，才开始问这三件事。

> 改动合进去了吗？测试环境跑的是这一版吗？真机上试过吗？

这些验收要求，明明可以写进第一条 Prompt。

**复盘完，我知道上次该怎么问了。可下次打开一个新项目呢？**

新项目卡在第一句，老项目只会说「继续推进吧」。选档位时，我又习惯性地开 Ultra。

所以我做了 **TurnCompass**。在 Codex 右侧选一种协作方式，随时可以接管。

| 什么时候用 | 选择 | 它会做什么 |
| --- | --- | --- |
| 只想把眼下这句话写好 | **手动** | 描述需求，或载入会话留空生成下一步。拿到可编辑的提示词和模型档位建议。 |
| 想自己把关每一句 | **半自动** | 首轮你来发。之后根据左侧可见回复预拟下一句，供你修改，始终由你发送。 |
| 已经知道最终要什么 | **全自动** | 可选填目标与验收要求。独立模型检查交付，必要时自动接续。遇到真正需要你决定的事，保留断点等你回答。 |

<p align="center"><img src="docs/screenshots/start.png" width="31%" alt="手动描述目标"> <img src="docs/screenshots/semi.png" width="31%" alt="半自动预拟下一句"> <img src="docs/screenshots/decision.png" width="31%" alt="全自动暂停并等待用户决定"></p>
<p align="center"><sub>同一侧栏的三种模式 · 示例数据 · <a href="docs/screenshots/compass.gif">查看生成时的指南针动效</a></sub></p>

## 把一句想法变成能直接发的指令

| 你的原话 | TurnCompass 生成的指令示例 |
| --- | --- |
| **「想做份行业简报，省点事。」** | 把选材、查证、排版和归档串起来，每天只让我审一次稿。用昨天的素材重跑一遍，确认不会重复发帖。 |
| **「聊了几十轮，做到哪了？」** | 把讨论过的方案、已完成的改动和实际测过的结果分开列。找到第一个还缺证据的环节，先验证这一步。 |
| **「怎么又让我清缓存？」** | 我已经清过缓存，也换过设备。请核对修复提交、CI 构建的提交和测试环境运行的版本，指出第一处不一致。先别重新部署。 |
| **「换个会话，又要从头讲？」** | 你接手的是一个离线笔记应用。教室里没网，我们已经排除了云端搜索。请沿用本地索引，先查为什么刚导入的笔记搜不到。 |

**直连源站一直是 v1.8，走测试域名却一会儿是 v1.7，一会儿是 v1.8。** 是 CDN 命中了旧缓存，还是请求被分到了旧实例？

左侧 Codex 给出了判断依据，右侧 TurnCompass 把它们写成一条能直接用的排查指令。焦点在右侧「执行 Prompt」框内时，按 <kbd>Tab</kbd> 就能把建议填入左侧草稿，确认后再发。

<p align="center"><img src="docs/walkthrough.png" alt="Codex 与 TurnCompass 实际同屏截图。左侧输入框已填入右侧生成的只读排查指令，要求按请求 ID 对照缓存状态、节点和回源实例。" width="1512"></p>
<p align="center"><sub>Codex 桌面版实拍（2.x） · 演示数据 · 个人会话与账号已打码 · 点击查看原图</sub></p>

## 同一个 Bug，也不必一路开 Ultra

还是那个旧页面。选哪一档，取决于接下来要让 Codex 做什么。

- **High**　手里有一段录屏和一份日志，想弄清页面为什么没更新。让 Codex 把操作时间和日志对上，逐步验证原因。
- **Ultra**　前端缓存、构建产物、部署记录都值得查，而且可以分头查。让多个 Agent 并行取证，再核对结论。
- **Persistent（持续模式）**　原因已经定位，接下来要复现、修复、跑回归，再用原来的步骤复测。把通过标准写清楚，让 Codex 持续迭代。

用 Astra High 复盘完，可能发现只要用 Sol 改一行配置就够了。TurnCompass 会给出推荐，最终由你在目标会话里选择[模型和推理档位](https://learn.chatgpt.com/docs/models)，或开启[持续模式](https://learn.chatgpt.com/docs/long-running-work)。

<a id="scenarios"></a>
## GPT-6.3 Astra 提效场景速查

我按任务出现的频率和反复核验的耗时排了个序。**S** 优先试，**A** 日常复用，**B** 按需用。

| 优先级 | 工作场景 | 建议用法 | 推荐模式 |
| :---: | --- | --- | --- |
| **S** | 跨仓库联调 | 让多个 Agent 并行查代码、部署和日志，按请求 ID 核对。 | Ultra |
| **S** | 会议助手验收 | 对照录音和录屏，标出过早、重复或遗漏的提示。 | High / Persistent |
| **S** | 语音交互评测 | 回听原声，把抢话和误译片段做成回归用例。 | High |
| **S** | 多端缺陷修复 | 按录屏复现问题，修复后在各端重走原流程。 | Persistent |
| **A** | CI 提速 | 固定版本和环境，对比各分片的耗时与失败率。 | High / Max |
| **A** | 资讯简报制作 | 选材后核实来源和数字，改写标题，检查排版。 | High |
| **A** | 演示视频审片 | 逐句对照口播和画面，标出需要补拍的镜头。 | High |
| **A** | 项目交接 | 对照旧会话和当前代码，保留决策，标出过时结论。 | Medium |
| **B** | 文档交付审阅 | 核对正文、图表和附件，指出矛盾并标明出处。 | High |

**一项任务有两种推荐模式，怎么选？**

- **会议助手验收**　用 High 找出哪些提示出现得太早。要让 Codex 修改代码并反复回放，直到重复提示消失且没有新增漏报，就选 Persistent。
- **CI 提速**　用 High 对比几次构建。已经锁定最慢的分片，却仍然解释不了它为什么变慢时，再试 Max。

<a id="install"></a>
## 安装

需要 Mac、支持本地插件的 ChatGPT 桌面版，以及已登录且有可用额度的 Codex。插件用于本地会话，界面为中文。初次使用默认关闭自动载入会话和自动保存分析记录。

使用过 2.x 的用户可以直接[更新原插件](#upgrade)，无需添加新的插件来源。普通提示词功能不需要启用钩子。

**让 Codex 安装**　把下面这段话复制到一个本地 Codex 会话。

> 请检查 https://github.com/xhuandy666/turncompass 的插件清单和启动脚本。如果环境兼容，使用 Codex CLI 添加这个 GitHub 插件来源并安装 turncompass@turncompass-plugins，验证已启用。不要修改我的项目或上传任何材料。请保留现有设置，不要替我信任钩子。如果检测到另一个来源的同名插件，请先停下来说明。

**使用终端**　在检查 [插件清单](plugins/turncompass/plugin.json) 和 [本地服务](plugins/turncompass/mcp.json) 后执行两条命令。

```bash
codex plugin marketplace add xhuandy666/turncompass
codex plugin add turncompass@turncompass-plugins
```

在 ChatGPT 桌面版打开 Codex 本地会话，从右侧新增标签的菜单选择 **TurnCompass**。如果菜单没有刷新，等正在运行的任务结束后退出并重新打开桌面客户端。

<details>
<summary>终端找不到 codex，或希望使用 ZIP 安装</summary>

[下载源码 ZIP](https://github.com/xhuandy666/turncompass/archive/refs/heads/main.zip) 并完整解压，保留隐藏的 `.agents` 目录。检查 [安装脚本](install.sh) 后，在解压目录执行 `bash ./install.sh`。脚本会尝试使用 ChatGPT 桌面版内置的 CLI，把插件复制到当前用户的应用支持目录并注册本地来源，无需管理员权限。

这两种方式任选一种。ZIP 属于本机来源，更新时下载新版再运行脚本，不要和 GitHub 来源重复安装。

</details>

## 第一次试用

1. **手动**　新任务直接写目标。已有对话就点「获取本会话」，留空点「生成下一步」。展开「分析设置」可选模型、档位、执行范围和偏好。按 <kbd>Tab</kbd> 将生成的内容填入草稿。
2. **半自动**　生成首轮提示词并发到左侧。之后右侧会起草后续建议。可在建议中直接修改，点击「填入草稿」后仍由你确认发送。
3. **全自动**　试试「试用示例 → 发送并开始跟进」。已经在工作的会话可以选择「跟进当前任务」，无需重发原来的请求。也可以「复核上一轮」。需要人决定时，在侧栏输入你的决定，或先选「去左侧补充」再附上文件。

半自动和全自动使用插件的三个钩子。首次使用或更新后，请在 Codex 设置 → Hooks 中核对 UserPromptSubmit、Stop 和 Interrupt。跟进默认常驻，可在右上角设置中限制分钟数和接续次数。[查看试用步骤、暂停和恢复方法](docs/TRY-3.md)

获取本会话后，预览和生成前会重新读取最新问答。未完成的末轮会提示确认。手动编辑的副本、已停用的内容和另选的会话不会被自动替换。

## 用量与隐私

- 生成提示词时会把启用的问答、目标和补充材料交给模型。长会话可能需要多次调用。
- 开启跟进后，预拟追问、复核和自动接续会额外消耗 Codex 额度。半自动每轮最多预拟一次，在最终回复时重新核对。全自动可以直接把下一步交给当前会话。
- 关闭侧栏不会结束已绑定的跟进。可点「暂停跟进」或「结束跟进」。若要中断已开始的工作，请同时在 Codex 中停止执行。
- 收藏、开启保存后的历史和跟进记录以明文保存在本机。请先核对敏感内容和材料使用权限。[查看数据范围和清理办法](PRIVACY.md)

<a id="upgrade"></a>
## 更新与卸载

GitHub 来源可用以下命令刷新目录并安装当前版本。

```bash
codex plugin marketplace upgrade turncompass-plugins
codex plugin add turncompass@turncompass-plugins
```

更新后请新开本地会话使用新版面板。若要使用半自动或全自动，先核对最新版钩子。

要卸载 GitHub 来源的插件和专用目录，请执行以下命令。

```bash
codex plugin remove turncompass@turncompass-plugins
codex plugin marketplace remove turncompass-plugins
```

ZIP 用户在解压目录执行 `bash ./uninstall.sh`。卸载会保留本机数据。

## 反馈

欢迎提交 [Issue](https://github.com/xhuandy666/turncompass/issues/new)。请附 macOS、桌面客户端和 Codex CLI 版本，以及脱敏后的复现步骤。请勿粘贴原始会话、访问凭据或内部地址。

[运行测试](tests/README.md) · [Codex 插件来源说明](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli) · [MCP Apps 会话面板](https://developers.openai.com/plugins/build/extensions)
