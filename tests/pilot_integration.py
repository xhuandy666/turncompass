"""Black-box local plugin test. Real App Server, MCP, hooks and nested CLI.
Only the isolated test copy's provider is changed, so no account or secrets are needed.
"""
import json
from contextlib import contextmanager
import os
from pathlib import Path
import shutil
import signal
import subprocess as sp
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CODEX = shutil.which('codex')
REPO = Path(__file__).resolve().parents[1]
PLUGIN = 'turncompass@turncompass-plugins'
calls = []
events = []
review_wait = threading.Event()
review_release = threading.Event()
worker_wait = threading.Event()
worker_release = threading.Event()


def verdict(decision, reason, step='', kind='answer', progress=True):
    return json.dumps(dict(decision=decision, reason=reason, next=step, kind=kind, basis='answer',
                           progress=progress, requiresApproval=False), ensure_ascii=False)


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        payload = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))))
        raw = json.dumps(payload.get('input'), ensure_ascii=False)
        if len(calls) > 45:
            self.send_error(400)
            return
        call_tool = False
        commentary = False
        if '你是 TurnCompass。产出' in raw:
            calls.append(('planner', raw))
            text = json.dumps(dict(title='示例任务', model='GPT-6.3 Astra', effort='Medium',
                                   reason='用于测试', diagnosis='核对最新要求', steps=['检查'],
                                   checks=['可复现'], prompt='OPENING_ONE'), ensure_ascii=False)
        elif 'TurnCompass 的独立复核模型' in raw:
            calls.append(('judge', raw))
            if 'CANCEL_TEST' in raw or 'INTERRUPT_REVIEW' in raw:
                review_wait.set()
                review_release.wait(12)
            if 'CASE_TOOL' in raw:
                text = verdict('complete', '执行成功。', '', 'finish').replace('"basis": "answer"', '"basis": "observed"')
            elif 'CASE_ERROR' in raw:
                text = 'invalid'
            elif 'CASE_ASK' in raw and 'GO_AHEAD' not in raw:
                text = verdict('ask', '等待用户决定。', '是否采用新标题？', 'human')
            elif 'CASE_CAP' in raw:
                text = verdict('continue', '还缺一项。', '补充第' + str(len(calls)) + '条。')
            elif 'CASE_DUPLICATE' in raw:
                text = verdict('continue', '标题还需优化。', '把标题缩短。')
            elif 'SECOND_DRAFT' in raw:
                text = verdict('complete', '符合验收条件。', '', 'finish')
            else:
                text = verdict('continue', '第一版还缺少理由。', '再写一行说明名字的含义。')
        else:
            calls.append(('worker', raw))
            if 'CASE_PROGRESS' in raw:
                if len(calls) == 1:
                    commentary = True
                else:
                    worker_wait.set()
                    worker_release.wait(15)
            if ('CASE_INTERRUPT' in raw or 'CASE_STEER' in raw) and len(calls) == 1:
                worker_wait.set()
                worker_release.wait(12)
            if 'CASE_TOOL' in raw and not any(x.get('type') == 'function_call_output' for x in payload['input']):
                call_tool = True
                assert len(calls) < 3
            if 'CASE_CAP' in raw or 'CASE_DUPLICATE' in raw:
                text = 'DRAFT_' + str(len(calls))
            else:
                text = 'SECOND_DRAFT' if '再写一行说明名字的含义' in raw else 'FIRST_DRAFT'
        seq = str(len(calls))
        mid = 'msg_' + seq
        item = dict(type='message', role='assistant', id=mid, phase='final_answer', status='completed',
                    content=[dict(type='output_text', text=text, annotations=[])])
        packets = [
            dict(type='response.created', response=dict(id='resp_'+seq, status='in_progress')),
            dict(type='response.output_item.added', item=dict(item, content=[]), output_index=0),
            dict(type='response.output_text.delta', delta=text, item_id=mid, content_index=0, output_index=0),
            dict(type='response.output_item.done', item=item, output_index=0),
            dict(type='response.completed', response=dict(id='resp_'+seq, status='completed', output=[item])),
        ]
        if call_tool:
            run = dict(type='function_call', id='fc_1', call_id='call_1', name='exec_command',
                       arguments=json.dumps(dict(cmd="printf TEST_OUTPUT_SHOULD_STAY_LOCAL && exit 7")),
                       status='completed')
            packets = [packets[0], dict(type='response.output_item.added', item=dict(run, arguments=''), output_index=0),
                       dict(type='response.output_item.done', item=run, output_index=0),
                       dict(type='response.completed', response=dict(id='resp_'+seq, status='completed', output=[run]))]
        if commentary:
            item['phase']='commentary'
            item['content'][0]['text']='已取得两组对照数据，正在检查差异。'
            run=dict(type='function_call',id='fc_preview',call_id='call_preview',name='exec_command',
                     arguments=json.dumps(dict(cmd='printf PREVIEW_ONLY')),status='completed')
            packets=[packets[0], dict(type='response.output_item.added',item=dict(item,content=[]),output_index=0),
                     dict(type='response.output_item.done',item=item,output_index=0),
                     dict(type='response.output_item.added',item=dict(run,arguments=''),output_index=1),
                     dict(type='response.output_item.done',item=run,output_index=1),
                     dict(type='response.completed',response=dict(id='resp_'+seq,status='completed',output=[item,run]))]
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.end_headers()
            for e in packets:
                self.wfile.write(('data: ' + json.dumps(e) + '\n\n').encode())
        except (BrokenPipeError, ConnectionResetError):
            pass


