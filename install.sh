#!/bin/bash
# 安装到当前用户，不需要管理员权限。只注册本机插件来源和 TurnCompass。
set -euo pipefail
umask 077
cd "$(dirname "$0")"
if [ "$(uname -s)" != "Darwin" ]; then echo '此内测包仅支持 macOS。';exit 1;fi
if [ "$(id -u)" = 0 ]; then echo '请使用自己的普通用户账户，无需 sudo。';exit 1;fi
cli=""
for path in "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex" "$HOME/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex" "$(command -v codex || true)"; do
  if [ -x "$path" ]; then cli="$path";break;fi
done
if [ -z "$cli" ] || ! "$cli" plugin add --help >/dev/null 2>&1; then echo "请先安装或更新 ChatGPT 桌面版，确认 Codex 可以使用。";exit 1;fi
node=""
for path in /Applications/ChatGPT.app/Contents/Resources/node "$HOME/Applications/ChatGPT.app/Contents/Resources/node" /opt/homebrew/bin/node /usr/local/bin/node; do
  if [ -x "$path" ] && "$path" -e 'process.exit(Number(process.versions.node.split(".")[0])>=22?0:1)'; then node="$path";break;fi
done
if [ -z "$node" ]; then echo "需要 ChatGPT 桌面版自带的 Node 或 Node 22 以上版本。";exit 1;fi
for file in .agents/plugins/marketplace.json plugins/turncompass/{mcp.json,plugin.json,run.sh,hooks/hooks.json,hooks/dispatch.mjs,pilot.mjs,ui/pilot.js,review.json,review.txt}; do
  if [ ! -f "$file" ]; then echo "缺少文件 $file，请完整解压后再试。";exit 1;fi
done
folder="$HOME/Library/Application Support/TurnCompass/marketplace"
if [ -L "$folder" ]; then echo "目标不能是符号链接，未做更改。";exit 1;fi
if [ -d "$folder" ]; then folder="$(cd "$folder" && pwd -P)";fi
if [ -e "$folder" ] && [ ! -f "$folder/.turncompass-managed" ]; then echo "同名文件夹中有其他内容，已停止。";exit 1;fi
"$cli" plugin marketplace list --json | "$node" -e '
 const list=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
 const found=(Array.isArray(list)?list:list.marketplaces).find(x=>x.name==="turncompass-plugins");
 if(found && found.root!==process.argv[1]){console.error("已有其他来源使用 turncompass-plugins，本次未做更改。");process.exit(1)}
' "$folder"
# The plugin id is namespaced by the local source checked above. Do not
# enumerate unrelated remote catalogs when installing an offline build.
mkdir -p "$folder/.agents/plugins"
ditto .agents/plugins "$folder/.agents/plugins"
ditto plugins/turncompass "$folder/plugins/turncompass"
chmod u+x "$folder/plugins/turncompass/run.sh"
touch "$folder/.turncompass-managed"
"$cli" plugin marketplace add "$folder" --json >/dev/null
"$cli" plugin add turncompass@turncompass-plugins --json >/dev/null
"$cli" plugin list -m turncompass-plugins --json | "$node" -e '
 let text="";process.stdin.on("data",c=>text+=c).on("end",()=>{
  const ok=JSON.parse(text).installed.find(x=>x.pluginId==="turncompass@turncompass-plugins"&&x.installed&&x.enabled&&x.version===require("./plugins/turncompass/plugin.json").version)
  if(!ok){console.error("未能确认已启用，请到插件目录检查。");process.exit(1)}
  console.log("TurnCompass "+ok.version+" 已安装并启用。\n请在 ChatGPT 桌面版中新开 Codex 本地会话，点右侧新增标签，选择 TurnCompass。\n使用半自动或全自动前，请在设置 → Hooks 审核 TurnCompass 的 UserPromptSubmit、Stop、Interrupt。")
 })'
