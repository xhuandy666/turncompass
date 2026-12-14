#!/bin/bash
# 只移除这份本机内测插件及其专用来源。保留设置和自行收藏的记录。
set -eu
cli=""
for path in "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex" "$HOME/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex" "$(command -v codex || true)"; do
  if [ -x "$path" ]; then cli="$path";break;fi
done
if [ -z "$cli" ]; then echo '找不到 Codex CLI，请在插件目录中卸载。';exit 1;fi
folder="$HOME/Library/Application Support/TurnCompass/marketplace"
if [ ! -f "$folder/.turncompass-managed" ]; then echo '未检测到由安装脚本创建的内测来源，请使用插件目录管理。';exit 1;fi
if ! "$cli" plugin marketplace list | grep -E '^turncompass-plugins[[:space:]]' | grep -Fq "$folder"; then echo '来源不符，未执行任何卸载。';exit 1;fi
"$cli" plugin remove turncompass@turncompass-plugins >/dev/null
"$cli" plugin marketplace remove turncompass-plugins >/dev/null
echo '已移除插件及本地来源。设置、收藏和本地安装源仍在 ~/Library/Application Support/TurnCompass/。'
