"""A panel stays mounted while its bound Codex thread grows.

Use a real isolated App Server, MCP tools, CLI and Chrome. Intercept only
the model provider and the desktop frame transport. Inspect the final
analysis input at the provider boundary, not just the label in the panel.
"""
import html
import re
import signal
from playwright.sync_api import sync_playwright, expect
from pilot_integration import Client, isolated_plugin, calls, worker_wait, worker_release

HOST = """<!doctype html><iframe width="410" height="860" srcdoc="MARKUP"></iframe>
<script>
window.draft='';
window.addEventListener('message',async e=>{
 const q=e.data;
 if(q?.jsonrpc!=='2.0'||q.id==null)return;
 const send=result=>e.source.postMessage({jsonrpc:'2.0',id:q.id,result},'*');
 if(q.method==='ui/initialize')return send({hostContext:{theme:'light'},
   hostCapabilities:{message:{text:{}},experimental:{'openai/message':{}}}});
 if(q.method==='tools/call')return send(await invoke(q.params));
 if(q.method==='ui/message' && q.params._meta['openai/message'].send===false) {
   window.draft=q.params.content[0].text;return send({});
 }
});
</script>"""


def run(c, cwd, browser, auto, late=False):
    tid = c.thread(cwd)
    srv = 'turncompass'
    servers = c.rpc('mcpServerStatus/list', {'threadId':tid})['data']
    panel = next(x for x in servers if x['name'] == srv)['tools']['panel']
    params = dict(threadId=tid, server=srv, uri=panel['_meta']['ui']['resourceUri'])
    ui = c.rpc('mcpServer/resource/read', params)['contents'][0]['text']
    bound = not late
    fail = False
    log = []

    def call(q):
        op = q['arguments']['op']
        log.append(op)
        if fail and op == 'current':
            return {'isError': True, 'content':[{'type':'text','text':'模拟读取失败'}]}
        resp = c.rpc('mcpServer/tool/call', dict(threadId=tid, server=srv, tool=q['name'],
                                               arguments=q['arguments']))
        if op == 'init' and not bound:
            resp['_meta']['turncompass/result']['threadId'] = ''
        return resp

    def ask(msg):
        c.wait(c.start(tid, msg))

    def last_input():
        return [raw for name,raw in calls if name=='planner'][-1]

    def analyze():
        before = len([1 for name,_ in calls if name=='planner'])
        f('#generate').click()
        expect(f('#prompt')).to_be_visible(timeout=10000)
        assert len([1 for name,_ in calls if name=='planner']) == before+1

    call(dict(name='turncompass_control',arguments=dict(op='preferences',data={'auto':auto})))
    page = browser.new_page(viewport={'width':440,'height':900})
    page.set_default_timeout(8000)
    page.expose_function('invoke',call)
    page.set_content(HOST.replace('MARKUP',html.escape(ui)))
    frame = page.frames[1]
    f = frame.locator
    frame.wait_for_function('window.turncompassReady')
    f('#goal').fill('起草开场任务')
    analyze()
    assert 'FIRST_DRAFT' not in last_input()
    f('#apply').click()
    page.wait_for_function('window.draft.length>0')
    ask(page.evaluate('window.draft'))
    bound = True
    f('#backInput').click()
    f('#goal').fill('')
    if not auto:
        assert 'current' not in log
        expect(f('#otherThread')).to_be_visible()
        f('#contextHead').click()
        expect(f('#dialog')).to_be_hidden()
    expect(f('#ctxInfo')).to_contain_text('全部 1 轮')
    expect(f('#include')).to_be_checked()
    f('#materials summary').click()
    f('#supplement').fill('KEEP_SUPPLEMENT')
    ask('NEW_REQUIREMENT_2')
    f('#contextHead').click()
    expect(f('#content textarea')).to_have_value(re.compile(r'NEW_REQUIREMENT_2'))
    f('#dismiss').click()
    # No focus, preview, or time delay between the last turn and generation.
    ask('NEW_REQUIREMENT_3')
    analyze()
    assert '复盘这段会话' in last_input()
    for marker in ('OPENING_ONE','NEW_REQUIREMENT_2','NEW_REQUIREMENT_3','KEEP_SUPPLEMENT'):
        assert marker in last_input(), marker
    assert last_input().count('FIRST_DRAFT') == 3
    print('PASS from empty to three full turns, auto',auto,'late binding',late,flush=True)
    if not auto:
        other = c.thread(cwd)
        c.wait(c.start(other, 'PINNED_ALTERNATE_THREAD'))
        f('#backInput').click()
        f('#contextHead').click()
        frame.get_by_text('换一条会话',exact=True).click()
        f('#content button.pick').filter(has_text='PINNED_ALTERNATE_THREAD').first.click()
        expect(f('#ctxInfo')).to_contain_text('所选会话')
        ask('SHOULD_NOT_REPLACE_SELECTED')
        f('#compose').click()
        analyze()
        assert 'PINNED_ALTERNATE_THREAD' in last_input() and 'NEW_REQUIREMENT_3' not in last_input()
        assert 'SHOULD_NOT_REPLACE_SELECTED' not in last_input()
        print('PASS explicit selection of a different thread stays pinned',flush=True)
    if not auto or late:
        page.close()
        return
    f('#backInput').click()
    expect(f('#ctxInfo')).to_contain_text('全部 3 轮')
    # Simulate a work-in-progress turn where its user message exists first.
    calls.clear()
    worker_wait.clear()
    worker_release.clear()
    turn = c.start(tid,'CASE_STEER NEW_REQUIREMENT_4')
    assert worker_wait.wait(6)
    f('#generate').click()
    expect(f('#dlgTitle')).to_contain_text('末轮还没有最终回复')
    assert not any(k=='planner' for k,_ in calls)
    f('#dismiss').click()
    worker_release.set()
    c.wait(turn)
    analyze()
    assert 'NEW_REQUIREMENT_4' in last_input() and last_input().count('FIRST_DRAFT')==4
    print('PASS partial fourth turn now includes its final answer',flush=True)
    f('#backInput').click()
    fail = True
    count = log.count('start')
    f('#generate').click()
    expect(f('#contextWarning')).to_contain_text('模拟读取失败')
    assert log.count('start')==count
    expect(f('#supplement')).to_have_value('KEEP_SUPPLEMENT')
    fail = False
    f('#include').uncheck(force=True)
    analyze()
    assert 'NEW_REQUIREMENT_4' not in last_input() and 'KEEP_SUPPLEMENT' in last_input()
    f('#backInput').click()
    f('#include').check(force=True)
    f('#contextHead').click()
    f('#content textarea').fill('MY_REDACTED_COPY')
    f('#actions .primary').click()
    expect(f('#ctxInfo')).to_contain_text('已编辑')
    f('#dismiss').click()
    ask('HIDDEN_AFTER_EDIT')
    analyze()
    assert 'MY_REDACTED_COPY' in last_input() and 'HIDDEN_AFTER_EDIT' not in last_input()
    print('PASS failure blocks stale analysis, disabled context stays off, edited copy stays pinned')
    page.close()


if __name__=='__main__':
    signal.alarm(120)
    with isolated_plugin() as (_,home,cwd,env,config), sync_playwright() as driver:
        c = Client(cwd,env)
        b = driver.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless=True)
        try:
            for auto,late in [(True,False),(False,False),(True,True)]:
                calls.clear()
                run(c,cwd,b,auto,late)
        finally:
            worker_release.set()
            b.close()
            c.close()
