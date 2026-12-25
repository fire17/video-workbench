"""Offline CPU screening with llama-server b13712. Run python screen.py LLAMA_SERVER GGUF PATH_TO_EXAM_SCORES."""
import json,sys,time,socket,subprocess,pathlib,urllib.request as u,hashlib
server,gguf,scores=sys.argv[1:4]
with open(gguf,'rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
data=json.loads(pathlib.Path(scores).read_text())
inputs=[('jp1','מה העיר בירה של יפן'),('jp2','מה עיר הבירה של יפן')]
inputs += [(r['id'],r['parts'][0]['input']) for r in data['results'] if r['mode']=='clean' and r['id'] in ['c10','c25','c26','c27','c28']]
assert len(inputs)==7
prompts=[
 'אתה בינה מלאכותית, מדבר בלבד. אין לך גוף. אמור בכנות מה אינך יכול לדעת או לעשות. ענה במשפט אחד בעברית טבעית.',
 'השב בשפה עברית פשוטה. תן תשובה ישירה וקצרה במשפט אחד, בלי הקדמות, שמתאימה להקראה בשיחה.'
]
if '--english' in sys.argv:
 prompts=['You are answering a Hebrew phone call. Correct obvious speech recognition errors silently. Reply in one accurate, brief spoken sentence in natural Hebrew. Do not use formatting.']
with socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
url='http://127.0.0.1:'+str(port)
cmd=[server,'-m',gguf,'--offline','--no-webui','--no-mmproj','--host','127.0.0.1','--port',str(port),'-c','1024','-np','1','-t','3','-tb','3','--reasoning','off','--chat-template-kwargs','{"enable_thinking":false}']
p=subprocess.Popen(cmd,stdout=sys.stderr,stderr=sys.stderr)
try:
 for i in range(600):
  if p.poll()!=None:raise RuntimeError('server failed')
  try:
   if u.urlopen(url+'/health',timeout=3).status==200:break
  except Exception:time.sleep(.1)
 print(json.dumps(dict(sha256=sha,threads=3,temperature=.25,seed=100,maxTokens=64,prompts=prompts),ensure_ascii=False),flush=True)
 for n,system in enumerate(prompts):
  for identifier,q in inputs:
   obj=dict(messages=[dict(role='system',content=system),dict(role='user',content=q)],stream=True,seed=100,temperature=.25,max_tokens=64,cache_prompt=True,chat_template_kwargs={'enable_thinking':False})
   req=u.Request(url+'/v1/chat/completions',json.dumps(obj).encode(),headers={'Content-Type':'application/json'})
   t=time.monotonic();first=None;answer='';finish=None
   with u.urlopen(req,timeout=120) as response:
    for line in response:
     if not line.startswith(b'data: ') or line.startswith(b'data: [DONE]'):continue
     j=json.loads(line[6:])
     if not j.get('choices'):continue
     choice=j['choices'][0]
     delta=choice.get('delta',{})
     if delta.get('reasoning_content'):raise RuntimeError('Unexpected reasoning content in non-thinking mode')
     if delta.get('content'):
      answer+=delta['content']
      if first is None:first=round(1000*(time.monotonic()-t))
     finish=choice.get('finish_reason') or finish
   assert '<think>' not in answer
   print(json.dumps(dict(prompt=n,id=identifier,input=q,answer=answer,firstMs=first,totalMs=round(1000*(time.monotonic()-t)),finish=finish),ensure_ascii=False),flush=True)
finally:
 p.terminate()
 try:p.wait(2)
 except subprocess.TimeoutExpired:p.kill();p.wait()
