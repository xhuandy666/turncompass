"""Exercise a local plugin installation against the genuine Codex client, with an isolated test home."""
import os,sys,json,tempfile,subprocess,pathlib,shutil,threading,time
from http.server import HTTPServer,BaseHTTPRequestHandler
from pathlib import Path
D=Path(__file__).resolve().parents[1];codex=shutil.which('codex')
with tempfile.TemporaryDirectory(prefix='turncompass-test-') as tmp:
 test=Path(tmp);home=test/'.codex';home.mkdir()
 env={k:os.environ[k] for k in ['PATH','USER','LOGNAME','TMPDIR','LANG'] if k in os.environ}
 class Fixture(BaseHTTPRequestHandler):
  counter=0
  def log_message(self,*args):pass
  def do_POST(self):
   self.rfile.read(int(self.headers.get('Content-Length',0)))
   self.send_response(200);self.send_header('Content-Type','text/event-stream');self.end_headers()
   text='验收样例 '+str(Fixture.counter+1)
   if Fixture.counter==0:text+='早期决定：必须保留独立工作区。'
   if Fixture.counter==16:text+='长回答'*1800+'绝不能丢掉的中段证据'+'其余说明'*1750
   if Fixture.counter==42:text+='用户已否决自动发布'
   if Fixture.counter==65:text+='第一条会话末轮'
   if Fixture.counter==66:text+='另一条会话，仅B'
   Fixture.counter+=1
   item=dict(type='message',role='assistant',id='msg_test',phase='final_answer',status='completed',content=[dict(type='output_text',text=text,annotations=[])])
   for e in [dict(type='response.created',response=dict(id='resp_test',status='in_progress')),dict(type='response.output_item.added',item=dict(item,content=[]),output_index=0),dict(type='response.output_text.delta',delta=text,item_id='msg_test',content_index=0,output_index=0),dict(type='response.output_item.done',item=item,output_index=0),dict(type='response.completed',response=dict(id='resp_test',status='completed',output=[item]))]:
    self.wfile.write(('data: '+json.dumps(e)+'\n\n').encode())
 mock=HTTPServer(('127.0.0.1',0),Fixture)
 threading.Thread(target=mock.serve_forever,daemon=True).start()
 (home/'config.toml').write_text('model_provider="fixture"\n[model_providers.fixture]\nname="Fixture"\nbase_url="http://127.0.0.1:'+str(mock.server_port)+'/v1"\nwire_api="responses"\nrequest_max_retries=0\nstream_max_retries=0\n')
 env.update(CODEX_HOME=str(home),HOME=tmp,RUST_LOG='warn')
 def setup(*args):
  return json.loads(subprocess.check_output([codex,'plugin',*args,'--json'],env=env,cwd=test))
 print(setup('marketplace','add',str(D))['marketplaceName'])
 print(setup('add','turncompass@turncompass-plugins')['pluginId'])
 p=subprocess.Popen([codex,'app-server','--stdio','--disable','apps','--disable','hooks','--disable','remote_compaction_v2'],env=env,cwd=test,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
 calls=0
 def rpc(method,params,notify=False):
  global calls
  calls+=1
  p.stdin.write(json.dumps(dict(method=method,params=params,**({}if notify else dict(id=calls)))).encode()+b'\n');p.stdin.flush()
  if notify:return
  while True:
   response=json.loads(p.stdout.readline())
   if response.get('id')==calls:
    if 'error'in response: raise ValueError(response['error'])
    return response['result']
 def tool(tid,name,op=None,data={}):
  result=rpc('mcpServer/tool/call',{'server':'turncompass','tool':name,'threadId':tid,'arguments':{} if op is None else {'op':op,'data':data}})
  if result.get('isError'):raise ValueError(result['content'][0]['text'])
  return result.get('_meta',{}).get('turncompass/result',result)
 try:
  rpc('initialize',{'clientInfo':dict(name='turncompass_test',version='3.0.0-beta.1'),'capabilities':{'experimentalApi':True}})
  rpc('initialized',{},True)
  ids=[]
  for i in ['A','B']:
   assert str(home).startswith(tmp)
   project=test/('project-'+i)
   project.mkdir()
   (project/'README.md').write_text('Only project '+i)
   t=rpc('thread/start',{'ephemeral':False,'cwd':str(project),'sandbox':'read-only','approvalPolicy':'never'})['thread']['id']
   ids.append(t)
   for turn in range(66 if i=='A' else 1):
    question='模拟项目 '+i+' 的数据导出功能。'+str(turn+1)
    if turn==20:question+='前文'*2000+'中段决策：继续使用无登录方案'+'后文'*2000
    rid=rpc('turn/start',dict(threadId=t,input=[dict(type='text',text=question)]))['turn']['id']
    for attempt in range(3000):
     event=json.loads(p.stdout.readline())
     if event.get('method')=='turn/completed' and event['params']['turn']['id']==rid:
      assert event['params']['turn']['status']=='completed'
      break
    else:raise ValueError('turn finish missing')
   servers=rpc('mcpServerStatus/list',{'threadId':t})['data']
   m=next(s for s in servers if s['name']=='turncompass')
   info=m['tools']['panel']['_meta']
   assert info['openai/ui']['entrypoints']==[{'type':'thread'}]
   ui=rpc('mcpServer/resource/read',{'server':'turncompass','threadId':t,'uri':info['ui']['resourceUri']})['contents'][0]
   assert ui['mimeType']=='text/html;profile=mcp-app'
   assert 'ui/message' in ui['text'] and 'send:false' in ui['text'].replace(' ','')
   if '--export-ui' in sys.argv:Path('test-panel.html').write_text(ui['text'])
   print('resource',len(ui['text']),'available',list(m['tools']))
   tool(t,'panel')
   init=tool(t,'turncompass_query','init')
   assert init['threadId']==t,init.keys()
   assert not init['settings']['auto'] and not init['settings']['save']
   print('Bound to exact thread',i)
  for t,i in zip(ids,['A','B']):
   data=tool(t,'turncompass_query','current',{'id':ids[1]})
   assert data['id']==t and data['complete']
   workspace=tool(t,'turncompass_query','project',{'path':str(test/('project-'+('B' if i=='A' else 'A')))})
   assert workspace['name']=='project-'+i and 'Only project '+i in workspace['text']
   print('Full chat',i,data['count'],'turns',data['chars'],'chars',data['pages'],'preview pages',flush=True)
   assert 'text' not in data
   text=''.join(tool(t,'turncompass_query','preview',{'index':k,'snapshot':data['snapshot']})['text'] for k in range(data['pages']))
   assert '模拟项目 '+i in text and ('模拟项目 '+('B'if i=='A'else'A')) not in text
   if i=='A':
    assert data['count']==66 and len(text)>22000
    assert text.index('早期决定')<text.index('绝不能丢掉的中段证据')<text.index('中段决策')<text.index('用户已否决')<text.index('第一条会话末轮')
    assert text.count('长回答')==1800
   else:assert '仅B' in text and '早期决定' not in text
  choices=tool(ids[0],'turncompass_query','list')
  assert any(x['id']==ids[1] for x in choices['items'])
  selected=tool(ids[0],'turncompass_query','select',{'id':ids[1]})
  assert selected['id']==ids[1] and selected['snapshot'] and 'text' not in selected
  assert '仅B' in tool(ids[0],'turncompass_query','preview',{'snapshot':selected['snapshot'],'index':0})['text']
  print('PASS: clean install, per-thread tools, MCP UI and isolation')
 finally:
  mock.shutdown();p.stdin.close()
  try:p.wait(timeout=3)
  except subprocess.TimeoutExpired:p.terminate();p.wait(timeout=3)
