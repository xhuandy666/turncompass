"""End-to-end follow flow via real local Codex, plugin and isolated fake provider.
The test host only forwards messages to the temporary App Server it created.
"""
from html import escape
import signal
from playwright.sync_api import sync_playwright, expect
from pilot_integration import Client, isolated_plugin, trust_fixture, worker_wait, worker_release, calls

HOST = """<!doctype html><style>*{border:0;margin:0;padding:0}iframe{display:block}</style>
<iframe width="400" height="810" srcdoc="MARKUP"></iframe><script>
window.addEventListener('message',async e=>{
 const q=e.data;
 if(e.source!==document.querySelector('iframe').contentWindow || q?.jsonrpc!=='2.0' || q.id==null)return;
 const send=result=>e.source.postMessage({jsonrpc:'2.0',id:q.id,result},'*');
 if(q.method==='ui/initialize')return send({hostContext:{theme:'light'},hostCapabilities:{message:{text:{}},experimental:{'openai/message':{}}}});
 if(q.method==='tools/call')return send(await invoke(q.params));
 if(q.method==='ui/message')return send(await deliver(q.params));
});
</script>"""


def exercise(c, cwd, browser, case):
    calls.clear()
    worker_wait.clear()
    worker_release.clear()
    tid = c.thread(cwd)
    srv = 'turncompass'
    servers = c.rpc('mcpServerStatus/list', {'threadId':tid})['data']
    panel = next(x for x in servers if x['name'] == srv)['tools']['panel']
    params = dict(threadId=tid,server=srv,uri=panel['_meta']['ui']['resourceUri'])
    ui=c.rpc('mcpServer/resource/read',params)['contents'][0]['text']
    sends=[]
    drafts=[]
    errors=[]

    def invoke(q):
        return c.rpc('mcpServer/tool/call',dict(threadId=tid,server=srv,tool=q['name'],arguments=q['arguments']))

    def deliver(q):
        meta=q['_meta']['openai/message']
        text=q['content'][0]['text']
        assert meta['target']=='active'
        if meta['send']:
            assert case != 'semi'
            sends.append(text)
            assert len(sends)<=2
            c.wait(c.start(tid,text))
        else:
            drafts.append(text)
        return {}

    if case == 'attached':
        turn = c.start(tid,'CASE_STEER give a name and a reason')
        assert worker_wait.wait(6)
    if case == 'catchup':
        c.wait(c.start(tid,'Check last answer for missing reason'))
    page=browser.new_page(viewport={'width':400,'height':810},reduced_motion='reduce')
    page.set_default_timeout(17000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.expose_function('invoke',invoke)
    page.expose_function('deliver',deliver)
    page.set_content(HOST.replace('MARKUP',escape(ui)))
    f=page.frames[1]
    F=f.locator
    f.wait_for_function('window.turncompassReady')
    F('#semiTab' if case=='semi' else '#pilotTab').click()
    expect(F('#pilotArm')).to_be_enabled()
    if case=='semi':
        F('#goal').fill('给出候选名和理由')
        F('#generate').click()
        expect(F('#prompt')).to_be_visible()
        expect(F('#followPlanLabel')).to_have_text('查看半自动跟进')
        F('#apply').click()
        expect(F('#draftName')).to_contain_text('已填入')
        assert drafts==['OPENING_ONE'] and not sends
        c.wait(c.start(tid,drafts[0]))
        expect(F('#pilotAdvice')).to_be_visible()
        F('#nextText').fill('NEW_TEXT an edited prompt')
        F('#pilotFill').click()
        expect(F('#adviceHint')).to_contain_text('已填入')
        assert len(drafts)==2 and not sends
        c.wait(c.start(tid,drafts[1]))
        expect(F('.pilotRound')).to_have_count(2)
        assert not sends
        F('#pilotStop').click()
        expect(F('#pilotState')).to_have_text('已结束')
    else:
        F('#pilotCriteria').fill('给出名字和一句理由。')
        if case=='decision':
            F('#goal').fill('CASE_ASK select a name')
        if case=='opened-first':
            turn=c.start(tid,'CASE_STEER name first')
            assert worker_wait.wait(6)
        F('#pilotArm').click()
        expect(F('#pilotLive')).to_be_visible()
        if case in ['attached','opened-first']:
            assert not sends
            assert c.panel(tid,'pilotStatus')['task']['status']=='running'
            worker_release.set()
            c.wait(turn)
        if case=='decision':
            expect(F('#pilotDecision')).to_be_visible()
            before=c.panel(tid,'pilotStatus')['task']
            F('#decisionText').fill('GO_AHEAD use a short name')
            F('#pilotAnswer').click()
        expect(F('#pilotState')).to_have_text('复核通过',timeout=20000)
        result=c.panel(tid,'pilotStatus')['task']
        assert result['count']==1 and result['status']=='complete'
        if case=='decision':
            assert result['id']==before['id'] and len(result['rounds'])==3
            assert len(sends)==2 and sends[-1]=='GO_AHEAD use a short name'
        if case=='catchup':
            assert len(sends)==1 and '再写一行说明名字的含义' in sends[0]
            assert result['rounds'][0]['sent']
        if case in ['attached','opened-first']:assert not sends
    assert not errors,errors
    print('PASS',case,'visible messages',len(sends),'drafts',len(drafts),'model calls',[k for k,r in calls],flush=True)
    page.close()


if __name__=='__main__':
    signal.alarm(180)
    with isolated_plugin() as (root,home,cwd,env,config),sync_playwright() as driver:
        c=Client(cwd,env)
        rows=c.rpc('hooks/list',dict(cwds=[str(cwd)]))['data'][0]['hooks']
        c.close()
        assert len(rows)==3
        trust_fixture(root,home,config,rows)
        c=Client(cwd,env)
        b=driver.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless=True)
        try:
            for case in ('attached','opened-first','catchup','decision','semi'):
                exercise(c,cwd,b,case)
        finally:
            worker_release.set()
            b.close()
            c.close()
