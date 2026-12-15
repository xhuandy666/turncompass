"""Exercise the actual MCP iframe with a deterministic parent. Never send a chat."""
from html import escape
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

markup = Path('test-panel.html').read_text()
host = (Path(__file__).parent/'host.js').read_text().split("t.addEventListener('load'")[0]
pilot = """
  if (op.startsWith('pilot')) {
    check(m.params.name=== (['pilotReady','pilotStatus'].includes(op)?'turncompass_query':'turncompass_control'), 'wrong route');
    const send=value=>answer({_meta:{'turncompass/result':value}});
    if(op==='pilotReady') return send({ready:!!window.trusted,pending:['UserPromptSubmit','Stop','Interrupt']});
    if(op==='pilotArm'){
      window.settings=data;
      window.run={...data,id:'test',message:'请在左侧发送下一条任务。仅跟进这一次，10 分钟内有效。',status:'waiting',active:true,rounds:[],count:0,deadline:Date.now()+600000};
    }
    if(op==='pilotStop') Object.assign(window.run,{active:false,status:'stopped',message:'你已接管，不会再自动接续。'});
    if(op==='pilotClear')window.run=null;
    return send({task:window.run||null});
  }
"""
host = host.replace('  const state = {', pilot+'  const state = {')
phases = """
window.simulate=(phase)=>{
 Object.assign(run,{status:phase, worker:'gpt-6.3-astra',title:'给离线笔记应用起一个两字中文名，说明理由。',count:1,active:phase==='continuing',
 message:phase==='continuing'?'已请求 Codex 在当前任务中继续。':'监督模型认为已满足要求，本次跟进结束。',
 rounds:[{reason:'首稿“墨屿”符合两字中文名且无标点的要求，复核后还需补充取名理由。',next:'第二版保留原名“墨屿”，另起一行补充不超过 12 字的取名理由，仅输出这两行即可完成。',decision:'continue',sent:true,observations:[],excerpt:'墨屿'}]});
 if(phase==='complete')run.rounds.push({reason:'第二版保留原名“墨屿”，另起一行补充取名理由，符合两步交付要求。',next:'',decision:'complete',sent:false,observations:[],excerpt:'墨屿\\n离线书写，独享一方天地'});
 if(phase==='suggested'){run.rounds[0].sent=false;run.message='建议已生成，发送前请自行确认。';run.count=0}
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless=True)
    for w,h,theme in [(400,800,'light'),(320,665,'dark'),(960,720,'light')]:
        page=b.new_page(viewport={'width':w,'height':h}, reduced_motion='reduce')
        page.set_default_timeout(4400)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content(f'''<!doctype html><style>*{{padding:0;border:0;margin:0}}iframe{{display:block}}</style>
          <iframe style="width:{w}px;height:{h}px" srcdoc="{escape(markup)}"></iframe>
          <script>window.testMode="interactions";window.theme="{theme}";{host}{phases}</script>''')
        f=page.frames[1]
        F=f.locator

        def shot(stage):
            assert f.evaluate('document.documentElement.scrollWidth<=innerWidth'),stage
            page.screenshot(path='pilot-'+stage+'-'+str(w)+'.png')

        def sync():
            f.evaluate('document.dispatchEvent(new Event("visibilitychange"))')

        F('#pilotTab').click()
        expect(F('#pilotArm')).to_be_disabled()
        expect(F('#pilotRetry')).to_be_visible()
        shot('trust')
        page.evaluate('window.trusted=true')
        F('#pilotRetry').click()
        expect(F('#pilotArm')).to_be_enabled()
        expect(F('#pilotModel')).to_have_value('gpt-6.3-astra')
        expect(F('#pilotLevel')).to_have_value('medium')
        assert not F('#pilotLevel option[value=persistent]').count()
        shot('setup')
        F('#pilotExample').click()
        expect(F('#pilotCriteria')).to_have_value(__import__('re').compile('.*两字.*'))
        expect(F('#pilotArm')).to_be_enabled()
        shot('example')
        F('#pilotArm').click()
        expect(F('#pilotState')).to_have_text('等待你发送任务')
        expect(F('#pilotStop')).to_be_enabled()
        assert page.evaluate("requests.length===1 && requests[0]._meta['openai/message'].send===false")
        assert page.evaluate("settings.limit===3 && settings.scope==='read' && settings.mode==='auto' && !('threadId' in settings)")
        page.evaluate("simulate('continuing')")
        sync()
        expect(F('#pilotState')).to_have_text('已接续')
        F('#compose').click()
        expect(F('#goal')).to_be_visible()
        F('#pilotTab').click()
        expect(F('#pilotState')).to_have_text('已接续')
        page.evaluate("simulate('complete')")
        sync()
        expect(F('#pilotState')).to_have_text('复核通过')
        expect(F('.pilotRound')).to_have_count(2)
        F('.pilotProof summary').first.click()
        expect(F('.pilotProof').first).to_contain_text('独享一方天地')
        F('.pilotProof summary').first.click()
        f.evaluate('document.getElementById("toast").hidden=true;window.scrollTo(0,0)')
        shot('complete')
        F('#pilotNew').click()
        F('#pilotMode').select_option('suggest')
        F('#pilotLevel').select_option('high')
        expect(F('#pilotScope')).to_be_hidden()
        F('#pilotArm').click()
        expect(F('#pilotStop')).to_be_visible()
        assert page.evaluate("requests.length===1 && settings.level==='high' && settings.mode==='suggest'")
        page.evaluate("simulate('suggested')")
        sync()
        expect(F('#pilotState')).to_have_text('建议已就绪')
        F('.pilotNext button').first.click()
        expect(F(".pilotNext button").first).to_have_text("已填入，未发送")
        assert page.evaluate("requests.length===2 && requests[1]._meta['openai/message'].send===false")
        F('#pilotClear').click()
        F('#actions .danger').click()
        expect(F('#pilotArm')).to_be_enabled()
        F('#pilotArm').click()
        F('#pilotStop').click()
        expect(F('#pilotState')).to_have_text('监督已停止')
        F('#compose').click()
        F('#generate').click()
        F('#pilotFromPlan').click()
        expect(F('#pilotCriteria')).to_have_value('检查按钮各状态\n确认其他页面颜色不变')
        expect(F('#pilotDraftText')).to_contain_text('调整首页按钮颜色')
        F('#pilotArm').click()
        expect(F('#pilotStop')).to_be_visible()
        assert page.evaluate("requests.length===3 && requests.every(r=>!r._meta['openai/message'].send)")
        assert not errors,errors
        print('PASS UI', w,h,theme,'review, demo, stop, privacy, suggested draft, plan handoff',flush=True)
        page.close()
    b.close()
