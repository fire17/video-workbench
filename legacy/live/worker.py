"""Isolated CPU workers. JSON lines over local pipes only. No text requests are logged."""
import os,base64,sys,threading,json,time,queue
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'speech'))
kind=sys.argv[1];root=Path(sys.argv[2]);wire=sys.stdout;sys.stdout=sys.stderr
def post(i,op,**data):
    print(json.dumps(dict(i=i,op=op,**data),ensure_ascii=False),file=wire,flush=True)
if kind=='tts':
    from offline import restrict
    restrict()
    from emote import Voice
    import numpy as np
    tts=Voice(root/'blue')
    tts.render('מה נשמע?',steps=5)
elif kind=='brain':
    from brain import Brain
    brain=Brain(root/'qwen.gguf',max_tokens=144)
    warm=brain.stream([dict(role='user',content='שלום')])
    next(warm,None);warm.close()
elif kind in ['asr','vad']:
    from ear import ASR,VAD,np
    if kind=='asr':
        asr=ASR(root/os.getenv('GENIE_ASR','ggml-small-q5_1.bin'),threads=3)
    else:
        from turn import Turn
        from semantic import Semantic
        semantic=Semantic(root/'intent')
        from affect import Direction
        direction=Direction(semantic)
        from streaming import Streaming
        he=Streaming(root/'he')
        vad=VAD(root/'silero_vad.onnx')
        turn=Turn(root/'turn.onnx')
else:raise ValueError('Unsupported service')
def decode(b):
    return np.frombuffer(base64.b64decode(b),'<i2').astype('float32')/32768.
def invoke(req,stop):
    i=req['i']
    if kind=='tts':
        x,sr=tts.render(**req['p'])
        x=np.interp(np.arange(0,len(x)-1,sr/24000),np.arange(len(x)),x)
        post(i,'pcm',level=tts.last['level'],pcm=base64.b64encode((np.clip(x,-.99,.99)*32767).astype('<i2')).decode())
        tts.memo.clear()
    if kind=='brain':
        for text in brain.stream(req['messages'],cancel=stop):
            if stop.is_set():break
            post(i,'token',text=text)
    if kind=='asr':
        t=asr.transcribe(decode(req['pcm']),req['language'],abort=stop.is_set)
        post(i,'asr',text=t)
    if kind=='vad':
        if req.get('reset'):vad.reset();he.reset()
        elif req.get('finish'):post(i,'words',text=he.finish())
        elif req.get('he'):post(i,'words',text=he.append(decode(req['pcm'])))
        elif req.get('delivery'):post(i,'delivery',**direction.assess(req['delivery']))
        elif req.get('intent'):post(i,'intent',**semantic.predict(req['intent']))
        elif req.get('turn'):post(i,'turn',score=turn.score(decode(req['pcm'])))
        else:post(i,'vad',score=vad.score(decode(req['pcm'])))
def listen():
    for line in sys.stdin:
        m=json.loads(line)
        if 'cancel' in m:
            evt=events.get(m['cancel'])
            if evt:evt.set()
        else:
            events[m['i']]=threading.Event(); inbox.put(m)
    inbox.put(None)
events={};inbox=queue.Queue(64)
threading.Thread(target=listen,daemon=True).start()
post(0,'ready')
while (m:=inbox.get()) is not None:
    i=m['i'];e=events[i]
    try:
        if not e.is_set():invoke(m,e)
    except Exception as exc:
        post(i,'error',why=type(exc).__name__)
    finally:
        events.pop(i,None);post(i,'end')