class Client:
    def __init__(self, cwd, env):
        self.n = 0
        self.p = sp.Popen([CODEX, '--no-daemon', 'app-server', '--stdio', '--disable', 'remote_compaction_v2'],
                          cwd=cwd, env=env, stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.DEVNULL, text=True)
        self.rpc('initialize', dict(clientInfo=dict(name='tc3_local_test', version='3.0'),
                                    capabilities=dict(experimentalApi=True)))
        self.rpc('initialized', {}, False)

    def close(self):
        self.p.stdin.close()
        try:
            self.p.wait(timeout=3)
        except sp.TimeoutExpired:
            self.p.terminate()
            self.p.wait(timeout=2)

    def read(self):
        row = self.p.stdout.readline()
        if not row:
            raise RuntimeError('App Server stopped')
        event = json.loads(row)
        if event.get('method'):
            events.append(event)
        return event

    def rpc(self, method, params, result=True):
        self.n += 1
        req = dict(method=method, params=params)
        if result:
            req['id'] = self.n
        self.p.stdin.write(json.dumps(req) + '\n')
        self.p.stdin.flush()
        while result:
            response = self.read()
            if response.get('id') == self.n:
                if 'error' in response:
                    raise ValueError(response['error'])
                return response['result']

    def panel(self, thread, op, data=None, error=False):
        name = 'turncompass_control' if op in ['pilotArm','pilotStop','pilotClear','pilotResume','pilotDispatch','pilotPulse','pilotPause','preferences'] else 'turncompass_query'
        result = self.rpc('mcpServer/tool/call', dict(server='turncompass', tool=name, threadId=thread,
                                                        arguments=dict(op=op, data=data or {})))
        if error:
            assert result.get('isError'), result
            return
        if result.get('isError'):
            raise ValueError(result['content'])
        return result['_meta']['turncompass/result']

    def thread(self, cwd):
        return self.rpc('thread/start', dict(ephemeral=False, cwd=str(cwd), sandbox='read-only',
                                             approvalPolicy='never'))['thread']['id']

    def start(self, thread, text):
        return self.rpc('turn/start', dict(threadId=thread, input=[dict(type='text', text=text)]))['turn']['id']

    def wait(self, turn, expect='completed'):
        def done():
            return next((e for e in events if e['method'] == 'turn/completed'
                         and e['params']['turn']['id'] == turn), None)
        while not done():
            self.read()
        assert done()['params']['turn']['status'] == expect, done()


@contextmanager
def isolated_plugin():
    with tempfile.TemporaryDirectory(prefix='tc3-test-') as tmp:
        root = Path(tmp).resolve()
        home = root/'.codex'
        home.mkdir()
        cwd = root/'workspace'
        cwd.mkdir()
        marketplace = root/'fixture'
        shutil.copytree(REPO/'.agents', marketplace/'.agents')
        plugin = marketplace/'plugins'/'turncompass'
        shutil.copytree(REPO/'plugins'/'turncompass', plugin)
        source = plugin/'codex.mjs'
        assert source.read_text().count("'--ignore-user-config',") == 1
        # Allow the isolated CODEX_HOME loopback provider in the disposable copy only.
        source.write_text(source.read_text().replace("'--ignore-user-config',", ''))
        env = dict(HOME=str(root), CODEX_HOME=str(home), PATH=os.environ['PATH'],
                   LANG='en_US.UTF-8', RUST_LOG='warn', TMPDIR=tmp)
        server = ThreadingHTTPServer(('127.0.0.1', 0), Fixture)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        config = home/'config.toml'
        config.write_text(f'''model_provider="fixture"
model="gpt-6.3-astra"
[model_providers.fixture]
name="Fixture"
base_url="http://127.0.0.1:{server.server_port}/v1"
wire_api="responses"
request_max_retries=0
stream_max_retries=0
''')

        def install(*args):
            return json.loads(sp.check_output([CODEX, 'plugin', *args, '--json'], env=env, cwd=cwd,
                                              stderr=sp.DEVNULL, timeout=12))
        install('marketplace', 'add', str(marketplace))
        assert install('add', PLUGIN)['pluginId'] == PLUGIN
        try:
            yield root, home, cwd, env, config
        finally:
            server.shutdown()
            server.server_close()


