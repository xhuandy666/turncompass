<p align="center"><img src="plugins/turncompass/assets/logo.svg" alt="" width="72"></p>
<h1 align="center">TurnCompass 3.1</h1>
<p align="center"><strong>Fifty turns into a Codex conversation, what should you ask next?</strong></p>
<p align="center"><a href="README.md">简体中文</a> · macOS beta · <a href="#install">Install</a> · <a href="PRIVACY.md">Privacy</a></p>

GPT-6.3 Astra can watch a screen recording, edit code, and run tests. I wondered how much of that I was actually using.

I asked Astra to look through my Codex conversations and identify [where I could save the most time](#scenarios). One pattern stood out. When Codex said a bug was fixed, I’d spend the next few turns asking the same questions. Did the fix get merged? Is that build running in staging? Did anyone try it on a real device? I could have put all three checks in the first prompt.

**Now I knew what I should have asked last time. What about the next project?**

At the start, I’d have a rough idea and struggle to turn it into a useful request. Fifty turns later, I’d be back to typing “keep going.” And I’d pick Ultra almost by reflex.

That’s why I built **TurnCompass**, a sidebar plugin for Codex. Give GPT-6.3 Astra a rough idea or a conversation in progress, and it can help with two decisions.

- **What to ask next.** Get an editable prompt that carries forward your constraints, what you’ve already tried, and how to check the result.
- **Which model and setting to use.** See when High is enough, when parallel work warrants Ultra, and when to try Persistent mode.

**TurnCompass 3.1** offers three ways to work. Draft one prompt at a time, get a suggested follow-up after each reply, or let a second model check results and request another pass. You can join a task already in progress and continue from a decision without starting over.

<p align="center"><img src="docs/screenshots/start.png" width="31%" alt="Write a prompt"> <img src="docs/screenshots/semi.png" width="31%" alt="Get a suggested follow-up"> <img src="docs/screenshots/decision.png" width="31%" alt="Answer a question and continue"></p>
<p align="center"><sub>Version 3.1 panel with example data. <a href="docs/screenshots/compass.gif">See the compass in motion</a></sub></p>

## Four moments when I’d open the sidebar

| Where you’re stuck | A prompt TurnCompass could draft |
| --- | --- |
| **You only have a rough idea.** “I want a newsletter that takes less work each morning.” | Connect story selection, fact-checking, layout, and archiving. Leave me one editorial review. Rerun yesterday’s issue and check that nothing publishes twice. |
| **After dozens of turns, you’ve lost track of what’s done.** | Separate what we discussed, what we changed, and what we tested. Find the first claim that still needs evidence and verify it. |
| **“Clear the cache again? I’ve even switched devices.”** | Compare the commit containing the fix with the one CI built and the version running in staging. Show the first mismatch and the evidence. Hold off on redeploying. |
| **You want a fresh chat without explaining the project again.** | You’re taking over an offline notes app. We ruled out cloud search because the classroom has no internet. Keep the local index and find out why newly imported notes don’t show up in search. |

**The origin consistently returns v1.8, but the staging domain alternates between v1.7 and v1.8.** Is the CDN serving a stale response, or are some requests reaching an older instance?

On the left, Codex explains how to tell the two causes apart. On the right, TurnCompass turns those checks into a prompt. Press <kbd>Tab</kbd> in the panel’s **执行 Prompt** field to append it to the draft on the left. You decide when to send.

<p align="center"><img src="docs/walkthrough.png" alt="Codex desktop with TurnCompass open. The draft on the left matches the read-only investigation prompt on the right, which asks for cache and origin evidence by request ID." width="1512"></p>
<p align="center"><sub>Desktop screenshot from version 2.x with a sample conversation. Personal history and account details are redacted. Click to enlarge.</sub></p>

## One bug, three ways to work

I used to reach for Ultra every time. Now I ask **what kind of work comes next?**

- **High** works well for tracing one sequence of events. Match a screen recording to the logs and test each explanation.
- **Ultra** fits independent investigations. Have separate agents check caching, build artifacts, and deployment records in parallel, then compare findings.
- **Persistent mode** fits a fix with a clear finish line. Reproduce the issue, patch it, run regression tests, and repeat the original steps until the checks pass.

The model that reviews your conversation can differ from the one that does the work. Astra on High might recommend Sol for a one-line configuration change. You choose the settings in the target chat. See [reasoning settings](https://learn.chatgpt.com/docs/models) and [Persistent mode](https://learn.chatgpt.com/docs/long-running-work).

<a id="scenarios"></a>
## Nine ways to use GPT-6.3 Astra

I ranked these tasks by how often I do them and the time I spend checking results. **S** means try it first, **A** means use it regularly, and **B** means use it as needed. The settings are starting points for the task you give Codex.

| Tier | Task and suggested approach | Setting |
| :---: | --- | --- |
| **S** | **Cross-repo debugging**<br>Have agents check code, deployments, and logs in parallel for the same request. | Ultra |
| **S** | **Meeting assistant QA**<br>Compare speech with the screen recording. Mark early, repeated, or missed prompts. | High / Persistent |
| **S** | **Voice and translation QA**<br>Listen for interruptions and mistranslations. Use those clips in regression tests. | High |
| **S** | **Client bug fixes**<br>Reproduce a bug from a recording. Fix it and repeat the same steps on each platform. | Persistent |
| **A** | **CI performance**<br>Keep the commit and environment fixed. Compare run times and failure rates by shard. | High / Max |
| **A** | **Newsletters**<br>Verify sources and figures, edit headlines, and check the layout on a phone. | High |
| **A** | **Demo videos**<br>Match the narration to the footage and flag shots to reshoot. | High |
| **A** | **Project handoff**<br>Compare prior decisions with the current code. Flag outdated assumptions. | Medium |
| **B** | **Document review**<br>Cross-check text, charts, and attachments. Flag conflicts and cite both sources. | High |

**How do I choose between two settings?**

- **Meeting assistant QA** — Use High to find prompts that fire too early. Choose Persistent to fix the code and replay recordings until duplicates disappear without introducing new misses.
- **CI performance** — Start with High to compare runs. Try Max if you’ve isolated a slow shard but still can’t explain the slowdown.

<a id="install"></a>
## Install on a Mac

Use a recent ChatGPT desktop app with local Codex sessions and permission to install local plugins. Sign in to Codex with your own account. The plugin interface is in Chinese. The local server needs a compatible Codex CLI and a recent Node.js runtime. The launcher checks for the desktop app's bundled runtime first.

Review the [manifest](plugins/turncompass/plugin.json) and [entrypoint](plugins/turncompass/run.sh), then run the following commands.

```bash
codex plugin marketplace add xhuandy666/turncompass
codex plugin add turncompass@turncompass-plugins
```

Open a local Codex conversation and select **TurnCompass** from the side panel's new tab menu. If the entry is missing, finish any active tasks before restarting the desktop app.

If your shell cannot find Codex, [download the ZIP](https://github.com/xhuandy666/turncompass/archive/refs/heads/main.zip), extract all files including `.agents`, review the installer and run `bash ./install.sh` from that directory. This registers a local copy. Choose only one installation method.

## Try it

1. **手动 (Manual)**. Describe your goal or load the current conversation with **获取本会话**. Leave the field blank to review the conversation. Press <kbd>Tab</kbd> in the result field to fill your draft.
2. **半自动 (Suggestions)**. Send the first prompt yourself. The sidebar can draft one provisional follow-up per turn when visible progress is available and update it after the final reply. You choose what to send.
3. **全自动 (Automatic)**. Start with an optional goal and checks, join an active turn, or review the most recent answer. The reviewer can request follow-ups. If a decision is needed, answer it in the panel or choose to add details in the conversation.

Review the plugin’s UserPromptSubmit, Stop and Interrupt hooks in Settings → Hooks before using either follow-up mode. Following has no time or turn cap by default. You can set both in the sidebar settings. Review calls use quota. Closing the panel keeps armed hooks active. Pause or end following in the sidebar, and use the Codex stop button to interrupt the current execution. [Detailed guide in Chinese](docs/TRY-3.md)

## Update an existing GitHub installation

```bash
codex plugin marketplace upgrade turncompass-plugins
codex plugin add turncompass@turncompass-plugins
```

Open a fresh local chat after updating. Review the new hooks if you want suggestions or automatic follow-up.

## Data, usage and removal

Automatic thread loading and history saving start off. Generating a prompt sends the selected material to a model via your own Codex CLI and uses your account's quota. Long inputs may require multiple calls. No author-operated server is involved. Favorites and optional saved history include plaintext content on your Mac. See [data handling](PRIVACY.md) for details.

Run these commands to remove the GitHub installation.

```bash
codex plugin remove turncompass@turncompass-plugins
codex plugin marketplace remove turncompass-plugins
```

ZIP users can run `bash ./uninstall.sh` from the extracted folder. Removal keeps local data. Please use synthetic examples when [reporting problems](https://github.com/xhuandy666/turncompass/issues).
