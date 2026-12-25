"""Genie Live. Personal, loopback-only voice application. No recording or persistence."""
import asyncio as A, base64, json, sys, os, re, struct, contextlib, time
from collections import deque
from pathlib import Path
from difflib import SequenceMatcher
import numpy as np
from aiohttp import web, ClientSession,ClientTimeout,WSMsgType
from service import Service
import api
from convert import Resample
from emote import VOICES,FEMALE
from prompt import for_utterance
HERE=Path(__file__).resolve().parent
ROOT=Path(os.getenv('GENIE_ROOT',Path.home()/'.local/share/genie-live/models')).resolve()
PORT=int(os.getenv('GENIE_PORT','8765'))
cloud=bool(os.getenv('OPENAI_API_KEY') and os.getenv('GENIE_ENABLE_CLOUD')=='1')
workers={k:Service(k,ROOT) for k in ['asr','brain','tts','vad']}
CLOUD_VOICES=["marin","yomna","nader","pearl","quartz","ripple","halo","vesper","aabha","willow","stone","gleam","meridian","bossa","tempo","beacon","delta","cinder","calandria","compas","hornero","luciernaga","destello","senda","lino","nuri","juni","flitz","brise","sillage","nira","harema","shida","noeul","sandeul","bailin","tanyang","yaz","orkun"]
def b64(b):return base64.b64encode(b).decode()
def clean_words(t):return ' '.join(re.findall(r'[A-Za-zא-ת0-9]+',t.lower()))
def intent(t,overlap,spoken):
    """Use text after voice evidence. Exact short acknowledgements never cancel playback."""
    w=clean_words(t)
    if not w or w in ['תודה רבה לכולם','תודה שצפיתם','תודה שצפית','כתוביות','thanks for watching','thank you for watching']:return 'noise'
    if overlap:
        if w in ('אה','אהה','ממ','הבנתי','אה כן','אוקיי','כן','נכון','בדיוק','ממש','כן כן','בסדר','מעניין','ok','okay','right','yeah','yes','uh huh','mhm','i see'):return 'backchannel'
        # Bare encouragement during speech means the listener wants the current turn to continue.
        # Negation, an object or a new time qualifier changes that meaning.
        if re.fullmatch(r'(?:(?:טוב|כן|נו|אוקיי|סבבה|מעניין|ממש מעניין|יפה|בבקשה|אחלה) )?(?:תמשיך|תמשיכי)(?: בבקשה| לדבר| לספר)?',w):return 'backchannel'
        if re.fullmatch(r'(?:בבקשה )?(?:אל תמשיך|אל תמשיכי|אל תדבר|אל תדברי|תן לי לסיים|תני לי לסיים|let me finish)(?: בבקשה| רגע)?',w):return 'stop'
        if re.fullmatch('עצור|עצרי|רגע|די|חכה|חכי|שנייה|תפסיקי?|stop|wait|pause',w):return 'stop'
        if len(w)>=4 and (w in clean_words(spoken) or any(SequenceMatcher(None,w,z).ratio()>.78 for z in [clean_words(s) for s in re.split('[.?!]',spoken) if s.strip()])):return 'echo'
    return 'reply'
def chunk(text,flush=False):
    # Cut only at word boundaries. Keep decimals, ellipses and niqqud intact.
    while text:
        m=next((m for m in re.finditer(r'[.?!…]+(?=\s)|[,;:](?=\s)',text)
                if m.end()>=9 or text[m.start()] not in ',;:'),None)
        if m and m.end()<=74:n=m.end()
        elif len(text)>74:
            n=max((i for i,c in enumerate(text[:75]) if c.isspace()),default=74)
            if n<1:n=74
            while n<len(text) and '\u0591'<=text[n]<='\u05c7':n+=1
        elif flush:n=len(text)
        else:break
        s=text[:n].strip();text=text[n:].lstrip()
        if re.search('[a-zA-Zא-ת0-9]',s):yield s,text
def filter_cfg(c,conf):
    for k,choices in [('v',VOICES),('style',['chat','story','calm','read']),('address',['auto','model','m','f']),('language',['he','en','auto'])]:
        if c.get(k) in choices:conf[k]=c[k]
    if isinstance(c.get('level'),(float,int)):conf['level']=max(0,min(100,int(c['level'])))
    for flag in ('dynamic','listenOnly'):
        if isinstance(c.get(flag),bool):conf[flag]=c[flag]
