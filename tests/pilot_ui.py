"""Drive the installed panel HTML with deterministic, isolated host events."""
from html import escape
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

markup = Path('test-panel.html').read_text()
host = (Path(__file__).parent/'host.js').read_text().split("t.addEventListener('load'")[0]
pilot = """
  if(op==='poll' && window.hold) return answer({_meta:{'turncompass/result':{id:'a1',status:'running'}}});
  if(op==='preferences') window.saved=data;
  if(op.startsWith('pilot')){
    check(m.params.name=== (['pilotReady','pilotStatus','pilotContext'].includes(op)?'turncompass_query':'turncompass_control'), 'wrong route');
    const send=value=>answer({_meta:{'turncompass/result':value}});
    let outgoing='';
    if(op==='pilotReady')return send({ready:!!window.trusted,pending:['UserPromptSubmit','Stop','Interrupt'],missing:[],duplicate:[]});
    if(op==='pilotContext')return send({current:window.current||null});
    if(op==='pilotArm'){
      window.settings=data;
      window.run={...data,id:'test',message:'请在左侧发送第一条任务。',status:'waiting',active:true,open:true,rounds:[],count:0,deadline:null};
      if(data.target==='current')run.status='running';
      outgoing=data.target==='start'?data.objective:'';
    }
    if(op==='pilotStop')Object.assign(run,{active:false,open:false,status:'stopped',message:'已结束跟进。'});
    if(op==='pilotPause')Object.assign(run,{status:'paused',active:false,pausedAt:123,message:'跟进已暂停，可以补充要求后继续。'});
    if(op==='pilotResume'){window.resumes++;outgoing=data.text;Object.assign(run,{status:'waiting',active:true,message:'等你补充'});}
    if(op==='pilotClear')window.run=null;
    send({task:window.run||null,send:outgoing});return;
  }
"""
host = host.replace('  const state = {', pilot+'  const state = {').replace('auto: true','auto: false')
phases = """
window.resumes=0;
window.simulate=phase=>{
 const title='给离线笔记应用起一个两字中文名，说明理由。';
 const first={reason:'首稿只有名字，还缺少一行理由。',next:'请保留原名，再写一句不超过 12 字的理由。',decision:'continue',sent:true,observations:[],excerpt:'墨屿'};
 const last={reason:'保留了原名，理由符合字数要求。',next:'',decision:'complete',sent:false,observations:[],excerpt:'墨屿\\n离线也能随手记'};
 const question={reason:'两个版本面向不同的读者，需确认用途。',decision:'ask',next:'你更想突出离线使用，还是随手速记？',sent:false,observations:[],excerpt:'请确认你要强调的亮点。'};
 Object.assign(run,{worker:'gpt-6.3-astra',title,status:phase,active:!['attention','complete'].includes(phase),
   open:phase!=='complete',provisional:null,count:0,rounds:[],message:'正在跟进'});
 if(phase==='running')run.provisional='我想先看看其他名字。';
 if(phase==='suggested')Object.assign(run,{message:'建议只显示在这里。你在左侧发送后，会继续跟进。',rounds:[{...first,sent:false}]});
 if(phase==='attention')Object.assign(run,{message:'还需要你的决定。补充意见后可以继续同一任务。',rounds:[question],pausedAt:123});
 if(phase==='complete')Object.assign(run,{message:'监督模型认为已满足要求，本次跟进结束。',count:1,rounds:[first,last]});
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless=True)
    for w,h,theme in [(400,800,'light'),(320,665,'dark'),(960,720,'light')]:
        page=b.new_page(viewport={'width':w,'height':h}, reduced_motion='reduce' if w==320 else 'no-preference')
        page.set_default_timeout(5500)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content(f'''<!doctype html><style>*{{padding:0;border:0;margin:0}}iframe{{display:block}}</style>
          <iframe style="width:{w}px;height:{h}px" srcdoc="{escape(markup)}"></iframe>
          <script>window.testMode="interactions";window.theme="{theme}";{host}{phases}</script>''')
        f=page.frames[1]
        F=f.locator

        def shot(stage):
            f.evaluate('document.getElementById("toast").hidden=true')
            page.wait_for_timeout(330)
            assert f.evaluate('document.documentElement.scrollWidth<=innerWidth'),stage
            page.screenshot(path='pilot-'+stage+'-'+str(w)+'.png')

        def sync(phase):
            page.evaluate("simulate('"+phase+"')")
            f.evaluate('document.dispatchEvent(new Event("visibilitychange"))')
            expect(F('#pilotLive')).to_have_attribute('data-status',phase)

        def count(sends, drafts):
            assert page.evaluate("requests.filter(r=>r._meta['openai/message'].send===true).length")==sends
            assert page.evaluate("requests.filter(r=>r._meta['openai/message'].send===false).length")==drafts

        f.wait_for_function('window.turncompassReady')
        shot('manual')
        F('#goal').fill('写一份简短的用户指南。')
        page.evaluate('window.hold=true')
        F('#generate').click()
        expect(F('#running')).to_be_visible()
        expect(F('#dialMarks path')).to_have_count(60)
        shot('dial')
        angle=lambda:F('.dialHand').evaluate("e=>getComputedStyle(e).transform")
        a=angle()
        page.wait_for_timeout(270)
        assert (a==angle())==(w==320)
        page.evaluate('window.hold=false')
        expect(F('#prompt')).to_be_visible()
        count(0,0)
        if w<820:F('#backInput').click()
        F('#pilotTab').click()
        expect(F('#pilotArm')).to_be_disabled()
        expect(F('#pilotRetry')).to_be_visible()
        shot('trust')
        page.evaluate('window.trusted=true')
        F('#pilotRetry').click()
        expect(F('#pilotArm')).to_be_enabled()
        expect(F('#pilotModel')).to_have_value('gpt-6.3-astra')
        expect(F('#pilotLevel')).to_have_value('medium')
        expect(F('#goal')).to_have_value('')
        shot('full')
        F('#settings').click()
        expect(F('#followMinutes')).to_have_value('')
        F('#followMinutes').fill('78')
        F('#followLimit').fill('5')
        shot('settings')
        F('#actions .primary').click()
        expect(F('#dialog')).to_be_hidden()
        F('#pilotExample').click()
        shot('example')
        F('#pilotArm').click()
        expect(F('#pilotState')).to_have_text('等待左侧消息')
        expect(F('#pilotStop')).to_be_enabled()
        count(1,0)
        assert page.evaluate("settings.limit===5 && settings.minutes===78 && settings.target==='start' && !('threadId' in settings)")
        sync('attention')
        F('#decisionText').fill('优先介绍离线使用。')
        shot('decision')
        F('#pilotAnswer').click()
        expect(F('#pilotLive')).to_have_attribute('data-status','waiting')
        expect(F('#pilotStop')).to_be_enabled()
        assert page.evaluate("window.resumes===1 && requests[1].content[0].text==='优先介绍离线使用。'")
        count(2,0)
        sync('complete')
        expect(F('.pilotRound')).to_have_count(2)
        F('.pilotProof summary').first.click()
        expect(F('.pilotProof').first).to_contain_text('离线也能随手记')
        F('.pilotProof summary').first.click()
        shot('complete')
        F('#pilotNew').click()
        page.evaluate("window.current={id:'one',status:'running',title:'新任务正在进行'}")
        F('#semiTab').click()
        expect(F('#pilotArm')).to_be_enabled()
        expect(F('#pilotTarget')).to_have_value('current')
        shot('semi')
        F('#pilotArm').click()
        expect(F('#pilotPause')).to_be_visible()
        count(2,0)
        sync('running')
        expect(F('#nextText')).to_have_value('我想先看看其他名字。')
        F('#nextText').fill('保留我自己修改的建议')
        sync('suggested')
        expect(F('#nextText')).to_have_value('保留我自己修改的建议')
        shot('suggested')
        F('#pilotFill').click()
        expect(F('#adviceHint')).to_contain_text('已填入')
        count(2,1)
        F('#pilotPause').click()
        expect(F('#pilotDecision')).to_be_visible()
        F('#decisionText').fill('另一个名字')
        F('#pilotAnswer').click()
        expect(F('#pilotDecision')).to_be_hidden()
        expect(F('#pilotStop')).to_be_enabled()
        count(2,2)
        F('#pilotStop').click()
        F('#pilotClear').click()
        F('#actions .danger').click()
        expect(F('#pilotArm')).to_be_enabled()
        F('#pilotTarget').select_option('next')
        F('#goal').fill('新任务首轮提示词')
        F('#generate').click()
        expect(F('#prompt')).to_be_visible()
        expect(F('#followPlanLabel')).to_have_text('查看半自动跟进')
        assert page.evaluate('settings.mode==="suggest" && settings.target==="next"')
        count(2,2)
        F('#apply').click()
        expect(F('#draftName')).to_contain_text('已填入')
        count(2,3)
        sync('suggested')
        expect(F('#pilotAdvice')).to_be_visible()
        F('#pilotStop').click()
        expect(F('#pilotState')).to_have_text('已结束')
        count(2,3)
        assert not errors,errors
        print('PASS UI',w,h,theme,'compass motion, active attach, limits, decision, semi drafts and stop',flush=True)
        page.close()
    b.close()
