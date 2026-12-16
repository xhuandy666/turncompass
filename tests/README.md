# 验证 TurnCompass

从仓库根目录运行。核心测试使用 Node.js 22 或更新版本，只用内置模块。

```bash
node --test tests/*.test.mjs
```

Mac 上安装 Codex CLI、Python 3 和 Google Chrome 后可以继续验证面板。交互测试额外使用 Python Playwright。测试在临时目录运行，避免把生成的截图放入仓库。

```bash
ROOT="$PWD"
TEST_DIR="$(mktemp -d)"
cd "$TEST_DIR"
python3 "$ROOT/tests/integration.py" --export-ui
python3 "$ROOT/tests/pilot_integration.py"
python3 "$ROOT/tests/ui.py"
python3 "$ROOT/tests/interactions.py"
python3 "$ROOT/tests/tab_shortcut.py"
python3 "$ROOT/tests/pilot_ui.py"
python3 "$ROOT/tests/current_ui.py"
python3 "$ROOT/tests/follow_ui.py"
```

集成测试在隔离的用户目录中用本机 Codex App Server 安装插件，并用仅供测试的回环服务构造两条虚拟会话。检查 66 轮记录的首尾与中段、项目目录、手动切换和会话隔离。浏览器用例从上一步导出的实际面板 HTML 启动，在模拟宿主中验证提示、补充材料和草稿消息。测试不会向真实聊天发送内容。

手工验收时，请在真实本地 Codex 会话中检查面板入口、选取历史、模型返回、草稿和原始输入框的内容。点击生成会使用你的模型额度。

## 自动监督的验证范围

- `pilot.test.mjs` 覆盖会话绑定、计时、并发接管、重复建议、失败的测试、模型回复格式、敏感信息过滤和缓存清理。
- `pilot_integration.py` 在隔离的临时 HOME 和 CODEX_HOME 中安装副本，使用回环测试服务模拟模型回复。为了让嵌套的 Codex CLI 也使用该服务，临时副本会移除跳过用户配置的选项。只信任临时目录中测试副本的三个钩子。真实 App Server 执行中断、改口、只给建议、自动接续、接管、超限、异常回复和命令失败的用例。测试结束清理临时目录。
- `pilot_ui.py` 在 Chrome 测试宿主中加载导出的面板资源，验证 320、400、960 像素宽度、亮色和深色界面、草稿保护和统一的提示词入口。

实际模型验收请另行采用[试用示例](../docs/TRY-3.md)。该操作使用已登录账户的 Codex 额度。

## 本会话更新

`current_ui.py` 在本机隔离会话中保持同一个侧栏打开。用真实 App Server、插件和 CLI 连接回环测试服务，检查生成时传出的文本。覆盖空会话开场、短时间内连续更新、自动与手动载入、会话编号延迟出现、答复尚未保存、读取失败、停用、编辑和选定其他会话。


## 三种模式和断点

`pilot_ui.py` 还覆盖等待动画与减少动态效果、设置、预拟建议编辑保护、断点决策和草稿发送边界。先通过 `integration.py --export-ui` 导出面板。

`follow_ui.py` 将真实面板的测试宿主接到独立的本地 App Server，模型来自回环测试服务。覆盖先发消息再跟进、先开面板再发、复核上一轮、决策后自动接续、半自动连续两轮仅填写草稿。所有发送都指向临时测试会话。