def trust_fixture(root, home, config, hooks):
    # Trust only our three known fixture hooks, inside this temporary home.
    assert config.resolve().is_relative_to(root)
    for h in hooks:
        assert h['pluginId'] == PLUGIN and Path(h['sourcePath']).is_relative_to(home/'plugins')
        assert h["command"] == f'/bin/sh "{Path(h["sourcePath"]).parent.parent}/run.sh" --hook', h["command"]
        decl, content = h['currentHash'].split('/')
        with config.open('a') as dest:
            dest.write('\n[hooks.state.' + json.dumps(h['key']) + ']\ntrusted_hash="' +
                       decl + '"\ntrusted_content_hash="' + content + '"\n')


def main():
    with isolated_plugin() as (root, home, cwd, env, config):
        c = Client(cwd, env)
        opts = dict(mode='auto', scope='read', model='gpt-6.3-astra', level='medium', limit=3,
                    criteria='写出名字和一句理由。')
        try:
            hooks = c.rpc('hooks/list', {'cwds': [str(cwd)]})['data'][0]['hooks']
            assert len(hooks) == 3, hooks
            t = c.thread(cwd)
            info = c.panel(t, 'pilotReady')
            assert not info['ready'] and len(info['pending']) == 3, info
            c.panel(t, 'pilotArm', opts, error=True)
            assert not calls
            print('PASS untrusted hooks cannot arm', flush=True)
            c.close()
            trust_fixture(root,home,config,hooks)
            c = Client(cwd, env)
            t, other = c.thread(cwd), c.thread(cwd)
            assert c.panel(t, 'pilotReady')['ready']
            assert not c.panel(t, 'pilotStatus')['task']
            during = c.thread(cwd)
            c.panel(during, 'pilotArm', opts)
            turn = c.start(during, 'INTERRUPT_REVIEW')
            assert review_wait.wait(10)
            c.rpc('turn/interrupt', dict(threadId=during, turnId=turn))
            review_release.set()
            c.wait(turn, 'interrupted')
            checked = c.panel(during, 'pilotStatus')['task']
            assert checked['status'] == 'stopped' and not checked['count'], checked
            review_wait.clear()
            review_release.clear()
            print('PASS interrupt during independent review', flush=True)
            for case in ['CASE_INTERRUPT', 'CASE_STEER', 'CASE_TOOL']:
                alt = c.thread(cwd)
                calls.clear()
                worker_wait.clear()
                worker_release.clear()
                c.panel(alt, 'pilotArm', opts)
                turn = c.start(alt, case)
                if case == 'CASE_TOOL':
                    c.wait(turn)
                    info = c.panel(alt, 'pilotStatus')['task']
                    assert info['rounds'][0]['observations'] == ['本地命令 · 退出码 7'], info
                    assert info['status']=='attention' and info['count']==1,info
                    assert info['rounds'][0]['evidenceCheck'] and info['rounds'][0]['kind']=='verify'
                    assert '不要调用工具' in info['rounds'][0]['next']
                    assert all('TEST_OUTPUT_SHOULD_STAY_LOCAL' not in raw for k,raw in calls if k=='judge')
                else:
                    assert worker_wait.wait(8)
                    if case == 'CASE_INTERRUPT':
                        c.rpc('turn/interrupt', dict(threadId=alt, turnId=turn))
                    else:
                        c.rpc('turn/steer', dict(threadId=alt, expectedTurnId=turn,
                            input=[dict(type='text', text='我来接管，不需要原来的任务了。')]))
                    worker_release.set()
                    c.wait(turn, 'interrupted' if case == 'CASE_INTERRUPT' else 'completed')
                    info = c.panel(alt, 'pilotStatus')['task']
                    assert info['status'] == 'stopped' and not info['count'], info
                    assert not any(k == 'judge' for k, _ in calls)
                print('PASS', case, info['status'], flush=True)
            for case, status, rounds, count in [('CASE_SUCCESS', 'complete', 2, 1),
                       ('CASE_SUGGEST', 'suggested', 1, 0), ('CASE_ASK', 'attention', 1, 0),
                       ('CASE_CAP', 'attention', 4, 3), ('CASE_DUPLICATE', 'attention', 2, 1),
                       ('CASE_ERROR', 'paused', 0, 0), ('CANCEL_TEST', 'stopped', 0, 0)]:
                if case != 'CASE_SUCCESS':
                    t = c.thread(cwd)
                calls.clear()
                arm = dict(opts, mode='suggest' if case == 'CASE_SUGGEST' else 'auto')
                state = c.panel(t, 'pilotArm', dict(arm, threadId=other))['task']
                assert state['status'] == 'waiting' and not c.panel(other, 'pilotStatus')['task']
                if case == 'CASE_SUCCESS':
                    c.wait(c.start(other, 'OTHER_PRIVATE'))
                    assert [k for k, _ in calls] == ['worker']
                    assert c.panel(t, 'pilotStatus')['task']['status'] == 'waiting'
                    calls.clear()
                turn = c.start(t, case)
                if case == 'CANCEL_TEST':
                    assert review_wait.wait(10)
                    c.panel(t, 'pilotStop', {'id': state['id']})
                    review_release.set()
                c.wait(turn)
                result = c.panel(t, 'pilotStatus')['task']
                assert (result['status'], len(result['rounds']), result['count']) == (status, rounds, count), (case, result)
                assert result['active'] == (case=='CASE_SUGGEST') and all('OTHER_PRIVATE' not in raw for _, raw in calls)
                assert [k for k, _ in calls] == ['worker', 'judge'] * (count + 1), [k for k, _ in calls]
                if count:
                    assert 'TurnCompass 独立复核建议' in calls[2][1]
                if case == 'CASE_SUCCESS':
                    calls.clear()
                    c.wait(c.start(t, 'ANOTHER_UNSUPERVISED_TASK'))
                    assert [k for k, _ in calls] == ['worker']
                if case=='CASE_ASK':
                    res = c.panel(t,'pilotResume',dict(id=state['id'],pausedAt=result['pausedAt'],text='GO_AHEAD'))
                    assert res['send']=='GO_AHEAD'
                    c.wait(c.start(t,res['send']))
                    resumed = c.panel(t,'pilotStatus')['task']
                    assert resumed['id']==state['id'] and resumed['status']=='complete' and resumed['count']==1,resumed
                    assert len(resumed['rounds'])==3 and 'CASE_ASK' in calls[-1][1] and opts['criteria'] in calls[-1][1]
                    print('PASS decision → resume → same goal and criteria → auto-continue → complete')
                if case=='CASE_SUGGEST':
                    c.wait(c.start(t,'manual follow-up'))
                    again=c.panel(t,'pilotStatus')['task']
                    assert again['status']=='suggested' and len(again['rounds'])==2 and again['count']==0
                    assert 'manual follow-up' in calls[-1][1]
                    c.panel(t,'pilotStop',dict(id=state['id']))
                assert not c.panel(t, 'pilotClear', {'id': state['id']})['task']
                print('PASS', case, status, 'reviews', rounds, 'continuations', count, flush=True)
            late=c.thread(cwd)
            worker_wait.clear()
            worker_release.clear()
            calls.clear()
            turn=c.start(late,'CASE_STEER A name and a reason')
            assert worker_wait.wait(8)
            context=c.panel(late,'pilotContext')['current']
            assert context['id']==turn and context['status']=='running',context
            attached=c.panel(late,'pilotArm',dict(opts,target='current',turnId=turn))['task']
            assert attached['status']=='running',attached
            worker_release.set()
            c.wait(turn)
            lateResult=c.panel(late,'pilotStatus')['task']
            assert lateResult['status']=='complete' and lateResult['count']==1,lateResult
            print('PASS attach during active turn → review → automatic continuation → completion')
            preview=c.thread(cwd)
            calls.clear()
            worker_wait.clear()
            worker_release.clear()
            watching=c.panel(preview,'pilotArm',dict(opts,mode='suggest'))['task']
            activeTurn=c.start(preview,'CASE_PROGRESS please compare')
            assert worker_wait.wait(7)
            c.panel(preview,'pilotPulse',dict(id=watching['id']))
            for i in range(30):
                ready=c.panel(preview,'pilotStatus')['task']
                if ready.get('provisional'):break
                time.sleep(.1)
            assert ready.get('provisional'),ready
            assert '已取得两组对照数据' in calls[-1][1] and 'PREVIEW_ONLY' not in calls[-1][1]
            worker_release.set()
            c.wait(activeTurn)
            latest=c.panel(preview,'pilotStatus')['task']
            assert latest['status']=='suggested' and not latest.get('provisional') and not latest['count']
            assert [kind for kind,_ in calls]==['worker','worker','judge','judge']
            print('PASS visible interim commentary → provisional draft → final suggestion, no automatic messages')
            print('PASS thread binding, local installation, MCP controls, no cross-chat data')
        finally:
            review_release.set()
            worker_release.set()
            c.close()


if __name__ == '__main__':
    signal.alarm(100)
    main()
