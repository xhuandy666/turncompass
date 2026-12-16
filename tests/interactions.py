"""Test pointer, keyboard and resizing on a local panel resource returned by Codex.
Requires playwright for Python. No profile or network access is used.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import html

def fixture(width,height,theme='light'):
    markup=Path('test-panel.html').read_text()
    host=(Path(__file__).parent/'host.js').read_text().split("t.addEventListener('load'")[0]
    frame='<iframe style="width:'+str(width)+'px;height:'+str(height)+'px" srcdoc="'+html.escape(markup)+'"></iframe>'
    return '<!doctype html><style>*{padding:0;border:0;margin:0}iframe{display:block}</style>'+frame+'<script>window.testMode="interactions";window.theme="'+theme+'";'+host+'</script>'

with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless=True)
    for w,h,theme,touch in [(320,655,'dark',False),(400,800,'light',False),(690,640,'dark',False),(390,730,'light',True)]:
        page=b.new_page(viewport={'width':w,'height':h},has_touch=touch,reduced_motion='reduce' if touch else 'no-preference')
        page.set_default_timeout(3500)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content(fixture(w,h,theme))
        f=page.frames[1]
        F=f.locator
        expect(F('#ctxInfo')).to_contain_text('全部 66 轮')
        assert not F('#limit').count()
        expect(F('#supplement')).to_have_attribute('placeholder',__import__('re').compile('.*文档.*'))
        assert f.evaluate("document.documentElement.scrollWidth<=innerWidth")
        expect(F('#mode button')).to_have_count(3)
        expect(F('#form textarea:visible')).to_have_count(1)
        expect(F('#optionsSummary')).to_contain_text('Astra')
        expect(F('#generateText')).to_have_text('生成下一步')
        F('#analysisOptions summary').click()
        for name in ['scope','pref']:
            trigger=F('#'+name+'Help');tip=F('#'+name+'Tip')
            if touch:trigger.tap()
            else:trigger.hover()
            expect(tip).to_be_visible()
            box=tip.bounding_box()
            assert box and box['y']>=0 and box['x']>0 and box['x']+box['width']<=w and box['y']+box['height']<=h,(name,box)
            if not touch:page.mouse.move(3,3)
            else:trigger.tap()
            expect(tip).to_be_hidden()
        if not touch:
            page.mouse.move(0,0)
            F('#level').focus()
            page.keyboard.press('Tab')
            expect(F('#scopeHelp')).to_be_focused();expect(F('#scopeTip')).to_be_visible()
            page.keyboard.press('Escape');expect(F('#scopeTip')).to_be_hidden()
            page.keyboard.press('Tab');expect(F('#scope')).to_be_focused()
            F('#prefHelp').click();expect(F('#prefTip')).to_be_visible()
            F('#goalLabel').click();expect(F('#prefTip')).to_be_hidden()
        F('#scope').select_option(label='只给方案')
        F('#pref').select_option(label='质量优先')
        F('#analysisOptions summary').click()
        expect(F('#optionsSummary')).to_contain_text('只给方案')
        expect(F('#optionsSummary')).to_contain_text('质量优先')
        F('#materials summary').click()
        F('#supplement').fill('请保留我新增的要求。')
        F('#editExtra').click()
        F('dialog textarea').fill('请保留我新增的要求。第二句内容。')
        F('#actions .primary').click()
        F('#attach').click()
        with page.expect_file_chooser() as picker:
            F('.option').first.click()
        picker.value.set_files(dict(name='brief.txt',mimeType='text/plain',buffer='新文档内容与早期约束。'.encode()))
        expect(F('#supplement')).to_have_value(__import__('re').compile('[\\s\\S]*新文档内容与早期约束。'))
        before=F('#supplement').input_value()
        assert '第二句内容' in before
        F('#contextHead').click()
        expect(F('#content textarea')).to_have_value(__import__('re').compile('.*第 1 轮[\\s\\S]*'))
        F('#content select').select_option('2')
        expect(F('#content textarea')).to_have_value(__import__('re').compile('.*第 45 轮[\\s\\S]*'))
        f.get_by_text('刷新',exact=True).click()
        expect(F('#supplement')).to_have_value(before)
        expect(F('#generate')).to_be_enabled()
        F('#compose').click()
        expect(F('#supplement')).to_have_value(before)
        F('#generate').click()
        expect(F('#prompt')).to_be_visible()
        value=page.evaluate("window.started")
        assert page.evaluate('window.loads') >= 3
        assert value['snapshot']=='snapshot'+str(page.evaluate('window.loads')) and value['supplement']==before and value['scope']=='只给方案' and value['preference']=='质量优先'
        assert 'mode' not in value and not value['goal']
        F('#apply').click();expect(F('#draftName')).to_contain_text('已填入')
        assert not errors,errors
        print('PASS',w,h,theme,'touch' if touch else 'hover+keyboard','reload, file, mode, scope, preferences, draft',flush=True)
        page.close()
    b.close()
