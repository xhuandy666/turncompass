<p align="center"><img src="plugins/turncompass/assets/logo.svg" alt="" width="72"></p>
<h1 align="center">TurnCompass</h1>
<p align="center"><strong>Fifty turns into a Codex conversation, what should you ask next?</strong></p>
<p align="center"><a href="README.md">简体中文</a> · macOS beta · Chinese interface</p>

TurnCompass is an independent sidebar plugin for local Codex conversations. It reviews the conversation you choose, identifies decisions and failed attempts, and drafts the next prompt. You can edit the draft before sending it.

For example, a test environment still shows the old page after you cleared the cache and switched devices. CI passed. TurnCompass can suggest comparing the commit that contains the fix, the commit that CI built, and the version actually running in the test environment.

<p align="center"><img src="docs/walkthrough.png" alt="Two states of the panel showing a fictional deployment investigation and an editable prompt." width="740"></p>

## Install on a Mac

Use a recent ChatGPT desktop app with local Codex sessions and permission to install local plugins. Sign in to Codex with your own account. The local server needs a compatible Codex CLI and a recent Node.js runtime. The launcher checks for the desktop app's bundled runtime first.

Review the [manifest](plugins/turncompass/plugin.json) and [entrypoint](plugins/turncompass/run.sh), then run the following commands.

```bash
codex plugin marketplace add xhuandy666/turncompass
codex plugin add turncompass@turncompass-plugins
```

Open a local Codex conversation and select **TurnCompass** from the side panel's new tab menu. If the entry is missing, finish any active tasks before restarting the desktop app.

If your shell cannot find Codex, [download the ZIP](https://github.com/xhuandy666/turncompass/archive/refs/heads/main.zip), extract all files including `.agents`, review the installer and run `bash ./install.sh` from that directory. This registers a local copy. Choose only one installation method.

## Try it

1. Select **会话复盘** to review a conversation or **任务规划** to plan a new task.
2. Choose **获取本会话** to preview the current thread, or paste a short example into **补充材料** without loading a thread.
3. Choose a model and reasoning effort for the analysis. Ask for the next diagnostic step. Click the blue action button.
4. Edit the result. **填入当前草稿** appends it to the current draft. You choose whether to send it. Use **复制** to copy the prompt if the host lacks draft support.

## Data, usage and removal

Automatic thread loading and history saving start off. Generating a prompt sends the selected material to a model via your own Codex CLI and uses your account's quota. Long inputs may require multiple calls. No author-operated server is involved. Favorites and optional saved history include plaintext content on your Mac. See [data handling](PRIVACY.md) for details.

Run these commands to remove the GitHub installation.

```bash
codex plugin remove turncompass@turncompass-plugins
codex plugin marketplace remove turncompass-plugins
```

ZIP users can run `bash ./uninstall.sh` from the extracted folder. Removal keeps local data. Please use synthetic examples when [reporting problems](https://github.com/xhuandy666/turncompass/issues).
