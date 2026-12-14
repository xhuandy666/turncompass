<p align="center"><img src="plugins/turncompass/assets/logo.svg" alt="" width="72"></p>

<h1 align="center">TurnCompass · 对话罗盘</h1>
<p align="center"><strong>和 Codex 聊了 50 轮，下一句该问什么？</strong></p>
<p align="center">macOS 内测 · <a href="#install">安装</a> · <a href="README.en.md">English</a> · <a href="PRIVACY.md">隐私</a> · <a href="https://github.com/xhuandy666/turncompass/issues">反馈</a></p>

GPT-6.3 Astra 能看录屏、改代码、跑测试。我很好奇，这么强的模型，我用上了几成？

我让 Astra 回看过去的 Codex 会话，帮我找出[哪些工作最值得优先优化](#scenarios)。它发现，我常常等 Codex 说「修好了」，才开始问这三件事。

> 改动合进去了吗？测试环境跑的是这一版吗？真机上试过吗？

这些验收要求，明明可以写进第一条 Prompt。

**复盘完，我知道上次该怎么问了。可下次打开一个新项目呢？**

新项目卡在第一句，老项目只会说「继续推进吧」。选档位时，我又习惯性地开 Ultra。

所以我做了 **TurnCompass**。在 Codex 侧栏写下想法，或选一段对话，GPT-6.3 Astra 就能帮你做两件事。

- **写好下一条 Prompt**，带上已经定下的要求、试过的办法和这次要验证的结果。
- **推荐执行模型和档位**，解释什么时候 High 就够了，什么时候值得用 Ultra 或 Persistent。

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
<p align="center"><sub>Codex 桌面版实拍 · 演示数据 · 个人会话与账号已打码 · 点击查看原图</sub></p>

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

**让 Codex 安装**　把下面这段话复制到一个本地 Codex 会话。

> 请检查 https://github.com/xhuandy666/turncompass 的插件清单和启动脚本。如果环境兼容，使用 Codex CLI 添加这个 GitHub 插件来源并安装 turncompass@turncompass-plugins，验证已启用。不要修改我的项目或上传任何材料。如果检测到另一个来源的同名插件，请先停下来说明。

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

1. **选择模式。** 用「任务规划」拆解新需求，或用「会话复盘」检查旧对话里有没有重复尝试、被忽略的决定和未经验证的结论。
2. **核对材料。** 点击「获取本会话」预览可用的完整问答。也可以先在「补充材料」中粘贴这段示例：「测试环境还是旧页面。我清过缓存，也换过设备，助手又建议清缓存。CI 已通过，但没人核对过部署版本。」
3. **生成指令。** 输入「不要重复已经试过的操作，给我下一条最能验证原因的指令」，选「只读分析」，点击生成。
4. **决定如何执行。** 查看建议的模型、推理档位和验收步骤。在右侧「执行 Prompt」框内按 <kbd>Tab</kbd>，或点击「填入当前草稿」，即可把建议追加到输入框。按 <kbd>Esc</kbd> 跳过填入、恢复 Tab 导航。插件不会自动发送或切换模型。若客户端不支持草稿接口，可直接复制。

## 用量与隐私

- 点击生成才会通过你的 Codex CLI 把本次启用的内容交给模型处理，使用你的额度。长会话可能需要多次调用。
- 插件不需要把密码、密钥或聊天记录交给作者。使用涉及团队或客户的材料前，请确认你有权交给模型处理。
- 手动收藏或启用保存后，结果和补充材料会以明文留在当前用户的 Mac 上。[查看数据范围和清理办法](PRIVACY.md)

## 更新与卸载

GitHub 来源可用以下命令刷新目录并安装当前版本。

```bash
codex plugin marketplace upgrade turncompass-plugins
codex plugin add turncompass@turncompass-plugins
```

要卸载 GitHub 来源的插件和专用目录，请执行以下命令。

```bash
codex plugin remove turncompass@turncompass-plugins
codex plugin marketplace remove turncompass-plugins
```

ZIP 用户在解压目录执行 `bash ./uninstall.sh`。卸载会保留本机数据。

## 反馈

欢迎提交 [Issue](https://github.com/xhuandy666/turncompass/issues/new)。请附 macOS、桌面客户端和 Codex CLI 版本，以及脱敏后的复现步骤。请勿粘贴原始会话、访问凭据或内部地址。

[运行测试](tests/README.md) · [Codex 插件来源说明](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli) · [MCP Apps 会话面板](https://developers.openai.com/plugins/build/extensions)
