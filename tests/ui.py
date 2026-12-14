"""Run after integration.py --export-ui. Test the actual HTML returned by Codex in an isolated iframe."""
from pathlib import Path
import subprocess,html,tempfile,re,json
p=Path(__file__).parent
body=Path('test-panel.html').read_text()
host=(p/'host.js').read_text()
for mode,w,h,theme in [('input',400,784,'light'),('scope',400,784,'light'),('pref',340,720,'dark'),('expand',375,870,'light'),('result',400,784,'light'),('result',338,722,'dark'),('draft',330,694,'light'),('unsupported',400,830,'light')]:
 page=Path('host.html')
 frame='<iframe style="width:'+str(w)+'px;height:'+str(h)+'px" srcdoc="'+html.escape(body)+'"></iframe>'
 page.write_text('<!doctype html><style>*{padding:0;border:0;margin:0}iframe{display:block}</style>'+frame+'<script>window.testMode="'+mode+'";window.theme="'+theme+'";'+host+'</script>')
 with tempfile.TemporaryDirectory(prefix='turncompass-ui-') as profile:
  cmd=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--no-first-run','--disable-background-networking','--disable-default-apps','--disable-sync','--disable-extensions','--disable-gpu','--hide-scrollbars','--window-size='+str(w)+','+str(h),'--user-data-dir='+profile,'--virtual-time-budget=8000','--dump-dom','--screenshot='+str(Path(mode+str(w)+'.png').absolute()),page.absolute().as_uri()]
  r=subprocess.run(cmd,capture_output=True,timeout=30);out=r.stdout.decode()
  print(mode,w, re.findall('<body[^>]*>',out)[:1],flush=True)
  assert 'data-result="pass"' in out
