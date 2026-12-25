"""Offline independent speech recognition check. Text discrepancies require listening."""
from offline import restrict
restrict(onnx=False)
import subprocess, sys, json, time, numpy as np
from pathlib import Path
from pywhispercpp.model import Model
model,root,out=map(Path,sys.argv[1:])
t=Model(str(model.resolve()),n_threads=6,redirect_whispercpp_logs_to=None,print_progress=False,print_realtime=False,print_timestamps=False,no_context=True)
def check(paths,lang):
    v=[]
    for p in paths:
        v.extend([np.zeros(6400,dtype=np.float32),np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-ar','16000','-ac','1','-f','f32le','-']),np.float32)])
    v.append(np.zeros(9000,dtype=np.float32))
    x=np.concatenate(v)
    timed=time.monotonic()
    text=' '.join(s.text.strip() for s in t.transcribe(x,language=lang,temperature=0.,temperature_inc=0.,translate=False))
    record=dict(clips=[p.stem for p in paths],lang=lang,hypothesis=text,duration=len(x)/16000,elapsed=time.monotonic()-timed)
    print(record,flush=True)
    with out.open('a') as f:f.write(json.dumps(record,ensure_ascii=False)+'\n')
for group,lang in [('ocean desk','en'),('atlas control camera','en'),('years years2','en'),('paris','fr'),('berlin','de')]:
    check([root/'takes'/(p+'-42.wav') for p in group.split()],lang)
check([root/'cycles'/('noa-'+x+'.wav') for x in ['sea','desk']],'he')
for lang in ['he','en']:
    for b in [1,7,13]:
        check([root/'cycles'/f'{lang}-{i:02d}.wav' for i in range(b,b+6)],lang)
check([root/'cycles'/('new-%02d.wav'%j) for j in [9,11,12,13]],'he')
for steps in [6,8,12]:
    check([root/'cycles'/('steps%d-%02d.wav'%(steps,i)) for i in (1,6,13,16,17,18)],'he')
