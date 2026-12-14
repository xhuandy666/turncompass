# 验证 TurnCompass

从仓库根目录运行。核心测试使用 Node.js 22 或更新版本，只用内置模块。

```bash
node --test tests/*.test.mjs
```

Mac 上安装 Codex CLI、Python 3 和 Google Chrome 后可以继续验证面板。最后两项额外使用 Python Playwright。测试在临时目录运行，避免把生成的截图放入仓库。

```bash
ROOT="$PWD"
TEST_DIR="$(mktemp -d)"
cd "$TEST_DIR"
python3 "$ROOT/tests/integration.py" --export-ui
python3 "$ROOT/tests/ui.py"
python3 "$ROOT/tests/interactions.py"
python3 "$ROOT/tests/tab_shortcut.py"
```

集成测试在隔离的用户目录中用本机 Codex App Server 安装插件，并用仅供测试的回环服务构造两条虚拟会话。检查 66 轮记录的首尾与中段、项目目录、手动切换和会话隔离。浏览器用例从上一步导出的实际面板 HTML 启动，在模拟宿主中验证提示、补充材料和草稿消息。测试不会向真实聊天发送内容。

手工验收时，请在真实本地 Codex 会话中检查面板入口、选取历史、模型返回、草稿和原始输入框的内容。点击生成会使用你的模型额度。
