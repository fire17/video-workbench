"""An offline bounded search for faster speech at similar estimated acoustic quality.
May propose candidates for listening. It never overrides a release preset.
"""
from offline import restrict
restrict()
import numpy as np, onnxruntime as ort,soundfile as sf
import csv,sys,json,time,subprocess,random
from pathlib import Path
from blue_onnx import BlueTTS
from speak import prepare
root,model,out=map(Path,sys.argv[1:])
out.mkdir(parents=True,exist_ok=False)
opt=ort.SessionOptions();opt.intra_op_num_threads=2
meter=ort.InferenceSession(str(model),sess_options=opt,providers=['CPUExecutionProvider'])
def measure(path):
    # Non-personalized DNSMOS P.835 overall calibration from Microsoft's DNS Challenge.
    # One 9.01s window per clip. Repeat shorter signals. Acoustic screening only.
    y=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-ac','1','-ar','16000','-f','f32le','-']),np.float32)
    assert np.isfinite(y).all() and len(y)>8000 and y.std()>.001
    pred=meter.run(None,{'input_1':np.resize(y,(1,144160))})[0].reshape(-1)
    return float(np.polyval([-.06766283,1.11546468,.04602535],float(pred[2])))
tts=BlueTTS(onnx_dir=str(root/'onnx'),style_json=str(root/'voices/noa.json'),precision='fp32')
items=list(csv.DictReader(open(Path(__file__).parent/'checks/pairs.tsv'),delimiter='\t'))
cases=[(str(i),prepare(items[i-1]['he_input'])) for i in [2,7,11,17]]
np.random.seed(11);tts.synthesize('שלום לכולם.',lang='he')
# Same seed and set at each point. A failed numerical gate cannot win by being fast.
def trial(n,c):
    name='n%d-c%.2f'%(n,c)
    readings=[]
    for i,txt in cases:
        np.random.seed(11)
        start=time.perf_counter()
        y,s=tts.synthesize(txt,lang='he',total_step=n,cfg_scale=c)
        elapsed=time.perf_counter()-start
        duration=len(y)/s
        assert 1<duration<10 and abs(y).max()<1 and np.isfinite(y).all()
        p=out/(name+'-'+i+'.wav')
        sf.write(str(p),y,s,subtype='PCM_16')
        readings.append(dict(file=p.name,prompt=txt,elapsed=elapsed,seconds=duration,rtf=elapsed/duration,acoustic=measure(p)))
    return dict(id=name,steps=n,guidance=c,rtf=float(np.median([x['rtf'] for x in readings])),acoustic=float(np.mean([x['acoustic'] for x in readings])),takes=readings)
history=[]
def evaluate(n,c):
    q=trial(n,c);base=history[0] if history else q
    q['eligible']=q['acoustic']>=base['acoustic']-.05 and all(a['acoustic']>=b['acoustic']-.18 and abs(a['seconds']/b['seconds']-1)<.12 for a,b in zip(q['takes'],base['takes']))
    history.append(q)
    pick=min((v for v in history if v['eligible']),key=lambda h:h['rtf'])
    q['provisional_pick']=pick['id']
    (out/'search.json').write_text(json.dumps(history,ensure_ascii=False,indent=2))
    print(q['id'],round(q['rtf'],3),round(q['acoustic'],3),q['eligible'],pick['id'],flush=True)
    return pick
for n in [8,6,4,10]: candidate=evaluate(n,4.)
for c in [3.,3.5,4.5,5.]:candidate=evaluate(candidate['steps'],c)
for n in sorted({candidate['steps']-1,candidate['steps']+1}):
    if n>=3: candidate=evaluate(n,candidate['guidance'])
