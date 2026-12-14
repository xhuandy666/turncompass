<p align="center"><img src="plugins/turncompass/assets/logo.svg" alt="" width="72"></p>

<h1 align="center">TurnCompass · 对话罗盘</h1>
<p align="center"><strong>和 Codex 聊了 50 轮，下一句该问什么？</strong></p>
<p align="center">macOS 中文内测 · <a href="README.en.md">English</a> · <a href="#install">安装</a> · <a href="PRIVACY.md">数据与隐私</a> · <a href="https://github.com/xhuandy666/turncompass/issues">反馈</a></p>

TurnCompass 是一个独立开发的 Codex 侧栏插件。选一段对话，它会找出已经试过的办法、遗漏的约束和还缺的证据，生成一条可编辑的下一步指令。你可以把指令填进当前草稿，检查后再发送。

比如，测试环境一直显示旧页面。你已经清过缓存、换过设备，同事也确认 CI 通过了。下一步可以让 Codex **对照修复提交、构建记录和测试环境实际运行的版本**，看看问题出在哪一环。

<p align="center"><img src="docs/walkthrough.png" alt="TurnCompass 侧栏示例。左侧选择会话并补充 CI 结果，右侧生成核对部署版本的指令。" width="760"></p>
<p align="center"><sub>测试界面中的虚构案例。没有使用真实聊天记录。</sub></p>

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
2. **核对材料。** 点击「获取本会话」预览可用的完整问答。也可以不选会话，先在「补充材料」中粘贴上面的虚构案例。
3. **生成指令。** 输入「不要重复已经试过的操作，给我下一条最能验证原因的指令」，选「只读分析」，点击生成。
4. **决定如何执行。** 查看建议的模型、推理档位和验收步骤。修改正文后点击「填入当前草稿」。发送和切换执行档位由你决定。若客户端不支持草稿接口，可直接复制。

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
