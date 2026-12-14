"""Test the panel's Tab shortcut in an isolated MCP Apps host, never in a user chat."""
from pathlib import Path
from html import escape
from playwright.sync_api import expect, sync_playwright

html = Path("test-panel.html").read_text()
host = Path(__file__).with_name("host.js").read_text().split("t.addEventListener('load'")[0]


def fixture(supported):
    mode = "interactions" if supported else "unsupported"
    return f"""<!doctype html><html><meta charset="utf-8">
    <iframe width="386" height="765" srcdoc="{escape(html)}"></iframe>
    <textarea id="draft">保留已有草稿</textarea>
    <script>window.testMode='{mode}';window.theme='light';{host}
    window.addEventListener('message', ev => {{
      if (ev.data?.method !== 'ui/message') return;
      const p=ev.data.params, opts=p._meta['openai/message'];
      if(opts.target==='active' && opts.send===false)
        document.getElementById('draft').value += p.content[0].text;
    }});</script></html>"""


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        headless=True,
    )
    for supported in [True, False]:
        page = browser.new_page(viewport={"width": 920, "height": 800})
        page.set_content(fixture(supported))
        f = page.frames[1]
        f.wait_for_function("window.turncompassReady")
        prompt, key = f.locator("#prompt"), f.locator("#tabKey")
        f.locator("#goal").fill("请只检查已知问题。")
        f.locator("#goal").press("Tab")
        assert page.evaluate("requests.length") == 0
        f.locator("#generate").click()
        expect(prompt).to_be_visible()
        if not supported:
            prompt.focus()
            expect(key).to_be_hidden()
            prompt.press("Tab")
            assert page.evaluate("requests.length") == 0
            expect(f.locator("#apply")).to_be_disabled()
            print("PASS: no extension, no message")
            page.close()
            continue
        expect(prompt).to_be_focused()
        expect(key).to_be_visible()
        prompt.press("Shift+Tab")
        expect(prompt).not_to_be_focused()
        prompt.focus()
        for mod in ("isComposing", "repeat", "metaKey", "altKey", "ctrlKey"):
            prompt.dispatch_event("keydown", {"key": "Tab", mod: True})
        prompt.press("Escape")
        expect(key).to_be_hidden()
        prompt.press("Tab")
        expect(prompt).not_to_be_focused()
        assert page.evaluate("requests.length") == 0
        prompt.fill("请按编辑后的指令执行，先验证，不部署。")
        prompt.press("Tab")
        expect(page.locator("#draft")).to_have_value("保留已有草稿" + prompt.input_value())
        expect(f.locator("#sendHint")).to_contain_text("未发送")
        expect(key).to_be_hidden()
        prompt.press("Tab")
        expect(prompt).not_to_be_focused()
        assert page.evaluate("requests.length") == 1
        opts = page.evaluate("requests[0]._meta['openai/message']")
        assert opts == {"target": "active", "send": False}
        print("PASS: Tab accepts once, preserves draft, respects IME, modifiers, Escape and navigation")
        page.close()
    browser.close()