class Session:
    def __init__(self,ws):
        self.ws=ws;self.cfg=dict(v='noa',style='chat',level=78,dynamic=True,address='auto',language='he',listenOnly=False)
        self.mic=A.Queue(180);self.history=[];self.tasks=set();self.frames=bytearray()
        self.turnid=0;self.utterance=0;self.active=None;self.pending=None;self.spoken='';self.playing=False
        self.acked={};self.chunks={};self.lastanswer='';self.buffered=0;self.latest=0
    def spawn(self,f):
        t=A.create_task(f);self.tasks.add(t);t.add_done_callback(self.tasks.discard);return t
    async def send(self,event,**payload):
        if not self.ws.closed:await self.ws.send_json(dict(type=event,**payload))
    async def stop(self,reason):
        if self.active and not self.active.done():self.active.cancel()
        old=self.turnid;self.turnid+=1
        if self.chunks and not getattr(self,"reading",False):
            heard=' '.join(self.chunks[k] for k in sorted(self.chunks) if k in self.acked)
            if heard:self.history.append(dict(role='assistant',content=heard))
        self.chunks={};self.acked={};self.active=None;self.playing=False;self.spoken='';self.buffered=0
        await self.send('flush',id=old,reason=reason)
    async def start(self,t,read=False):
        await self.stop('new');u=self.turnid;self.reading=read
        if not read:self.history=(self.history+[dict(role='user',content=t)])[-20:]
        self.active=self.spawn(self.respond(t,read,u))
    async def respond(self,t,read,u):
        lines=A.Queue(5)
        async def tokens():
            if read:
                await self.send('delta',id=u,text=t)
                for part,_ in chunk(t,True):await lines.put(part)
            else:
                goal=for_utterance(self.cfg['v'] in FEMALE,self.cfg['address'],self.cfg['style'],t) if self.cfg['language']=='he' else 'Reply briefly in plain English.' if self.cfg['language']=='en' else 'Reply in the language you were addressed in, concisely.'
                buf=''
                async with contextlib.aclosing(workers['brain'].stream(messages=[dict(role='system',content=goal)]+self.history)) as it:
                    async for token in it:
                        if u!=self.turnid:return
                        bit=token['text'];await self.send('delta',id=u,text=bit)
                        buf+=bit
                        for part,left in chunk(buf):
                            buf=left;await lines.put(part)
                for part,_ in chunk(buf,True):await lines.put(part)
            await lines.put(None)
        async def synth():
            i=0
            while (part:=await lines.get()) is not None:
                if u!=self.turnid:return
                # Avoid rendering a backlog with obsolete steering.
                deadline=time.monotonic()+45
                while i-len(self.acked)>=2:
                    if time.monotonic()>deadline:raise RuntimeError('playback stalled')
                    await A.sleep(.035)
                bias=0.
                if self.cfg['dynamic']:
                    bias=(await workers['vad'].once(delivery=part))['bias']
                cfg={k:v for k,v in self.cfg.items() if k not in ('language','listenOnly')}
                cfg['bias']=bias
                cfg.update(text=part,index=i,steps=6)
                out=await workers['tts'].once(p=cfg)
                if u!=self.turnid:return
                pcm=base64.b64decode(out['pcm'])
                self.chunks[i]=part;self.spoken=' '.join(self.chunks.values())[-400:];self.buffered+=1
                await self.send('phrase',id=u,n=i,voice=cfg['v'],text=part,level=out['level'],frames=len(pcm)//2)
                # Explicit 40 ms packets. Output is phrase-streamed, not causal TTS.
                for j in range(0,len(pcm),1920):
                    if u!=self.turnid:return
                    await self.ws.send_bytes(struct.pack('<II',u,i)+pcm[j:j+1920])
                    await A.sleep(0)
                i+=1
            await self.send('generated',id=u,count=i)
        try:
            await self.send('begin',id=u,read=read)
            async with A.TaskGroup() as group:
                group.create_task(tokens());group.create_task(synth())
        except Exception as e:
            print('generation failed:',[type(x).__name__ for x in getattr(e,'exceptions',[e])],file=sys.stderr)
            await self.send('error',text='ההפקה לא הושלמה. נסו שוב עם משפט קצר יותר.')
    async def transcript(self,x,uid,overlap,spoken,final,turn,epoch,recognized=None):
        try:
            t=recognized if recognized is not None else (await workers['asr'].once(pcm=b64(x),language=self.cfg['language']))['text']
            if uid!=self.utterance:return
            if not final:
                if t:await self.send('partial',uid=uid,text=t)
                return
            decision=intent(t,overlap,spoken)
            if overlap and decision=='reply':
                vote=await workers['vad'].once(intent=t)
                if uid!=self.utterance:return
                question=bool(re.match(r'^(למה|איך|מה|מי|כמה|מתי|מדוע|איפה|אילו|האם|why|what|how|when|where|who)\b',clean_words(t)))
                if not question:decision=vote['action']
            await self.send('final',uid=uid,text=t,action=decision,completion=round(turn,3))
            if self.cfg['listenOnly'] or decision in ['backchannel','noise','echo'] or epoch!=self.turnid:
                await self.send('restore');return
            if decision=='stop':await self.stop('stop');return
            await self.start(t)
        except Exception:await self.send('error',text='התמלול נכשל.')
    async def capture(self):
        down=Resample()
        vad=workers['vad']
        await vad.once(reset=True)
        pre=deque(maxlen=19);scores=deque(maxlen=6)
        data=None;silent=0;cover=False;turn=.5;spoken='';epoch=0;partial=None;hint=0;lastcheck=0
        while True:
            payload=await self.mic.get()
            active,near,echo=struct.unpack_from('<fff',payload)
            if not np.all(np.isfinite([active,near,echo])):continue
            x=np.frombuffer(payload,dtype='<i2',offset=12).astype('float32')
            # 24 kHz -> 16 kHz. A short low-pass and phase-preserving interpolation.
            self.frames.extend(np.clip(down.next(x),-32768,32767).astype('<i2').tobytes())
            if len(self.frames)<1024:continue
            block=bytes(self.frames[:1024]);del self.frames[:1024]
            p=(await vad.once(pcm=b64(block)))['score']
            scores.append(p)
            if data is None:
                pre.append(block)
                if sum(s>.60 for s in scores)<4:continue
                self.utterance+=1;uid=self.utterance;data=bytearray(b''.join(pre));pre.clear()
                silent=0;cover=bool(active>.5 or self.playing);spoken=self.spoken;turn=.5;epoch=self.turnid
                lastcheck=0;hint=0
                heb=self.cfg['language']=='he'
                await self.send('speech',uid=uid,overlap=cover)
            else:data.extend(block)
            if heb:
                update=(await vad.once(he=True,pcm=b64(data if not lastcheck else block)))['text']
                lastcheck=1
                if update:
                    await self.send('partial',uid=uid,text=update)
                    if not self.cfg['listenOnly'] and cover and epoch==self.turnid and intent(update,True,spoken)=='stop':
                        await self.stop('stop');epoch=self.turnid
            if active>.5:cover=True;spoken=self.spoken or spoken
            hint+=int(near>.55 and echo<.86 and p>.55)
            seconds=len(data)/32000
            if not self.cfg['listenOnly'] and cover and hint==4 and p>.55:
                hint+=1;await self.send('duck',uid=uid)
            silent=silent+1 if p<.35 else 0
            if silent==6:
                turn=(await vad.once(pcm=b64(data[-256000:]),turn=True))['score']
            need=round(12+15*(1-turn))
            if silent>=need or seconds>24:
                if partial and not partial.done():partial.cancel()
                pcm=bytes(data[:len(data)-max(0,silent-7)*1024])
                if heb:
                    words=(await vad.once(finish=True))['text']
                    await self.transcript(pcm,uid,cover,spoken,True,turn,epoch,words)
                else:self.spawn(self.transcript(pcm,uid,cover,spoken,True,turn,epoch))
                data=None;scores.clear();pre.clear();partial=None
            elif not heb and seconds>1.12 and seconds-lastcheck>1.18 and silent<3 and (not partial or partial.done()):
                lastcheck=seconds
                partial=self.spawn(self.transcript(bytes(data),uid,cover,spoken,False,turn,epoch))
    async def run(self):
        consumer=self.spawn(self.capture())
        try:
            await self.send('ready',config=self.cfg)
            async for msg in self.ws:
                if consumer.done():raise RuntimeError('audio processing failed')
                if msg.type==WSMsgType.BINARY:
                    if len(msg.data)!=972:continue
                    if self.mic.full():raise RuntimeError('microphone overrun')
                    self.mic.put_nowait(msg.data)
                elif msg.type==WSMsgType.TEXT:
                    c=json.loads(msg.data);op=c.get('type')
                    if op=='config':filter_cfg(c,self.cfg);await self.send('config',config=self.cfg)
                    elif op in ('ask','read'):
                        t=c.get('text','').strip()
                        if 0<len(t)<=1600:await self.start(t,op=='read')
                    elif op=='stop':await self.stop('manual')
                    elif op=='reset':
                        await self.stop('reset');self.history.clear();self.utterance+=1
                        consumer.cancel();self.mic=A.Queue(180);self.frames.clear();consumer=self.spawn(self.capture())
                    elif op=='playing':self.playing=bool(c.get('value'))
                    elif op=='heard' and c.get('id')==self.turnid and c.get('n') in self.chunks:
                        self.acked[c['n']]=True
        finally:
            for t in list(self.tasks):t.cancel()
            await A.gather(*list(self.tasks),return_exceptions=True)

lock=A.Lock()
async def socket(r):
    if not all(s.ready for s in workers.values()):raise web.HTTPServiceUnavailable()
    if lock.locked():raise web.HTTPConflict(text='In use')
    async with lock:
        ws=web.WebSocketResponse(max_msg_size=16384,heartbeat=15)
        await ws.prepare(r)
        try:await Session(ws).run()
        except Exception as exc:
            print('session closed:',type(exc).__name__,file=sys.stderr)
            await ws.close(code=1011,message=b'Session closed')
        return ws
async def index(r):
    path=HERE/'index.html'
    if not path.exists():return web.Response(text='Genie • local engine')
    return web.Response(text=path.read_text().replace('/*BANK*/null','null'),content_type='text/html')
async def info(r):return web.json_response(dict(ready=all(s.ready for s in workers.values()),cloud=cloud,voices=CLOUD_VOICES if cloud else [],busy=lock.locked()))
async def native(r):
    if not cloud:raise web.HTTPForbidden()
    m=await r.json()
    if not isinstance(m.get('sdp'),str) or not m['sdp'].startswith('v=0'):raise web.HTTPBadRequest()
    instruction='Speak in warm, natural everyday Israeli Hebrew unless addressed in another language. Be concise. Respond to actual interruptions, but keep talking over brief acknowledgements and ignore background music. Vary delivery to match the story.'
    voice=m.get('voice','marin');timing=m.get('timing','medium')
    if voice not in CLOUD_VOICES or timing not in ('low','medium','high'):raise web.HTTPBadRequest()
    session={'model':'gpt-live-1.1','instructions':instruction,'audio':{'output':{'voice':voice}},'store':False}
    if timing!='medium':session['speech_eagerness']=timing
    body={'session':session,'transport':{'type':'webrtc','sdp':m['sdp']}}
    async with ClientSession(timeout=ClientTimeout(total=30)) as c:
        async with c.post('https://api.openai.com/v1/live/sessions',json=body,headers={'Authorization':'Bearer '+os.environ['OPENAI_API_KEY']},allow_redirects=False) as resp:
            if resp.status!=201:return web.json_response({'error':resp.status},status=502)
            return web.json_response({'sdp':(await resp.json())['transport']['sdp']})
async def boot(app):
    for service in workers.values():
        await service.start()
        print('Ready',service.name,flush=True)
async def close(app):
    for s in workers.values():await s.close()
@web.middleware
async def protect(request,handler):
    valid=('127.0.0.1:'+str(PORT),'localhost:'+str(PORT))
    if request.host not in valid:raise web.HTTPForbidden()
    if request.path in ['/ws','/api/live'] and request.headers.get('Origin')!='http://'+request.host:raise web.HTTPForbidden()
    if request.path.startswith('/v1/'):
        origin=request.headers.get('Origin')
        if origin is not None and origin!='http://'+request.host:raise web.HTTPForbidden()
        if request.headers.get('Sec-Fetch-Site','none') not in ('none','same-origin'):raise web.HTTPForbidden()
    r=await handler(request)
    if not r.prepared:
        r.headers['Cache-Control']='no-store'
        r.headers['Referrer-Policy']='no-referrer'
        r.headers['X-Frame-Options']='DENY'
        r.headers['Permissions-Policy']='microphone=(self), camera=()'
    return r
app=web.Application(client_max_size=120000,middlewares=[protect])
app.add_routes([web.get('/',index),web.get('/status',info),web.get('/ws',socket),web.post('/api/live',native)])
for name in ['duplex.js','sound.js','replay.js','app.js','style.css','bank.json']:
    async def get(r,name=name):return web.FileResponse(HERE/name)
    app.router.add_get('/'+name,get)
if (HERE/'bank').is_dir():app.router.add_static('/bank',HERE/'bank')
api.register(app,workers,lock,chunk)
app.on_startup.append(boot);app.on_cleanup.append(close)
if __name__=='__main__':web.run_app(app,host='127.0.0.1',port=PORT,access_log=None)
